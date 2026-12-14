#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.3 — 라이브(프로덕션) 검증 · 스크린샷

  python3 tools/check-weekly-pop-live-v3673.py

  확인
   · /api/config version 3.67.3 · sw.js 캐시 dk-signal-v133 · index.html 이 weekpop.js·pushsync.js 를 실음
   · 지금이 주간 한정 오픈 창(월 20:00~24:00)이면 새 방문에 오픈 안내 팝업이 뜸
   · GET /api/subscribe?endpoint= 가 status 를 답함 (앱 자동 점검이 쓰는 값)
   · 스크린샷: downloads/dk-signal/v3673/live-*.png
"""
import datetime
import json
import os
import urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = os.environ.get('DK_LIVE', 'https://dk-signal.vercel.app')
OUT = '/workspace/downloads/dk-signal/v3673'
os.makedirs(OUT, exist_ok=True)

fails = []
report = {'checks': [], 'shots': []}


def ck(name, cond, extra=None):
    report['checks'].append({'name': name, 'ok': bool(cond), 'extra': extra})
    print(('  ✓ ' if cond else '  ✗ ') + name + ('' if cond or extra is None else '  → ' + json.dumps(extra, ensure_ascii=False)))
    if not cond:
        fails.append(name)


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=20) as r:
        return r.read().decode()


def main():
    print('\n[1] 배포 산출물')
    cfg = json.loads(get('/api/config'))
    ck('/api/config version = 3.67.3', cfg.get('version') == '3.67.3', cfg.get('version'))
    sw = get('/sw.js')
    ck('sw.js 캐시 = dk-signal-v133', "dk-signal-v133" in sw)
    ck('sw.js 가 weekpop.js·pushsync.js 를 캐시 목록에 넣음', './weekpop.js' in sw and './pushsync.js' in sw)
    idx = get('/index.html')
    ck('index.html 이 weekpop.js 를 싣음', './weekpop.js' in idx)
    ck('index.html 팝업에 지금 오픈 칩·노트 id', 'wkPopNow' in idx and 'wkPopNote' in idx)
    subs = json.loads(get('/api/subscribe?endpoint=' + 'https%3A%2F%2Ffcm.googleapis.com%2Fwp%2Flive-probe-' + str(int(datetime.datetime.now().timestamp()))))
    ck('GET /api/subscribe status 필드', subs.get('ok') is True and subs.get('status') in ('missing', 'gone', 'registered'), subs)

    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9)))
    in_window = now.weekday() == 0 and (now.hour >= 20 or (now.hour == 19 and now.minute >= 30))
    print('\n[2] 라이브 화면 (%s KST · 오픈 창 %s)' % (now.strftime('%m-%d %H:%M'), '안' if in_window else '밖'))

    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(BASE + '/?tab=game', wait_until='domcontentloaded')
        page.wait_for_timeout(4000)
        st = page.evaluate("""() => {
          const m = document.getElementById('wkPop');
          const cd = document.getElementById('wkPopCd');
          const chip = document.getElementById('wkPopNow');
          return {
            hidden: m ? m.hidden : null, phase: m ? m.getAttribute('data-phase') : null,
            title: (document.getElementById('wkPopTitle') || {}).textContent || '',
            body: (document.getElementById('wkPopBody') || {}).textContent || '',
            note: (document.getElementById('wkPopNote') || {}).textContent || '',
            cta: (document.getElementById('wkPopGo') || {}).textContent || '',
            cd: cd ? cd.textContent : '', cdHidden: cd ? !!cd.hidden : null,
            chip: chip ? chip.textContent.trim() : '', chipHidden: chip ? !!chip.hidden : null,
            dkwp: !!window.DKWP, dkps: !!window.DKPS, dkpush: !!window.DKPUSH,
            swCache: navigator.serviceWorker ? 'ok' : 'none'
          };
        }""")
        print('   ', json.dumps(st, ensure_ascii=False))
        if in_window:
            ck('라이브에서 오픈 안내 팝업이 뜸', st['hidden'] is False, st)
            ck('오픈 상태 문구(지금 열렸어요)', '지금 열렸어요' in st['title'] or '모두 나갔어요' in st['title'], st['title'])
            ck('버튼이 시크릿 티켓/완판 드롭', '시크릿 티켓' in st['cta'] or '완판' in st['cta'], st['cta'])
            ck('카운트다운 숨김 · 오픈 칩 표시', st['cdHidden'] is True and st['chipHidden'] is False, {'cd': st['cdHidden'], 'chip': st['chip']})
            p1 = os.path.join(OUT, 'live-open-popup-390.png')
            page.screenshot(path=p1); report['shots'].append(p1)
            ck('라이브 오픈 팝업 스크린샷', os.path.exists(p1), p1)
        else:
            ck('오픈 창 밖 — 팝업이 뜨지 않음 (정상)', st['hidden'] is True, st)
            p1 = os.path.join(OUT, 'live-home-390.png')
            page.screenshot(path=p1); report['shots'].append(p1)
        ck('weekpop.js · pushsync.js 로드', st['dkwp'] and st['dkps'] and st['dkpush'], st)
        ck('JS 오류 0', len(errs) == 0, errs[:3])

        # 데스크톱 한 장
        ctx2 = b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1,
                             timezone_id='Asia/Seoul', locale='ko-KR')
        page2 = ctx2.new_page()
        page2.goto(BASE + '/?tab=game', wait_until='domcontentloaded')
        page2.wait_for_timeout(4000)
        p2 = os.path.join(OUT, 'live-%s-pc.png' % ('open-popup' if in_window else 'home'))
        page2.screenshot(path=p2); report['shots'].append(p2)
        ck('데스크톱 스크린샷', os.path.exists(p2), p2)

        # 영어 화면 (오픈 창일 때만 의미 있음)
        if in_window:
            ctx3 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                 timezone_id='Asia/Seoul', locale='en-US')
            page3 = ctx3.new_page()
            page3.add_init_script("try{ localStorage.setItem('dk.signal.lang','en'); }catch(e){}")
            page3.goto(BASE + '/?tab=game', wait_until='domcontentloaded')
            page3.wait_for_timeout(4000)
            en = page3.evaluate("() => ({hidden: document.getElementById('wkPop').hidden, title: document.getElementById('wkPopTitle').textContent, cta: document.getElementById('wkPopGo').textContent})")
            ck('영어 화면 오픈 문구', en['hidden'] is False and 'Open now' in en['title'], en)
            p3 = os.path.join(OUT, 'live-open-popup-en-390.png')
            page3.screenshot(path=p3); report['shots'].append(p3)
        b.close()

    with open(os.path.join(OUT, 'check-live.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('\n== live ==')
    print('%d passed, %d failed' % (len(report['checks']) - len(fails), len(fails)))
    if fails:
        print('failed:', ' | '.join(fails))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
