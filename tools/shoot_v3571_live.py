"""v3.57.1 라이브 확인 캡처 — 0/7 게임 탭 · 1/7 도감 실루엣 · 홈 설문 배너 폭

    python3 tools/shoot_v3571_live.py
"""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'https://dk-signal.vercel.app'

HIDE = """() => {
  ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  locale='ko-KR', user_agent=('Mozilla/5.0 (Linux; Android 14; SM-S918N) '
                                  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'))
        pg = await ctx.new_page()

        # ---------- 1) 0/7 — 게임 탭에 도감 UI 가 없음 ----------
        await pg.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(800)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(300)
        print('0/7 switch hidden:', await pg.is_hidden('#gpSwitch'))
        print('0/7 card hidden:', await pg.is_hidden('.dkf-gm-in'))
        print('0/7 data-dex:', await pg.get_attribute('html', 'data-dex'))
        print('0/7 version:', await pg.evaluate("() => document.querySelector('meta[name=description]') && 1"))
        await pg.screenshot(path=str(OUT / 'v3571-live-01-game-0of7.png'))

        # ---------- 2) 1/7 — 도감 미수집 칸 실루엣 ----------
        await pg.evaluate("""() => localStorage.setItem('dk.signal.dex', JSON.stringify({
          got: { doran: { at: '2026-12-09T00:10:00.000Z', fast: 0 } }, spawn: true, title: true, doneAt: 0 }))""")
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(800)
        await pg.evaluate(HIDE)
        await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(OUT / 'v3571-live-02-dex-1of7.png'))
        lk = await pg.evaluate("""() => {
          const img = document.querySelector('#dkfGrid .dkf-tile.is-lock img');
          const cs = getComputedStyle(img);
          return { filter: cs.filter, opacity: cs.opacity };
        }""")
        print('locked img style:', lk)
        await pg.locator('#dkfGrid .dkf-tile.is-lock').first.screenshot(path=str(OUT / 'v3571-live-02b-lock-tile.png'))
        await pg.locator('#dkfGrid').screenshot(path=str(OUT / 'v3571-live-02c-dex-grid.png'))

        # ---------- 3) 홈 — 설문 배너 폭 ----------
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1200)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(500)
        bn = await pg.eval_on_selector('#surveyBn', 'e => e.getBoundingClientRect().toJSON()')
        pk = await pg.eval_on_selector('#pickBanner', 'e => e.getBoundingClientRect().toJSON()')
        meta = await pg.eval_on_selector('.feed-meta', 'e => e.getBoundingClientRect().toJSON()')
        print('banner L/R:', round(bn['left'], 1), round(bn['right'], 1))
        print('pick   L/R:', round(pk['left'], 1), round(pk['right'], 1))
        print('gap to date row:', round(bn['top'] - meta['bottom'], 1))
        await pg.screenshot(path=str(OUT / 'v3571-live-03-home.png'))
        await pg.screenshot(path=str(OUT / 'v3571-live-03b-home-top.png'),
                            clip={'x': 0, 'y': 0, 'width': 390, 'height': 430})

        # ---------- 4) 가만히 있으면 안 뜸(라이브 · 20초 관찰) ----------
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1000)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(20000)
        print('idle friends on screen (20s):', await pg.eval_on_selector_all('.dkf', 'els => els.length'))

        await b.close()

asyncio.run(main())
