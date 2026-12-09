"""v3.59.0 라이브 캡처 + 확인 — https://dk-signal.vercel.app

    python3 tools/shoot_v3590_live.py

 · 390px 다크: 통산 리포트 · 챔피언 도감 · 시즌 책장
 · 390px 화이트: 통산 리포트
 · 390px 영어: 통산 리포트
 · 1280px PC: 통산 리포트
 · 라이브 값 확인(/api/config 3.59.0 · 히어로 수치 · 3탭 · 5인 컬러 · 넘침 0 · JS 오류 0)
"""
import asyncio, os, pathlib, sys
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PASS, FAIL = [], []

SKIP = """() => { const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0'); localStorage.setItem('dk.signal.votePop.hide',ymd); localStorage.setItem('dk.signal.supPop.hide',ymd); }"""
DISMISS = """() => { ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e) e.hidden=true;});
  document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:220]) if detail else ''))


async def prep(pg, lang='ko', base='black'):
    await pg.goto(BASE + '/?tab=records', wait_until='networkidle')
    await pg.evaluate("([l,b]) => { localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', b); }", [lang, base])
    await pg.goto(BASE + '/?tab=records&v=3590', wait_until='networkidle')
    await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
    await pg.wait_for_timeout(650)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await prep(pg)
        ver = await pg.evaluate("() => fetch('/api/config').then(r=>r.json()).then(j=>j.version)")
        ck('라이브 /api/config 3.59.0', ver == '3.59.0', ver)
        hero = await pg.inner_text('#rcPaneReport .rc-hero')
        ck('라이브 히어로 972/63/621/351/63.9%', all(v in hero for v in ['972', '63', '621', '351', '63.9%']), hero.replace('\n', ' ')[:100])
        teams = await pg.eval_on_selector_all('#rcPaneReport .rc-team', 'e=>e.map(x=>x.textContent)')
        ck('라이브 팀 구간(2026 T1 · 2027 DK)', 'T1 2025–26' in teams and '디플러스 기아 2027–' in teams, teams)
        ck('라이브 3탭', await pg.eval_on_selector_all('#rcTabs .rc-tab', 'e=>e.length') == 3)
        ov = await pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        ck('라이브 390px 넘침 0', ov <= 391, ov)
        bg = await pg.evaluate("() => getComputedStyle(document.querySelector('#rcPaneReport .rc-p.is-on .rc-av')).backgroundImage")
        ck('라이브 도란 노랑', 'rgb(246, 197, 68)' in bg, bg)
        await pg.screenshot(path=str(OUT / 'v3590-live-01-report-390-ko.png'))
        await pg.evaluate("()=>{const e=document.querySelector('#rcPaneReport .rc-card');window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-60);}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3590-live-01b-report-timeline-390.png'))

        await pg.click('#rcTabs [data-rc-tab=dex]')
        await pg.wait_for_timeout(500)
        await pg.evaluate('() => window.scrollTo(0,0)')
        head = (await pg.inner_text('#rcPaneDex .rc-dex-head')).replace('\n', ' ')
        ck('라이브 도감 63/173 · 36.4%', '63' in head and '36.4' in head, head[:90])
        await pg.click('#rcPaneDex [data-rc-share]')
        await pg.wait_for_timeout(1800)
        ck('라이브 공유 캔버스', await pg.evaluate("() => { const c=document.getElementById('rcShareCv'); return !!c && c.width===1080; }"))
        await pg.screenshot(path=str(OUT / 'v3590-live-02-dex-390-ko.png'))
        await pg.evaluate("() => { const e=document.getElementById('rcShareVeil'); if(e) e.remove(); }")
        await pg.evaluate("() => window.scrollTo(0,0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(OUT / 'v3590-live-02b-dex-390-ko-full.png'))

        await pg.click('#rcTabs [data-rc-tab=shelf]')
        await pg.wait_for_timeout(500)
        await pg.click('#rcPaneShelf [data-rc-p=doran]')
        await pg.wait_for_timeout(400)
        pf = (await pg.inner_text('#rcPaneShelf .rc-pf')).replace('\n', ' ')
        ck('라이브 시즌 책장 2026 T1 / 2027 Dplus Kia', '2026' in pf and 'T1' in pf and '2027' in pf and 'Dplus Kia' in pf, pf[:120])
        ck('라이브 책등 9권', await pg.eval_on_selector_all('#rcPaneShelf .rc-spine', 'e=>e.length') == 9)
        await pg.evaluate("() => window.scrollTo(0,0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(OUT / 'v3590-live-03-shelf-390-ko.png'))
        await pg.evaluate("()=>{const e=document.querySelector('#rcPaneShelf .rc-shelf');window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-60);}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3590-live-03b-shelf-books-390.png'))

        await prep(pg, 'ko', 'white')
        await pg.click('#rcTabs [data-rc-tab=report]')
        await pg.wait_for_timeout(450)
        await pg.screenshot(path=str(OUT / 'v3590-live-04-report-390-white.png'))

        await prep(pg, 'en', 'black')
        await pg.click('#rcTabs [data-rc-tab=report]')
        await pg.wait_for_timeout(450)
        await pg.screenshot(path=str(OUT / 'v3590-live-05-report-390-en.png'))

        ck('라이브 JS 오류 0', not errs, errs[:3])
        await ctx.close()

        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900})
        pg2 = await ctx2.new_page()
        await pg2.goto(BASE + '/?tab=records&v=3590', wait_until='networkidle')
        await pg2.evaluate(SKIP); await pg2.evaluate(DISMISS)
        await pg2.wait_for_timeout(700)
        await pg2.screenshot(path=str(OUT / 'v3590-live-06-report-1280.png'))
        await pg2.click('#rcTabs [data-rc-tab=dex]')
        await pg2.wait_for_timeout(500)
        await pg2.screenshot(path=str(OUT / 'v3590-live-07-dex-1280.png'))
        await ctx2.close()
        await b.close()

    print('\n===== LIVE: %d PASS / %d FAIL =====' % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


asyncio.run(main())
