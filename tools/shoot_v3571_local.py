"""v3.57.1 빠른 확인 캡처 — 0/7 게임 탭(도감 완전 숨김) · 첫 잡기 짠! · 홈 설문 배너 폭

    sh tools/with_dev.sh 8794 python3 tools/shoot_v3571_local.py 8794
"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8794'
BASE = 'http://127.0.0.1:' + PORT


async def dismiss(pg):
    for _ in range(2):
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(250)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()

        # 1) 0/7 게임 탭 — 스위치·도감 카드가 통째로 숨고 티켓팅만
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        print('switch hidden:', await pg.is_hidden('#gpSwitch'))
        print('card hidden:', await pg.is_hidden('.dkf-gm-in'))
        print('data-dex:', await pg.get_attribute('html', 'data-dex'))
        await pg.screenshot(path=str(OUT / 'v3571-01-game-0of7.png'))

        # 2) 첫 잡기 → 게임 탭에서 짠!
        await pg.evaluate("() => document.querySelector('[data-tab=\"feed\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.__DKF_TEST__.catchNow('doran')")
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=str(OUT / 'v3571-02a-catch.png'))
        await pg.click('#dkfCatch .dkf-btn.is-s')
        await pg.wait_for_timeout(300)
        await pg.click('[data-tab="game"]')
        await pg.wait_for_timeout(160)
        print('reveal class:', await pg.eval_on_selector('#gpSwitch', 'e => e.className'))
        await pg.screenshot(path=str(OUT / 'v3571-02-reveal.png'))

        # 3) 1/7 게임 탭 다시 열기
        await pg.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await dismiss(pg)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3571-02b-game-1of7.png'))

        # 4) 홈 설문 배너 폭
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(900)
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.classList.remove('is-sheet'); document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3571-03-home-banner.png'))
        bn = await pg.eval_on_selector('#surveyBn', 'e => e.getBoundingClientRect().toJSON()')
        pk = await pg.eval_on_selector('#pickBanner', 'e => e.getBoundingClientRect().toJSON()')
        meta = await pg.eval_on_selector('.feed-meta', 'e => e.getBoundingClientRect().toJSON()')
        print('banner L/R:', round(bn['left'], 1), round(bn['right'], 1))
        print('pick   L/R:', round(pk['left'], 1), round(pk['right'], 1))
        print('gap to date row:', round(bn['top'] - meta['bottom'], 1))
        await pg.screenshot(path=str(OUT / 'v3571-03b-home-top.png'),
                            clip={'x': 0, 'y': 0, 'width': 390, 'height': 420})

        # 5) 화이트 테마에서도 배너 폭 확인
        await pg.evaluate("() => localStorage.setItem('dk.signal.base','white')")
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(900)
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.classList.remove('is-sheet'); document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3571-03c-home-white.png'),
                            clip={'x': 0, 'y': 0, 'width': 390, 'height': 420})
        await pg.evaluate("() => localStorage.setItem('dk.signal.base','black')")

        await b.close()

asyncio.run(main())
