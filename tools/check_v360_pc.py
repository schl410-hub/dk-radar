"""v3.60.0 PC(1280) 회귀 확인 — 홈 상단 · 캘린더 서포트 카드가 넓은 화면에서 깨지지 않는지

    sh tools/with_dev.sh 8805 python3 tools/check_v360_pc.py 8805
"""
import asyncio, os, pathlib, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8805'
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
        bad = []
        for code in ['ko', 'en']:
            ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, )
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("(c)=>localStorage.setItem('dk.signal.lang',c)", code)
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=' + code, wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.wait_for_timeout(1300)
            await pg.screenshot(path=str(OUT / ('v360-pc-home-%s.png' % code)))
            h = await pg.evaluate("""() => {
              const g=document.getElementById('homeCustomBtn');
              return { w: Math.round(g.getBoundingClientRect().width), label: g.innerText.trim(),
                       hOver: document.documentElement.scrollWidth - window.innerWidth };
            }""")
            await pg.click('.tab[data-tab="official"]')
            await pg.wait_for_timeout(1300)
            await pg.evaluate(DISMISS)
            await pg.screenshot(path=str(OUT / ('v360-pc-cal-%s.png' % code)))
            c = await pg.evaluate("""() => {
              const el=document.querySelector('.cal-day-item.sup-item');
              if(!el) return null;
              const li=[...el.querySelectorAll('.sup-rows li')].map(x=>{
                const b=x.querySelector('b'), i=x.querySelector('i');
                const rb=b.getBoundingClientRect(), ri=i.getBoundingClientRect();
                return { b:b.textContent.trim().slice(0,24), sameRow: Math.abs(rb.y-ri.y)<4,
                         overlap: Math.abs(rb.y-ri.y)<4 && rb.right>ri.left+0.6 };
              });
              return { li, hOver: document.documentElement.scrollWidth - window.innerWidth };
            }""")
            print(code, 'PC home', h)
            print(code, 'PC cal', c)
            if h['hOver'] > 1 or (c and c['hOver'] > 1): bad.append('%s 가로 스크롤' % code)
            for r in (c['li'] if c else []):
                if r['overlap']: bad.append('%s PC 겹침 %s' % (code, r))
            if errs: bad.append('%s JS 오류 %s' % (code, errs[:2]))
            await ctx.close()
        await b.close()
        print('\n== PC 1280 ==')
        print('FAIL\n - ' + '\n - '.join(bad) if bad else 'PASS — 1280 겹침·가로스크롤 0')
        raise SystemExit(1 if bad else 0)

asyncio.run(main())
