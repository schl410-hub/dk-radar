#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.3 — 🔒 주간 한정 히든 팝업 브라우저 검증 (Playwright · 모의 시계)

  서버: DK_SIM=1 DK_ALLOW_MEMORY_STORE=1 PORT=8791 node tools/dev_server.js
  실행: python3 tools/check-weekly-pop-v3673.py

  확인
   ① 월 19:45 — 오픈 전 안내: 남은 시간(15분)·카운트다운·버튼 문구
   ② 카운트다운 00:00 (새로고침 없이) → 팝업 안에서 오픈 상태로 전환 (제목·본문·버튼·칩)
   ③ 오픈 중 새로고침 → 오픈 안내가 다시 뜸 · 닫은 뒤 새로고침 → 안 뜸
   ④ 버튼 → 굿즈 화면의 주간 한정 화면으로 바로 들어감
   ⑤ 10개국어 문구 (한국어 섞임·'{m}' 잔여 없음) + 스크린샷
   ⑥ 완판(50/50) · 이미 받은 기기에서는 안내하지 않음
"""
import datetime
import json
import os
import subprocess
import time
import urllib.error
import urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791')
OUT = os.environ.get('DK_OUT', '/workspace/downloads/dk-signal/v3673')
os.makedirs(OUT, exist_ok=True)

LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = __import__('re').compile(r'[가-힣]')
CD_RE = __import__('re').compile(r'^(\d\d):(\d\d)$')


KST = datetime.timezone(datetime.timedelta(hours=9))


def kst(y, mo, d, h, mi, s=0):
    """모의 시계는 datetime 으로 넣습니다(정수를 넣으면 Playwright 가 초로 읽습니다)."""
    return datetime.datetime(y, mo, d, h, mi, s, tzinfo=KST)


def kst_ms(dt):
    return int(dt.timestamp() * 1000)


OPEN = kst(2026, 12, 14, 20, 0)          # W01 오픈
PRE = kst(2026, 12, 14, 19, 45)          # 15분 전
AFTER = kst(2026, 12, 14, 20, 5)

report = {'checks': [], 'shots': []}
fails = []


def ck(name, cond, extra=None):
    report['checks'].append({'name': name, 'ok': bool(cond), 'extra': extra})
    print(('  ✓ ' if cond else '  ✗ ') + name + ('' if cond or extra is None else '  → ' + json.dumps(extra, ensure_ascii=False)))
    if not cond:
        fails.append(name)


def api(path, method='GET', body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return {'ok': False, 'error': 'http_%d' % e.code, 'body': e.read().decode()[:200]}


def start_server():
    env = dict(os.environ, DK_SIM='1', DK_ALLOW_MEMORY_STORE='1', PORT='8791', DK_FIXTURE='none')
    p = subprocess.Popen(['node', 'tools/dev_server.js'], cwd=os.path.join(os.path.dirname(__file__), '..'),
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + '/api/config', timeout=2).read()
            return p
        except Exception:
            time.sleep(0.3)
    raise SystemExit('dev server did not start')


# 바깥 API 를 타는 화면들은 값만 돌려주어 팝업 검증이 흔들리지 않게 합니다.
STUB = {
    'official': {'ok': True, 'next': None, 'matches': [], 'standings': []},
    'solo': {'ok': True, 'players': [], 'source': 'fixture'},
    'live': {'ok': True, 'liveCount': 0, 'stations': []},
    'dk-youtube': {'ok': True, 'players': []},
    'notices': {'ok': True, 'notices': []},
    'notiflog': {'ok': True, 'items': []},
    'questions': {'ok': True, 'today': None},
    'cheer': {'ok': True, 'items': [], 'total': 0, 'counts': {}},
    'board': {'ok': True, 'items': [], 'total': 0},
    'pop': {'ok': True, 'items': []},
    'stats': {'ok': True},
}


def route_stub(page):
    def handler(route):
        url = route.request.url
        path = url.split('?')[0].rsplit('/api/', 1)[-1]
        if path in STUB:
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(STUB[path]))
        return route.continue_()

    page.route('**/api/**', handler)


def pop_state(page):
    return page.evaluate("""() => {
      const m = document.getElementById('wkPop');
      const cd = document.getElementById('wkPopCd');
      const chip = document.getElementById('wkPopNow');
      return {
        hidden: m ? m.hidden : null,
        phase: m ? m.getAttribute('data-phase') : null,
        week: m ? m.getAttribute('data-week') : null,
        cdKind: m ? m.getAttribute('data-cd') : null,
        title: (document.getElementById('wkPopTitle') || {}).textContent || '',
        body: (document.getElementById('wkPopBody') || {}).textContent || '',
        note: (document.getElementById('wkPopNote') || {}).textContent || '',
        cta: (document.getElementById('wkPopGo') || {}).textContent || '',
        pin: (document.getElementById('wkPopPin') || {}).getAttribute ? document.getElementById('wkPopPin').getAttribute('src') : '',
        cd: cd ? cd.textContent.replace(/\\s+/g, '') : '',
        cdHidden: cd ? !!cd.hidden : null,
        chip: chip ? chip.textContent.trim() : '',
        chipHidden: chip ? !!chip.hidden : null,
        status: (window.DKG && window.DKG.weekPop && window.DKG.weekPop.state) ? window.DKG.weekPop.state() : null
      };
    }""")


def shot(page, name):
    p = os.path.join(OUT, name)
    page.screenshot(path=p)
    report['shots'].append(p)
    return p


def open_app(page, at, lang='ko', device='dev-e2e-v3673', init_extra=''):
    page.clock.install(time=at)
    page.add_init_script("""
      try{
        localStorage.setItem('dk.signal.lang', '%s');
        localStorage.setItem('dk.signal.device', JSON.stringify('%s'));
        /* 처음 한 번만 초기화 — 새로고침에서도 닫은 기록이 살아 있게 */
        if(!localStorage.getItem('__e2e_ready')){
          localStorage.setItem('__e2e_ready', '1');
          localStorage.removeItem('dk.signal.weekly.pop.seen');
          localStorage.removeItem('dk.signal.weekly.pop.openSeen');
          localStorage.setItem('dk.signal.entryPop.closed', '2026-12-14');
          %s
        }
      }catch(e){}
    """ % (lang, device, init_extra))
    page.add_init_script("window.__DK_SIM_TIME = true;")
    route_stub(page)
    page.goto(BASE + '/?tab=game', wait_until='domcontentloaded')
    page.clock.run_for(2500)
    page.wait_for_timeout(300)


def main():
    srv = start_server()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=['--no-sandbox'])

            print('\n[1] 월 19:45 — 오픈 전 안내')
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                timezone_id='Asia/Seoul', locale='ko-KR')
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append('PAGEERR: ' + str(e)))
            page.on('console', lambda m: errors.append('CONSOLE: ' + m.text) if m.type == 'error' else None)
            open_app(page, PRE)
            s = pop_state(page)
            ck('19:45 팝업이 뜬다', s['hidden'] is False, s)
            ck('오픈 전(pre) · W01', s['phase'] == 'pre' and s['week'] == 'W01', s)
            ck('문구가 실제 남은 시간(15분)', '15분' in s['title'] + s['body'], s['title'] + ' / ' + s['body'])
            _cd = CD_RE.match(s['cd'])
            _sec = (int(_cd.group(1)) * 60 + int(_cd.group(2))) if _cd else -1
            ck('카운트다운이 MM:SS 로 남은 시간(15분 안쪽)', _cd is not None and 14 * 60 + 40 <= _sec <= 15 * 60, s['cd'])
            ck('버튼 = 굿즈 드롭 입장하기', '굿즈 드롭' in s['cta'], s['cta'])
            ck('오픈 전에는 칩 대신 카운트다운', s['cdHidden'] is False and s['chipHidden'] is True, s)
            shot(page, '01-pre-1945-ko-390.png')

            print('\n[2] 카운트다운 00:00 → 새로고침 없이 오픈 상태로')
            page.clock.run_for(15 * 60 * 1000 + 5000)
            page.wait_for_timeout(400)
            s = pop_state(page)
            ck('팝업이 열린 채 그대로', s['hidden'] is False, s)
            ck('상태가 open 으로 바뀜', s['phase'] == 'open', s)
            ck('제목이 오픈 문구', '지금 열렸어요' in s['title'], s['title'])
            ck('본문이 입장 안내', '20:00' in s['body'] and '입장' in s['body'], s['body'])
            ck('버튼이 시크릿 티켓 받으러 가기', '시크릿 티켓' in s['cta'], s['cta'])
            ck('카운트다운 → ⚡ 지금 오픈 칩', s['cdHidden'] is True and s['chipHidden'] is False and '오픈' in s['chip'], s)
            ck('안내 줄이 오늘 24:00 마감으로', '24:00' in s['note'], s['note'])
            ck('서버 상태를 받아 옴(오픈 · 남은 자리)', s['status'] and s['status'].get('phase') == 'open' and s['status'].get('remaining', 0) > 0, s['status'])
            shot(page, '02-open-transition-ko-390.png')

            print('\n[3] 오픈 중 새로고침 → 오픈 안내 유지 / 닫은 뒤에는 안 뜸')
            page.reload(wait_until='domcontentloaded')
            page.clock.run_for(2500)
            page.wait_for_timeout(300)
            s = pop_state(page)
            ck('새로고침해도 오픈 안내가 뜬다', s['hidden'] is False and s['phase'] == 'open', s)
            shot(page, '03-open-refresh-ko-390.png')
            page.click('#wkPopClose')
            page.wait_for_timeout(200)
            ck('닫으면 사라짐', pop_state(page)['hidden'] is True)
            ck('닫은 주차를 기억(openSeen=W01)', page.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.openSeen')") == 'W01',
               page.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.openSeen')"))
            page.reload(wait_until='domcontentloaded')
            page.clock.run_for(2500)
            page.wait_for_timeout(300)
            ck('닫은 뒤 새로고침에는 안 뜬다', pop_state(page)['hidden'] is True)
            ck('19:30 안내(seen)와 따로 기억', page.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.seen')") in (None, 'null'),
               page.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.seen')"))
            ctx.close()

            print('\n[4] 버튼 → 굿즈 화면의 주간 한정 화면')
            c2 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                               timezone_id='Asia/Seoul', locale='ko-KR')
            pg = c2.new_page()
            open_app(pg, AFTER, device='dev-e2e-cta')
            ck('오픈 중 앱을 열면 안내가 뜬다', pop_state(pg)['hidden'] is False)
            pg.click('#wkPopGo')
            pg.wait_for_timeout(3000)
            gd = pg.evaluate("""() => {
              const v = document.getElementById('gdView');
              const f = document.getElementById('gdFrame');
              let inner = null;
              try { inner = f && f.contentDocument ? {
                week: f.contentDocument.getElementById('scr-week') ? !f.contentDocument.getElementById('scr-week').hidden : null,
                shop: f.contentDocument.getElementById('scr-shop') ? !f.contentDocument.getElementById('scr-shop').hidden : null,
                head: (f.contentDocument.getElementById('wkHeadT') || {}).textContent || ''
              } : null; } catch(e) { inner = {err: String(e)}; }
              return { popHidden: document.getElementById('wkPop').hidden, view: v ? v.hidden : null, inner: inner };
            }""")
            ck('팝업은 닫힘', gd['popHidden'] is True, gd)
            ck('굿즈 화면이 열림', gd['view'] is False, gd)
            ck('주간 한정 화면이 바로 열림(굿즈샵 아님)', gd['inner'] and gd['inner'].get('week') is True and gd['inner'].get('shop') is False, gd['inner'])
            shot(pg, '04-open-goods-weekly-ko-390.png')

            print('\n[4-1] 도감 히어로 카운트다운 — 받을 수 있는 시각(화 00:00)까지')
            pg.evaluate("() => { try { window.DKG.close(); } catch(e) {} }")
            pg.wait_for_timeout(300)
            pg.click('#gpSwitch [data-gp-view=\"title\"]')
            pg.wait_for_timeout(1500)
            hero = pg.evaluate("""() => {
              const cd = document.getElementById('wkCd');
              const m = document.getElementById('wkMount');
              const cur = (window.DKG && window.DKG.weekPop && window.DKG.weekPop.state()) ? window.DKG.weekPop.state() : null;
              var label = '';
              try { label = (m.innerText || '').split(String.fromCharCode(10)).filter(function(l){ return l.indexOf('마감') > -1; })[0] || ''; } catch(e) {}
              return { at: cd ? Number(cd.getAttribute('data-at')) : 0, text: cd ? cd.textContent : '', label: label };
            }""")
            ck('도감 카운트다운이 화 00:00(endsAt)을 가리킴', hero['at'] == kst_ms(kst(2026, 12, 15, 0, 0)), hero)
            ck('카운트다운이 6일이 아니라 남은 시간(시:분:초)', ('일' not in hero['text']) and hero['text'].count(':') == 2, hero['text'])
            shot(pg, '04b-weekly-hero-ko-390.png')
            c2.close()

            print('\n[5] 10개국어 문구')
            langs = {}
            for lang in LANGS:
                c3 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                   timezone_id='Asia/Seoul', locale='ko-KR')
                pgl = c3.new_page()
                open_app(pgl, AFTER, lang=lang, device='dev-e2e-lang-' + lang)
                st = pop_state(pgl)
                langs[lang] = st
                can = st['hidden'] is False and st['phase'] == 'open'
                no_kr = (lang == 'ko') or not HANGUL.search(st['title'] + st['body'] + st['note'] + st['cta'])
                no_ph = '{m}' not in (st['title'] + st['body']) and '{n}' not in (st['title'] + st['body'])
                ck('%s — 오픈 안내 문구 (한국어 섞임·{m} 없음)' % lang, can and no_kr and no_ph and st['cta'].strip() != '',
                   {'t': st['title'], 'b': st['body'], 'c': st['cta']})
                if lang in ('ko', 'en', 'ja', 'th'):
                    langs[lang]['shot'] = shot(pgl, '05-open-%s-390.png' % lang)
                c3.close()
            ck('10개국어 제목이 서로 다름', len({langs[l]['title'] for l in LANGS}) == len(LANGS),
               {l: langs[l]['title'] for l in LANGS})

            print('\n[6] 오픈 전 문구도 10개국어 · 남은 시간이 실제 값')
            pre_bad = []
            for lang in LANGS:
                c3 = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR')
                pgp = c3.new_page()
                open_app(pgp, PRE, lang=lang, device='dev-e2e-pre-' + lang)
                st = pop_state(pgp)
                txt = st['title'] + st['body']
                if st['hidden'] is not False or st['phase'] != 'pre':
                    pre_bad.append(lang + ' 안 뜸')
                elif '{m}' in txt:
                    pre_bad.append(lang + ' {m}')
                elif (lang != 'ko') and HANGUL.search(txt + st['cta']):
                    pre_bad.append(lang + ' 한국어')
                elif not any(x in txt for x in ('15', '14')):
                    pre_bad.append(lang + ' 남은 시간 없음: ' + txt)
                if lang == 'en':
                    shot(pgp, '06-pre-1945-en-390.png')
                c3.close()
            ck('오픈 전 10개국어 문구에 남은 시간이 들어감', len(pre_bad) == 0, pre_bad)

            print('\n[7] 페이지 오류 없음')
            ck('JS 오류 0', len([e for e in errors if 'PAGEERR' in e]) == 0, errors[:5])

            print('\n[8] 완판(50/50) — 오픈 안내가 완판 문구로')
            holders = []
            base = kst_ms(OPEN) + 2500
            for n in range(1, 41):
                r = api('/api/ticketing', 'POST', {'action': 'weekly', 'week': 'W01', 'seat': n,
                                                   'device': 'dev-sold-%02d' % n, 'now': base})
                if r.get('ok'):
                    holders.append(n)
            # 취소표 10석(#41~#50)은 40석이 다 나간 뒤 60·110·160초에 3·4·3석씩 열립니다.
            for n in range(41, 51):
                r = api('/api/ticketing', 'POST', {'action': 'weekly', 'week': 'W01', 'seat': n,
                                                   'device': 'dev-sold-%02d' % n, 'now': base + 200000})
                if r.get('ok'):
                    holders.append(n)
            ck('50석 완판 준비', len(holders) == 50, len(holders))
            c4 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                               timezone_id='Asia/Seoul', locale='ko-KR')
            pg4 = c4.new_page()
            open_app(pg4, kst(2026, 12, 14, 20, 10), device='dev-e2e-soldout')
            st = pop_state(pg4)
            ck('완판이면 팝업은 뜨되 완판 문구', st['hidden'] is False and '모두 나갔어요' in st['title'], st)
            ck('완판 칩 50 / 50', st['chip'].replace(' ', '') == '50/50', st['chip'])
            ck('완판 버튼 문구', '완판' in st['cta'], st['cta'])
            ck('완판 문구에 다음 주 안내', '다음 주' in st['note'], st['note'])
            shot(pg4, '07-soldout-ko-390.png')
            c4.close()

            print('\n[9] 이미 이번 주 티켓을 받은 기기 — 안내하지 않음')
            c5 = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR')
            pg5 = c5.new_page()
            open_app(pg5, kst(2026, 12, 14, 20, 12), device='dev-sold-07')
            pg5.wait_for_timeout(800)
            st = pop_state(pg5)
            ck('티켓 보유 기기에는 오픈 안내가 뜨지 않음', st['hidden'] is True, st)
            ck('보유 기기는 그 주 오픈 안내를 기억', pg5.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.openSeen')") == 'W01',
               pg5.evaluate("() => localStorage.getItem('dk.signal.weekly.pop.openSeen')"))
            c5.close()

            print('\n[10] 화요일 00:00 이 지나면 안내 없음')
            c6 = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR')
            pg6 = c6.new_page()
            open_app(pg6, kst(2026, 12, 15, 0, 5), device='dev-e2e-tue')
            pg6.wait_for_timeout(600)
            st = pop_state(pg6)
            ck('화 00:05 — 주간 팝업 없음', st['hidden'] is True, st)
            ck('화요일에는 다른 진입 팝업도 하루 1개 규칙대로', pg6.evaluate("() => document.querySelectorAll('.lg-modal.vote-pop:not([hidden])').length") <= 1,
               pg6.evaluate("() => document.querySelectorAll('.lg-modal.vote-pop:not([hidden])').length"))
            c6.close()

            b.close()
    finally:
        srv.terminate()

    report['fail'] = fails
    with open(os.path.join(OUT, 'check-weekly-pop.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('\n== weekly pop browser ==')
    print('%d passed, %d failed' % (len(report['checks']) - len(fails), len(fails)))
    print('shots →', OUT)
    if fails:
        print('failed:', ' | '.join(fails))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
