"""v3.60.2 메시지북 5인 칩 배지 — 글자(D·K·S·S·D)와 선택 상태 대비 확인

    sh tools/with_dev.sh 8811 python3 tools/check_v360_bkchips.py 8811
"""
import asyncio, os, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:' + sys.argv[1]
OUT = '/workspace/downloads/dk-signal'


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        bad = []
        for theme in ('dark', 'white'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("""(t)=>{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.base',t);
              localStorage.setItem('dk.signal.cheerView','book');
              const d=new Date();const y=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
              localStorage.setItem('dk.signal.update.seen','9.9.9');localStorage.setItem('dk.signal.votePop.hide',y);
              localStorage.setItem('dk.signal.supPop.hide',y);localStorage.setItem('dk.signal.survey.done','1');}""", theme)
            await pg.goto(BASE + '/?v=3602&lang=ko', wait_until='networkidle')
            await pg.wait_for_timeout(1500)
            await pg.evaluate("""()=>{['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.style.display='none';}});document.body.classList.remove('is-sheet');}""")
            await pg.click('.tab[data-tab="cheer"]')
            await pg.wait_for_timeout(1500)
            info = await pg.evaluate("""() => {
              return [...document.querySelectorAll('#bkChips .bc')].map(b => {
                const i = b.querySelector('i'); const cs = getComputedStyle(i);
                const rgb = cs.color.match(/\\d+/g).map(Number);
                return { letter: (i.textContent||'').trim(), on: b.classList.contains('is-on'),
                         color: cs.color, bg: cs.backgroundColor, dark: (rgb[0]+rgb[1]+rgb[2])/3 < 90 };
              });
            }""")
            print(theme, info)
            letters = [x['letter'] for x in info]
            if letters != ['D', 'K', 'S', 'S', 'D']:
                bad.append('%s 배지 글자 %s' % (theme, letters))
            for x in info:
                if x['on'] and not x['dark']:
                    bad.append('%s 선택 배지 대비 부족 %s' % (theme, x))
            if theme == 'dark':
                el = await pg.query_selector('#bkChips')
                if el:
                    await el.scroll_into_view_if_needed()
                    await pg.wait_for_timeout(300)
                    await el.screenshot(path=OUT + '/v3602-bkchips-dark.png')
            else:
                el = await pg.query_selector('#bkChips')
                if el:
                    await el.scroll_into_view_if_needed()
                    await pg.wait_for_timeout(300)
                    await el.screenshot(path=OUT + '/v3602-bkchips-white.png')
            await ctx.close()
        await b.close()
        print('\n== bk chips ==')
        print('FAIL\n - ' + '\n - '.join(bad) if bad else 'PASS — 글자 D·K·S·S·D · 선택 배지 짙은 잉크 대비')
        raise SystemExit(1 if bad else 0)

asyncio.run(main())
