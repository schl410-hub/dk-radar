"""🧪 v3.58.1 로컬 화면 확인 — 팬 응원 제목 옆 소형 [🌐 자동 번역] 알약 + 설정 시트

    sh tools/with_dev.sh 8798 python3 tools/shoot_v3581_local.py 8798

 · 390px ko/en/th: 제목 줄 한 줄(넘침 0) · 알약 크기 · 시트 열림/닫힘
 · 1280px PC: 같은 화면
"""
import asyncio, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
BASE = 'http://127.0.0.1:' + PORT

DISMISS_JS = """() => {
  ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

SKIP_POPUPS_JS = """() => {
  const d = new Date();
  const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0');
  localStorage.setItem('dk.signal.votePop.hide', ymd);
  localStorage.setItem('dk.signal.supPop.hide', ymd);
}"""


async def shot(pg, name):
    await pg.screenshot(path=str(OUT / name))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        for code in ('ko', 'en', 'th'):
            await pg.goto(BASE + '/?tab=cheer&lang=' + code, wait_until='networkidle')
            await pg.evaluate(SKIP_POPUPS_JS)
            await pg.evaluate(DISMISS_JS)
            await pg.wait_for_timeout(700)
            info = await pg.evaluate("""() => {
              const row = document.querySelector('.fc-title-row'), pill = document.getElementById('tlPill');
              const t = document.querySelector('.fc-title-row .panel-title');
              const r = row.getBoundingClientRect(), pr = pill.getBoundingClientRect(), tr = t.getBoundingClientRect();
              return { rowW: r.width, pillW: pr.width, pillH: pr.height, titleW: tr.width,
                       sameLine: Math.abs((pr.top + pr.height/2) - (tr.top + tr.height/2)) < 6,
                       rowScroll: row.scrollWidth, rowClient: row.clientWidth,
                       pillText: pill.innerText.replace(/\\n/g, '|'), bar: !!document.getElementById('tlBar') };
            }""")
            print(code, info)
            await shot(pg, 'v3581-local-01-head-%s.png' % code)
            await pg.click('#tlPill')
            await pg.wait_for_timeout(420)
            await shot(pg, 'v3581-local-02-sheet-%s.png' % code)
            await pg.click('#trSheetOk')
            await pg.wait_for_timeout(250)
        await ctx.close()

        pctx = await b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2)
        pp = await pctx.new_page()
        await pp.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        await pp.evaluate(SKIP_POPUPS_JS)
        await pp.evaluate(DISMISS_JS)
        await pp.wait_for_timeout(600)
        await shot(pp, 'v3581-local-03-head-pc-ko.png')
        await pp.click('#tlPill')
        await pp.wait_for_timeout(400)
        await shot(pp, 'v3581-local-04-sheet-pc-ko.png')
        await pctx.close()
        print('pageerrors:', errs[:4])

asyncio.run(main())
