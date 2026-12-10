"""🌐 v3.60.0 라이브 확인 — 한국어 캘린더 · 영어 홈 · 번체(한자) 홈 스크린샷

    python3 tools/shoot_v360_live.py

  · 390×844 · 라이브 https://dk-signal.vercel.app
  · 번체 화면에서 5인 본명 한자(崔玄準·徐進赫·許秀·申錦財·劉煥中)가 그대로 보이는지 텍스트로도 확인
"""
import asyncio, os, pathlib, re
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal'); OUT.mkdir(parents=True, exist_ok=True)

SKIP = """() => {
  const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide',ymd);
  localStorage.setItem('dk.signal.supPop.hide',ymd);
  localStorage.setItem('dk.signal.survey.done','1');
}"""
DISMISS = """() => { ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e){e.hidden=true;e.style.display='none';}}); document.body.classList.remove('is-sheet'); }"""

HANJA = {'崔玄準': 'Doran', '徐進赫': 'Kanavi', '許秀': 'ShowMaker', '申錦財': 'Smash', '劉煥中': 'Delight'}


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        try:
            # ① 한국어 캘린더
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("()=>localStorage.setItem('dk.signal.lang','ko')")
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=ko', wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.click('.tab[data-tab="official"]')
            await pg.wait_for_timeout(1600)
            await pg.evaluate(DISMISS)
            await pg.screenshot(path=str(OUT / 'v360-live-ko-calendar.png'))
            el = await pg.query_selector('.cal-day-item.sup-item')
            if el:
                await el.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
                await el.screenshot(path=str(OUT / 'v360-live-ko-calendar-card.png'))
            # 캘린더 탭 인원·겹침 확인
            info = await pg.evaluate("""() => ({ver: document.title, hOver: document.documentElement.scrollWidth - innerWidth,
                sup: !!document.querySelector('.cal-day-item.sup-item')})""")
            print('KO calendar', info)
            await ctx.close()

            # ② 영어 홈
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("()=>localStorage.setItem('dk.signal.lang','en')")
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=en', wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.wait_for_timeout(1600)
            await pg.evaluate(DISMISS)
            await pg.screenshot(path=str(OUT / 'v360-live-en-home.png'))
            print('EN home title', await pg.title())
            print('EN brand', await pg.evaluate("()=>{const e=document.querySelector('.brand-name'); return {t:e.innerText, cut:e.scrollWidth-e.clientWidth};}"))
            await ctx.close()

            # ③ 번체 홈 — 5인 한자
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("()=>localStorage.setItem('dk.signal.lang','tw')")
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=tw', wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.wait_for_timeout(1800)
            await pg.evaluate(DISMISS)
            await pg.screenshot(path=str(OUT / 'v360-live-tw-home.png'))
            body = await pg.evaluate("()=>document.body.innerText")
            found = {k: (k in body) for k in HANJA}
            print('TW hanja', found)
            print('TW brand', await pg.evaluate("()=>{const e=document.querySelector('.brand-name'); return {t:e.innerText, cut:e.scrollWidth-e.clientWidth};}"))
            # 5인 보드가 화면 밖이면 그 카드만 캡처
            card = await pg.query_selector('.hm-roster, #homeRoster, .roster-card')
            if card:
                await card.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
                await card.screenshot(path=str(OUT / 'v360-live-tw-roster.png'))
            await ctx.close()
        finally:
            await b.close()

asyncio.run(main())
