"""v3.60.0 상세 캡처 — 서포트 상세 카드 · 1초 응원 버튼 (390px)

    sh tools/with_dev.sh 8798 python3 tools/shoot_v360_detail.py 8798
"""
import asyncio, os, pathlib, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
BASE = 'http://127.0.0.1:' + PORT
OUT = pathlib.Path('/workspace/downloads/dk-signal'); OUT.mkdir(parents=True, exist_ok=True)

SKIP = """() => {
  const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide',ymd);
  localStorage.setItem('dk.signal.supPop.hide',ymd);
  localStorage.setItem('dk.signal.survey.done','1');
}"""
DISMISS = """() => { ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e){e.hidden=true;e.style.display='none';}}); document.body.classList.remove('is-sheet'); }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for code in ['ko', 'vi', 'id', 'th']:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("(c)=>localStorage.setItem('dk.signal.lang',c)", code)
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=' + code, wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.click('.tab[data-tab="official"]')
            await pg.wait_for_timeout(1200)
            await pg.evaluate(DISMISS)
            el = await pg.query_selector('.cal-day-item.sup-item')
            if el:
                await el.scroll_into_view_if_needed()
                await pg.wait_for_timeout(300)
                await el.screenshot(path=str(OUT / ('v360-supcard-%s.png' % code)))
                info = await pg.evaluate("""() => {
                  const li=[...document.querySelectorAll('.cal-day-item.sup-item .sup-rows li')];
                  return li.map(x=>{const b=x.querySelector('b'),i=x.querySelector('i');
                    const rb=b.getBoundingClientRect(), ri=i.getBoundingClientRect();
                    return {b:b.textContent.trim(), i:i.textContent.trim(), bTop:Math.round(rb.top), iTop:Math.round(ri.top), bRight:Math.round(rb.right), iLeft:Math.round(ri.left)};});
                }""")
                print(code, info)
            await pg.click('.tab[data-tab="cheer"]')
            await pg.wait_for_timeout(1200)
            await pg.evaluate(DISMISS)
            grid = await pg.query_selector('.rx-grid')
            if grid:
                await grid.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
                await grid.screenshot(path=str(OUT / ('v360-rx-%s.png' % code)))
            await ctx.close()
        await b.close()

asyncio.run(main())
