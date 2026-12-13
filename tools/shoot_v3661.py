#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.66.1 ✨ 업데이트 안내 팝업 · 📺 리플레이 카드 썸네일 검증 (390×844 @2x)

  python3 tools/shoot_v3661.py            # 로컬 dev 서버(8765)로 검증 + 스크린샷

결과: downloads/dk-signal/v3661/
  update-popup-ko.png · update-popup-white.png · update-popup-ko-big.png
  update-popup-<lang>.png (10개국어) · replay-thumbs-ko.png · report.json
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright  # noqa: E402

NODE_DIR = '/workspace/.cache/node/node-v20.18.0-linux-x64/bin'
ROOT = '/workspace/work/dk-radar'
OUT = '/workspace/downloads/dk-signal/v3661'
PORT = 8765
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
BASE = 'http://127.0.0.1:%d/' % PORT


def wait_http(url, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status < 500:
                    return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


def main():
    os.makedirs(OUT, exist_ok=True)
    env = dict(os.environ)
    env['PATH'] = NODE_DIR + ':' + env.get('PATH', '')
    env['DK_FIXTURE'] = 'next'
    srv = subprocess.Popen([os.path.join(NODE_DIR, 'node'), 'tools/dev_server.js'],
                           cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not wait_http(BASE):
        raise SystemExit('dev server did not start')
    report = {'base': BASE, 'checks': []}

    def check(name, ok, detail=''):
        report['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:500]})
        print(('PASS ' if ok else 'FAIL ') + name + (' :: ' + str(detail)[:220] if detail else ''))

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--font-render-hinting=none', '--force-color-profile=srgb'])

            def new_page(lang='ko', theme='black', fs='', clear=True):
                """앱을 한 번 열어 localStorage 를 정리한 뒤, 원하는 설정으로 다시 엽니다.
                (이 환경의 add_init_script 가 먹지 않아 evaluate + reload 로 맞춥니다.)"""
                ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                          color_scheme='dark', locale='ko-KR', timezone_id='Asia/Seoul')
                pg = ctx.new_page()
                pg.goto(BASE, wait_until='domcontentloaded', timeout=60000)
                pg.wait_for_timeout(1800)
                if clear:
                    pg.evaluate("""(cfg) => {
                      try { localStorage.clear(); } catch (e) {}
                      localStorage.setItem('dk.signal.lang', cfg.lang);
                      localStorage.setItem('dk.signal.base', cfg.theme);
                      localStorage.setItem('dk.signal.fs', cfg.fs || 'normal');
                    }""", {'lang': lang, 'theme': theme, 'fs': fs})
                    pg.reload(wait_until='domcontentloaded')
                    pg.wait_for_timeout(5200)
                return ctx, pg

            def upd_visible(pg):
                return pg.evaluate("() => { const m=document.getElementById('upPop'); return !!m && !m.hidden; }")

            def dismiss_entry(pg):
                for sel, btn in (('#supPop', '#supPopHide'), ('#votePop', '#votePopHide')):
                    if pg.evaluate("(s) => { const m=document.querySelector(s); return !!m && !m.hidden; }", sel):
                        try:
                            pg.click(btn, timeout=1500)
                            pg.wait_for_timeout(700)
                            return True
                        except Exception:
                            return False
                return False

            # ---------- 1) 진입 경로: 앞 순서 팝업을 오늘 하루 닫은 뒤 업데이트 안내가 뜨는지 ----------
            # (기존 규칙: 진입 팝업은 하루 1개 · 서포트 → 투표 → 업데이트 순)
            ctx, pg = new_page('ko')
            shown = False
            dismissed = 0
            for _ in range(6):
                for _ in range(6):
                    if upd_visible(pg):
                        shown = True
                        break
                    if not dismiss_entry(pg):
                        break
                    dismissed += 1
                    pg.wait_for_timeout(400)
                if shown:
                    break
                pg.evaluate("() => localStorage.removeItem('dk.signal.entryPop.closed')")
                pg.reload(wait_until='domcontentloaded')
                pg.wait_for_timeout(3400)
            report['entryDismissed'] = dismissed
            check('앞 순서 팝업을 닫은 뒤 진입 시 v3.66.1 팝업이 뜬다', shown, {'dismissed': dismissed})

            if shown:
                pg.wait_for_timeout(400)
                text = pg.inner_text('#upPop')
                check('배지에 v3.66.1 이 보인다', 'v3.66.1' in text and "WHAT'S NEW" in text)
                check('제목이 시안과 같다', '딮기 시그널 업데이트 안내' in text)
                check('부제가 "새로 달라진 기능 3가지"', '새로 달라진 기능' in text and '3' in text)
                for want in ('5인 솔랭 리플레이 인앱 재생', '굿즈 · 🎟️ 티켓팅 랭킹 분리', '칭호 10개국어 자동 변환',
                             '오늘 하루 보지 않기', '확인'):
                    check('문구: ' + want, want in text)
                pg.screenshot(path=os.path.join(OUT, 'update-popup-ko.png'))
                box = pg.evaluate("() => { const c=document.querySelector('#upPop .up-sheet').getBoundingClientRect();"
                                  " return {x:Math.round(c.x),y:Math.round(c.y),w:Math.round(c.width),"
                                  "h:Math.round(c.height),bottom:Math.round(innerHeight - c.bottom)}; }")
                report['sheetBox'] = box
                check('카드 폭 366px 전후(390 화면 · 좌우 12px)', abs(box['w'] - 366) <= 2, box)
                check('카드가 아래에서 12px 뜬 바텀시트', 8 <= box['bottom'] <= 20, box)

                # ---------- 2) '오늘 하루 보지 않기' → 24시간 스누즈 ----------
                pg.click('#upPopHide')
                pg.wait_for_timeout(400)
                state = pg.evaluate("""() => {
                  const m=document.getElementById('upPop');
                  const seen=localStorage.getItem('dk.signal.update.seen');
                  const until=Number(localStorage.getItem('dk.signal.update.hideUntil'));
                  return {hidden: m.hidden, seen: seen, until: until, hours: Math.round((until-Date.now())/36e5)};
                }""")
                check("'오늘 하루 보지 않기'가 팝업을 닫는다", state['hidden'])
                check('스누즈가 24시간으로 저장된다', 23 <= state['hours'] <= 24, state)
                check('스누즈는 버전 확인으로 저장하지 않는다', not state['seen'], state)
                pg.reload(wait_until='domcontentloaded')
                pg.wait_for_timeout(4200)
                check('24시간 안에는 다시 뜨지 않는다', not upd_visible(pg))
                ctx.close()

            # ---------- 3) '확인' → 이 버전은 다시 안 뜸 ----------
            ctx, pg = new_page('ko')
            got = False
            for _ in range(6):
                for _ in range(6):
                    if upd_visible(pg):
                        got = True
                        break
                    if not dismiss_entry(pg):
                        break
                    pg.wait_for_timeout(400)
                if got:
                    break
                pg.evaluate("() => localStorage.removeItem('dk.signal.entryPop.closed')")
                pg.reload(wait_until='domcontentloaded')
                pg.wait_for_timeout(3400)
            if got:
                pg.click('#upPopOk')
                pg.wait_for_timeout(300)
                seen = pg.evaluate("() => localStorage.getItem('dk.signal.update.seen')")
                check("'확인'이 버전(3.66.1)을 저장한다", seen == '3.66.1', seen)
                pg.reload(wait_until='domcontentloaded')
                pg.wait_for_timeout(4200)
                check('확인한 버전에서는 다시 뜨지 않는다', not upd_visible(pg))
            ctx.close()

            # ---------- 4) 세 줄 바로가기 ----------
            def force_popup(pg):
                pg.evaluate("""() => {
                  document.querySelectorAll('.lg-modal').forEach(function (m) { m.hidden = true; });
                  document.body.classList.remove('is-sheet');
                  const m = document.getElementById('upPop');
                  m.hidden = false;
                  document.body.classList.add('is-sheet');
                }""")
                pg.wait_for_timeout(250)

            for key, cond, sel in (
                ('replay', "() => !document.getElementById('videoPaneReplay').hidden && document.getElementById('panel-video').classList.contains('is-active')", '[data-up-go="replay"]'),
                ('game', "() => document.getElementById('panel-game').classList.contains('is-active')", '[data-up-go="game"]'),
                ('cheer', "() => document.getElementById('panel-cheer').classList.contains('is-active')", '[data-up-go="cheer"]'),
            ):
                ctx, pg = new_page('ko')
                force_popup(pg)
                pg.click(sel)
                pg.wait_for_timeout(1400)
                check('바로가기 %s → 팝업 닫힘' % key, pg.evaluate("() => document.getElementById('upPop').hidden"))
                check('바로가기 %s → 목표 화면' % key, pg.evaluate(cond))
                ctx.close()

            # ---------- 5) 영상 › 리플레이 카드 썸네일 = 라이엇 챔피언 스플래시 ----------
            ctx, pg = new_page('ko')
            pg.evaluate("""() => {
              const orig = window.fetch;
              const replays = {
                'KR_8501026055': {matchId:'KR_8501026055', videoId:'dQw4w9WgXcQ', player:'doran',
                  champion:'Camille', title:'도란 카밀 솔랭', durationSec:2145, privacy:'unlisted',
                  uploadedAt:'2026-12-13T20:10:00Z', url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ'},
                'KR_8501026056': {matchId:'KR_8501026056', videoId:'aaaaaaaaaaa', player:'showmaker',
                  champion:'카밀', title:'쇼메이커 카밀', durationSec:1980, privacy:'unlisted',
                  uploadedAt:'2026-12-13T19:40:00Z', url:'https://www.youtube.com/watch?v=aaaaaaaaaaa'},
                'KR_8501026057': {matchId:'KR_8501026057', videoId:'bbbbbbbbbbb', player:'smash',
                  champion:'', title:'스매쉬 (챔피언 미상)', durationSec:1550, privacy:'unlisted',
                  uploadedAt:'2026-12-13T18:20:00Z', url:'https://www.youtube.com/watch?v=bbbbbbbbbbb'},
                'KR_8501026058': {matchId:'KR_8501026058', videoId:'ccccccccccc', player:'kanavi',
                  champion:'NotAChamp', title:'없는 챔피언(오류 fallback)', durationSec:1700, privacy:'unlisted',
                  uploadedAt:'2026-12-13T17:20:00Z', url:'https://www.youtube.com/watch?v=ccccccccccc'}
              };
              window.fetch = function (u, o) {
                const url = String(u);
                if (url.indexOf('replays=1') > -1) {
                  return Promise.resolve(new Response(JSON.stringify({ok:true, replays: replays}),
                    {status:200, headers:{'content-type':'application/json'}}));
                }
                return orig.apply(this, arguments);
              };
            }""")
            force_popup(pg)
            pg.click('[data-up-go="replay"]')
            pg.wait_for_timeout(2600)
            thumbs = pg.evaluate("""() => Array.from(document.querySelectorAll('#rpGrid .rp-item')).map(function (b) {
              const im = b.querySelector('.rp-thumb img');
              return {videoId: b.getAttribute('data-rp'),
                      src: im ? im.getAttribute('src') : '',
                      dataYt: im ? im.getAttribute('data-yt') : null,
                      w: im ? im.naturalWidth : 0};
            })""")
            report['replayThumbs'] = thumbs
            avy = {t['videoId']: t for t in thumbs}
            check('리플레이 카드가 그려진다', len(thumbs) >= 3, len(thumbs))
            dd = [t for t in thumbs if 'ddragon.leagueoflegends.com/cdn/img/champion/splash/' in (t['src'] or '')]
            check('카드 썸네일이 데이터드래곤 스플래시', len(dd) >= 2, [t['src'] for t in thumbs])
            check('스플래시 경로가 {Champ}_0.jpg', all((t['src'] or '').endswith('_0.jpg') for t in dd),
                  [t['src'] for t in dd])
            check('한글 챔피언명도 영문 키로 정규화(카밀 → Camille)',
                  any('Camille_0.jpg' in (t['src'] or '') for t in thumbs), [t['src'] for t in thumbs])
            check('스플래시 이미지가 실제로 로드된다', all(t['w'] > 300 for t in dd), [t['w'] for t in dd])
            no_champ = avy.get('bbbbbbbbbbb') or {}
            bad_champ = avy.get('ccccccccccc') or {}
            check('챔피언 정보 없는 판은 유튜브 캐처로 남는다',
                  'i.ytimg.com/vi/bbbbbbbbbbb' in (no_champ.get('src') or ''), no_champ)
            check('스플래시가 깨지면(onerror) 유튜브 캐처로 되돌아간다',
                  'i.ytimg.com/vi/ccccccccccc' in (bad_champ.get('src') or '') and not bad_champ.get('dataYt'), bad_champ)
            pg.screenshot(path=os.path.join(OUT, 'replay-thumbs-ko.png'))
            ctx.close()

            # ---------- 6) 10개국어 렌더 · 넘침 검사 ----------
            for lang in LANGS:
                ctx, pg = new_page(lang)
                force_popup(pg)
                info = pg.evaluate("""() => {
                  const sheet = document.querySelector('#upPop .up-sheet');
                  const title = document.getElementById('upPopTitle');
                  const rows = Array.from(document.querySelectorAll('#upPop .up-row'));
                  const over = rows.filter(function (r) { return r.scrollWidth > r.clientWidth + 1; }).length;
                  const actions = document.querySelector('#upPop .up-actions');
                  return {
                    h: Math.round(sheet.getBoundingClientRect().height),
                    over: over,
                    titleClash: title.scrollWidth > title.clientWidth + 1,
                    actionsBottom: Math.round(actions.getBoundingClientRect().bottom),
                    vh: window.innerHeight,
                    text: sheet.innerText.replace(/\\n+/g, ' | ').slice(0, 300)
                  };
                }""")
                report.setdefault('langs', {})[lang] = info
                check('[%s] 카드가 화면 안에 다 들어온다' % lang, info['actionsBottom'] <= info['vh'] - 4, info['actionsBottom'])
                check('[%s] 제목·줄이 잘리지 않는다' % lang, info['over'] == 0 and not info['titleClash'],
                      {'over': info['over'], 'titleClash': info['titleClash']})
                pg.screenshot(path=os.path.join(OUT, 'update-popup-%s.png' % lang))
                ctx.close()

            # ---------- 7) 소프트(화이트) 테마 ----------
            ctx, pg = new_page('ko', 'white')
            force_popup(pg)
            pg.screenshot(path=os.path.join(OUT, 'update-popup-white.png'))
            check('화이트 테마에서도 카드가 보인다',
                  pg.evaluate("() => getComputedStyle(document.querySelector('#upPop .up-sheet')).backgroundImage !== 'none'"))
            ctx.close()

            # ---------- 8) 큰 글씨(--fs 1.15) ----------
            ctx, pg = new_page('ko', 'black', 'big')
            force_popup(pg)
            big = pg.evaluate("""() => {
              const sheet = document.querySelector('#upPop .up-sheet');
              const actions = document.querySelector('#upPop .up-actions');
              return {h: Math.round(sheet.getBoundingClientRect().height),
                      bottom: Math.round(actions.getBoundingClientRect().bottom), vh: innerHeight,
                      scrollable: sheet.scrollHeight > sheet.clientHeight + 1};
            }""")
            report['bigFont'] = big
            check('큰 글씨에서도 버튼이 화면 안', big['bottom'] <= big['vh'], big)
            pg.screenshot(path=os.path.join(OUT, 'update-popup-ko-big.png'))
            ctx.close()

            browser.close()
    finally:
        srv.terminate()

    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    bad = [c for c in report['checks'] if not c['ok']]
    print('\n%d checks · %d failed' % (len(report['checks']), len(bad)))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
