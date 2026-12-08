"""v3.57.0 라이브 확인 + 모바일 캡처 (390×844 @2x)

 · 라이브 https://dk-signal.vercel.app — 진짜 DB 에 아무것도 쓰지 않습니다(읽기만)
 · 0/7 잠김 · 출몰(작게 움직임) · 톡! 잡기 팝업 · 도감 7/7 · 완주 카드 · 치지직 롤파크
"""
import asyncio, os, pathlib
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
SEED7 = ['doran', 'kanavi', 'showmaker', 'smash', 'delight', 'car', 'fan']


async def dismiss(pg):
    for _ in range(3):
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(300)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR')
        errs = []

        # ---------- 1) 0/7 — 게임 탭 잠김 ----------
        pg = await ctx.new_page()
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await dismiss(pg)
        await pg.wait_for_timeout(600)
        lock_txt = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        print('locked switch:', lock_txt.replace('\n', ' | '))
        await pg.screenshot(path=str(OUT / 'v3570-live-01-game-locked.png'))

        # ---------- 2) 홈 — 자연 출몰 ----------
        await pg.evaluate("() => document.querySelector('[data-tab=\"feed\"]').click()")
        await pg.wait_for_timeout(300)
        got = False
        for _ in range(14):
            await pg.wait_for_timeout(1500)
            n = await pg.eval_on_selector_all('.dkf', 'els => els.length')
            if n:
                got = True
                break
        print('spawn appeared:', got)
        if got:
            box = await pg.eval_on_selector('.dkf', 'e => { const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, w:r.width, h:r.height, src: e.querySelector("img").getAttribute("src"), cls: e.className}; }')
            print('spawn box:', box)
            await pg.screenshot(path=str(OUT / 'v3570-live-02-spawn.png'))
            await pg.wait_for_timeout(1200)
            box2 = await pg.eval_on_selector('.dkf', 'e => { const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, w:r.width}; }')
            print('moved:', round(box2['x'] - box['x'], 1), 'px in 1.2s')
            await pg.screenshot(path=str(OUT / 'v3570-live-03-spawn-move.png'))
            await pg.mouse.click(box2['x'] + box2['w'] / 2, box2['y'] + 25)
            await pg.wait_for_timeout(900)
            visible = await pg.is_visible('#dkfCatch')
            print('catch popup:', visible)
            if visible:
                print('caught:', (await pg.inner_text('#dkfCNick')).replace('\n', ' '), '/', await pg.inner_text('#dkfCN'))
                print('line:', await pg.inner_text('#dkfCLine'))
                await pg.screenshot(path=str(OUT / 'v3570-live-04-catch.png'))
                await pg.click('#dkfCatch .dkf-btn.is-s')
                await pg.wait_for_timeout(400)

        # ---------- 3) 도감 7/7 + 완주 카드 ----------
        pg2 = await ctx.new_page()
        pg2.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        got = {i: {"at": "2026-12-08T12:00:00.000Z", "fast": 0} for i in SEED7}
        import json as _json
        await pg2.add_init_script("""(() => {
          try {
            const got = %s;
            localStorage.setItem('dk.signal.dex', JSON.stringify({ got, spawn: true, title: true, doneAt: 1765000000000 }));
            localStorage.setItem('dk.signal.lang', 'ko');
          } catch (e) {}
        })();""" % _json.dumps(got))
        await pg2.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await dismiss(pg2)
        await pg2.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
        await pg2.wait_for_timeout(900)
        await pg2.screenshot(path=str(OUT / 'v3570-live-05-dex.png'))
        await pg2.click('#dkfCardBtn')
        await pg2.wait_for_timeout(1600)
        await pg2.screenshot(path=str(OUT / 'v3570-live-06-card.png'))

        # ---------- 4) 치지직 롤파크 ----------
        pg3 = await ctx.new_page()
        pg3.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg3.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await dismiss(pg3)
        await pg3.evaluate("() => document.querySelector('[data-game-open]').click()")
        await pg3.wait_for_timeout(3200)
        fr = [f for f in pg3.frames if 'ticketing' in f.url]
        if fr:
            body = await fr[0].inner_text('body')
            print('치지직 롤파크:', '치지직 롤파크' in body, '| 지지직:', '지지직' in body)
            print('om-dots:', await fr[0].eval_on_selector_all('.om-dots', 'els => els.length'))
        await pg3.screenshot(path=str(OUT / 'v3570-live-07-ticketing.png'))

        # ---------- 5) EN 도감 ----------
        pg4 = await ctx.new_page()
        await pg4.goto(BASE + '/?tab=game&lang=en', wait_until='networkidle')
        await dismiss(pg4)
        await pg4.wait_for_timeout(400)
        await pg4.screenshot(path=str(OUT / 'v3570-live-08-game-en-locked.png'))

        print('console errors:', errs[:6])
        await b.close()

asyncio.run(main())
