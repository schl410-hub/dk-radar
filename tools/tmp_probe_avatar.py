"""v3.60.2 아바타 1글자 배지 확인 — 한국어 화면에서도 D·K·S·S·D 인지

    sh tools/with_dev.sh 8808 python3 tools/tmp_probe_avatar.py 8808
"""
import asyncio, os, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:' + sys.argv[1]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        await pg.goto(BASE + '/', wait_until='networkidle')
        await pg.evaluate("()=>localStorage.setItem('dk.signal.lang','ko')")
        await pg.evaluate("""()=>{const d=new Date();const y=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
          localStorage.setItem('dk.signal.update.seen','9.9.9');localStorage.setItem('dk.signal.votePop.hide',y);
          localStorage.setItem('dk.signal.supPop.hide',y);localStorage.setItem('dk.signal.survey.done','1');}""")
        await pg.goto(BASE + '/?v=3602&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1400)
        await pg.evaluate("""()=>{['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.style.display='none';}});document.body.classList.remove('is-sheet');}""")
        print('home', await pg.evaluate("()=>[...document.querySelectorAll('.hr-av,.mp-av,.pick-av')].slice(0,14).map(e=>e.innerText.trim())"))
        await pg.screenshot(path='/workspace/downloads/dk-signal/v3602-avatar-ko-home.png')
        for tab in ('cheer', 'solo'):
            await pg.click('.tab[data-tab="%s"]' % tab)
            await pg.wait_for_timeout(1300)
            print(tab, await pg.evaluate("()=>[...document.querySelectorAll('.mp-av,.bc i,.rc-p,.rc-pf-av,.av,.hr-av')].slice(0,18).map(e=>(e.innerText||'').trim()).filter(Boolean)"))
            await pg.screenshot(path='/workspace/downloads/dk-signal/v3602-avatar-ko-%s.png' % tab)
        try:
            await pg.click('[data-match-view="records"]', timeout=2500)
            await pg.wait_for_timeout(1400)
        except Exception:
            pass
        print('records', await pg.evaluate("()=>[...document.querySelectorAll('.rc-p,.rc-pf,.rc-card [class*=av]')].slice(0,20).map(e=>(e.innerText||'').trim().slice(0,4)).filter(Boolean)"))
        await pg.screenshot(path='/workspace/downloads/dk-signal/v3602-avatar-ko-records.png')
        await b.close()

asyncio.run(main())
