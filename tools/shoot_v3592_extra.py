"""🧹 v3.59.2 라이브 보조 캡처 — 홈 상단(배너 4종 자리) 390px + PC 1280px 빈 카드 확인

    python3 tools/shoot_v3592_extra.py
"""
import asyncio, os, pathlib

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal'); OUT.mkdir(parents=True, exist_ok=True)
SKIP = """() => { const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9'); localStorage.setItem('dk.signal.votePop.hide',ymd); localStorage.setItem('dk.signal.supPop.hide',ymd);
  localStorage.removeItem('dk.signal.homeCards'); localStorage.setItem('dk.signal.base','black'); localStorage.setItem('dk.signal.lang','ko'); }"""
DISMISS = """() => { ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e){e.hidden=true;e.style.display='none';e.remove();}});
  document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""
PROBE = """() => {
  const cards = [...document.querySelectorAll('#homeGrid [data-card]')];
  return { empty: cards.filter(el => !(el.innerText||'').trim()).map(el => el.getAttribute('data-card')),
           cards: cards.map(el => el.getAttribute('data-card')),
           cols: [...document.querySelectorAll('#homeGrid [data-col] > [data-card]')].map(el => el.parentNode.getAttribute('data-col') + ':' + el.getAttribute('data-card')),
           docH: Math.round(document.documentElement.scrollHeight) };
}"""


async def run(p, w, h, name, scroll_to=None, full=False):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, service_workers='block')
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + '/', wait_until='domcontentloaded')
    await pg.evaluate(SKIP)
    await pg.goto(BASE + '/?v=3592', wait_until='networkidle')
    await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
    await pg.wait_for_timeout(1800)
    if scroll_to:
        await pg.evaluate(scroll_to)
        await pg.wait_for_timeout(600)
    info = await pg.evaluate(PROBE)
    print(name, info)
    await pg.screenshot(path=str(OUT / name), full_page=full)
    await ctx.close(); await b.close()
    return info, errs


async def main():
    async with async_playwright() as p:
        await run(p, 390, 844, 'v3592-live-top-dark.png')
        d, e1 = await run(p, 1280, 900, 'v3592-live-pc-1280.png', full=True)
        print('pc errors', e1[:2])
        assert not d['empty'], d['empty']

asyncio.run(main())
