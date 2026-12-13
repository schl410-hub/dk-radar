#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.66.1 라이브 확인 — 진입 업데이트 안내 팝업 + 영상 › 리플레이 스플래시 썸네일 (390×844 @2x)

  python3 tools/shoot_v3661_live.py

결과: downloads/dk-signal/v3661/update-popup-live.png · update-popup-live-en.png ·
      replay-thumbs-live.png · report-live.json
"""
import json
import os
import sys
import time

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright  # noqa: E402

URL = 'https://dk-signal.vercel.app/'
OUT = '/workspace/downloads/dk-signal/v3661'


def main():
    os.makedirs(OUT, exist_ok=True)
    report = {'url': URL, 'checks': []}

    def check(name, ok, detail=''):
        report['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:500]})
        print(('PASS ' if ok else 'FAIL ') + name + (' :: ' + str(detail)[:240] if detail else ''))

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--font-render-hinting=none', '--force-color-profile=srgb'])

        def open_fresh(lang='ko'):
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                      color_scheme='dark', locale='ko-KR', timezone_id='Asia/Seoul')
            pg = ctx.new_page()
            pg.goto(URL, wait_until='domcontentloaded', timeout=60000)
            pg.wait_for_timeout(2500)
            pg.evaluate("""(lang) => {
              try { localStorage.clear(); } catch (e) {}
              localStorage.setItem('dk.signal.lang', lang);
            }""", lang)
            pg.reload(wait_until='domcontentloaded')
            pg.wait_for_timeout(6000)
            return ctx, pg

        def upd(pg):
            return pg.evaluate("() => { const m=document.getElementById('upPop'); return !!m && !m.hidden; }")

        def dismiss(pg):
            for sel, btn in (('#supPop', '#supPopHide'), ('#votePop', '#votePopHide')):
                if pg.evaluate("(s) => { const m=document.querySelector(s); return !!m && !m.hidden; }", sel):
                    try:
                        pg.click(btn, timeout=2000)
                        pg.wait_for_timeout(800)
                        return True
                    except Exception:
                        return False
            return False

        # ---------- 1) 라이브 진입 팝업 ----------
        ctx, pg = open_fresh('ko')
        shown = False
        for _ in range(5):
            for _ in range(6):
                if upd(pg):
                    shown = True
                    break
                if not dismiss(pg):
                    break
                pg.wait_for_timeout(400)
            if shown:
                break
            pg.evaluate("() => localStorage.removeItem('dk.signal.entryPop.closed')")
            pg.reload(wait_until='domcontentloaded')
            pg.wait_for_timeout(4200)
        check('라이브에서 v3.66.1 팝업이 뜬다', shown)
        if shown:
            pg.wait_for_timeout(400)
            txt = pg.inner_text('#upPop')
            check('배지 v3.66.1', 'v3.66.1' in txt)
            check('시안 3줄 문구', all(w in txt for w in ('5인 솔랭 리플레이 인앱 재생', '굿즈 · 🎟️ 티켓팅 랭킹 분리',
                                                          '칭호 10개국어 자동 변환', '오늘 하루 보지 않기', '확인')))
            pg.screenshot(path=os.path.join(OUT, 'update-popup-live.png'))
            box = pg.evaluate("() => { const c=document.querySelector('#upPop .up-sheet').getBoundingClientRect();"
                              " const b=document.getElementById('upPopOk').getBoundingClientRect();"
                              " return {w:Math.round(c.width), bottom:Math.round(innerHeight-c.bottom), btnW:Math.round(b.width)}; }")
            report['sheetBox'] = box
            check('라이브 카드 폭 366 · 아래 12px · 민트 버튼이 넓게',
                  abs(box['w'] - 366) <= 2 and 8 <= box['bottom'] <= 20 and box['btnW'] > 150, box)

            # ---------- 2) 바로가기 → 라이브 리플레이 카드 썸네일 ----------
            pg.click('[data-up-go="replay"]')
            pg.wait_for_timeout(5000)
            check('바로가기로 영상 › 리플레이가 열린다',
                  pg.evaluate("() => !document.getElementById('videoPaneReplay').hidden"))
            pg.wait_for_timeout(1500)
            thumbs = pg.evaluate("""() => Array.from(document.querySelectorAll('#rpGrid .rp-item')).map(function (b) {
              const im = b.querySelector('.rp-thumb img');
              return {videoId: b.getAttribute('data-rp'), src: im ? im.getAttribute('src') : '', w: im ? im.naturalWidth : 0};
            })""")
            report['replayThumbs'] = thumbs
            report['liveReplayCount'] = len(thumbs)
            if not thumbs:
                # 지금 서버 색인(dk:replays)이 비어 있을 때 — 화면이 바르게 빈 상태를 보여 주는지만 확인합니다.
                check('라이브 리플레이 색인 0건 → 빈 상태 문구가 뜬다',
                      pg.evaluate("() => { const e=document.getElementById('rpEmpty'); return !!e && !e.hidden; }"))
            else:
                dd = [t for t in thumbs if 'ddragon.leagueoflegends.com/cdn/img/champion/splash/' in (t['src'] or '')]
                check('라이브 카드 썸네일이 전부 챔피언 스플래시', len(dd) == len(thumbs), [t['src'] for t in thumbs][:6])
                check('스플래시가 실제로 로드됨', all(t['w'] > 300 for t in dd), [t['w'] for t in dd][:6])
            pg.screenshot(path=os.path.join(OUT, 'replay-thumbs-live.png'))
        ctx.close()

        # ---------- 2b) 주간 한정 히든(#wkPop)은 예전 모양 그대로인지 ----------
        ctx, pg = open_fresh('ko')
        wk = pg.evaluate("""() => {
          document.querySelectorAll('.lg-modal').forEach(function (m) { m.hidden = true; });
          const m = document.getElementById('wkPop');
          m.setAttribute('data-open', String(Date.now() + 30 * 60 * 1000));
          m.hidden = false; document.body.classList.add('is-sheet');
          const s = m.querySelector('.up-sheet').getBoundingClientRect();
          const b = document.getElementById('wkPopGo').getBoundingClientRect();
          return {sheetW: Math.round(s.width), bottom: Math.round(innerHeight - s.bottom), btnW: Math.round(b.width)};
        }""")
        report['wkPopBox'] = wk
        check('라이브 주간 팝업은 예전 모양(전폭·버튼 100%)', wk['sheetW'] >= 388 and wk['btnW'] > 300, wk)
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, 'wkpop-live.png'))
        ctx.close()

        # ---------- 3) 영어 화면도 한 장 ----------
        ctx, pg = open_fresh('en')
        got = False
        for _ in range(4):
            for _ in range(6):
                if upd(pg):
                    got = True
                    break
                if not dismiss(pg):
                    break
                pg.wait_for_timeout(400)
            if got:
                break
            pg.evaluate("() => localStorage.removeItem('dk.signal.entryPop.closed')")
            pg.reload(wait_until='domcontentloaded')
            pg.wait_for_timeout(4200)
        if got:
            pg.wait_for_timeout(300)
            pg.screenshot(path=os.path.join(OUT, 'update-popup-live-en.png'))
        check('라이브 영어 팝업', got)
        ctx.close()

        browser.close()

    with open(os.path.join(OUT, 'report-live.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    bad = [c for c in report['checks'] if not c['ok']]
    print('\n%d checks · %d failed' % (len(report['checks']), len(bad)))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
