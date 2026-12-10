"""v3.60.2 라이브 최종 확인 — 아바타·메시지북 칩·기록실 카드 + 주요 화면 캡처

    python3 tools/shoot_v3602_live.py
"""
import asyncio, os, pathlib
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
SKIP_JS = """()=>{const d=new Date();const y=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');localStorage.setItem('dk.signal.updateSeen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide',y);localStorage.setItem('dk.signal.supPop.hide',y);localStorage.setItem('dk.signal.survey.done','1');}"""
CLEAR = """()=>{['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.style.display='none';}});document.body.classList.remove('is-sheet');document.body.style.overflow='';}"""


async def open_lang(b, lang, view=None, theme='dark'):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = await ctx.new_page()
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate("""(o)=>{localStorage.setItem('dk.signal.lang',o.lang);localStorage.setItem('dk.signal.base',o.theme);
      if(o.view) localStorage.setItem('dk.signal.cheerView',o.view);}""", {'lang': lang, 'theme': theme, 'view': view})
    await pg.evaluate(SKIP_JS)
    await pg.goto(BASE + '/?v=3602&lang=' + lang, wait_until='networkidle')
    await pg.evaluate(SKIP_JS); await pg.evaluate(CLEAR)
    await pg.wait_for_timeout(1500)
    await pg.evaluate(CLEAR)
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ① 한국어 — 메시지북 5인 칩
        ctx, pg = await open_lang(b, 'ko', view='book')
        await pg.click('.tab[data-tab="cheer"]')
        await pg.wait_for_timeout(1600)
        await pg.evaluate(CLEAR)
        chips = await pg.query_selector('#bkChips')
        if chips:
            await chips.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
            await chips.screenshot(path=str(OUT / 'v3602-live-ko-bkchips.png'))
        print('KO chips', await pg.evaluate("()=>[...document.querySelectorAll('#bkChips .bc')].map(b=>[(b.querySelector('i').textContent||'').trim(), b.querySelector('b').textContent.trim(), b.classList.contains('is-on')])"))
        await pg.screenshot(path=str(OUT / 'v3602-live-ko-messagebook.png'))
        # ② 한국어 — 기록실 5인 카드
        await pg.click('.tab[data-tab="solo"]')
        await pg.wait_for_timeout(900)
        await pg.click('[data-match-view="records"]')
        await pg.wait_for_timeout(1600)
        await pg.evaluate(CLEAR)
        print('KO records', await pg.evaluate("()=>[...document.querySelectorAll('.rc-p')].map(e=>e.innerText.replace(/\\n/g,' ').slice(0,12))"))
        await pg.screenshot(path=str(OUT / 'v3602-live-ko-records.png'))
        await ctx.close()

        # ③ 한국어 — 캘린더
        ctx, pg = await open_lang(b, 'ko')
        await pg.click('.tab[data-tab="official"]')
        await pg.wait_for_timeout(1600)
        await pg.evaluate(CLEAR)
        await pg.screenshot(path=str(OUT / 'v3602-live-ko-calendar.png'))
        el = await pg.query_selector('.cal-day-item.sup-item')
        if el:
            await el.scroll_into_view_if_needed(); await pg.wait_for_timeout(250)
            await el.screenshot(path=str(OUT / 'v3602-live-ko-calendar-card.png'))
        await ctx.close()

        # ④ 영어 — 홈
        ctx, pg = await open_lang(b, 'en')
        await pg.screenshot(path=str(OUT / 'v3602-live-en-home.png'))
        await ctx.close()

        # ⑤ 번체 — 5인 보드(한자)
        ctx, pg = await open_lang(b, 'tw')
        y = await pg.evaluate("""()=>{const r=document.querySelector('.hm-row'); let e=r; while(e && !e.classList.contains('hm-block') && e.tagName!=='SECTION') e=e.parentElement; return e? e.getBoundingClientRect().top+scrollY : null;}""")
        if y:
            await pg.evaluate("(y)=>window.scrollTo(0, y-60)", y)
            await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT / 'v3602-live-tw-roster.png'))
        print('TW roster', await pg.evaluate("()=>[...document.querySelectorAll('.hm-row .hr-nm')].map(e=>e.innerText.replace(/\\n/g,' '))"))
        await ctx.close()
        await b.close()

asyncio.run(main())
