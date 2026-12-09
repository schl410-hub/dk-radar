"""🌐 v3.58.1 라이브 확인 — 팬 응원 제목 옆 소형 [🌐 자동 번역] 알약 + 설정 시트

    python3 tools/shoot_v3581_live.py

 · https://dk-signal.vercel.app/api/config 3.58.1 · sw v102 · index.html 새 구조
 · 390px ko/en/th: 제목 줄 한 줄 · 알약 · 시트 열림/닫힘 (스크린샷 downloads/dk-signal/v3581-live-*.png)
 · 1280 PC: 같은 화면
"""
import asyncio, json, os, pathlib, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)

SKIP = """() => { const d = new Date();
  const y = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0');
  localStorage.setItem('dk.signal.votePop.hide', y); localStorage.setItem('dk.signal.supPop.hide', y); }"""
DISMISS = """() => { ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{
  const e = document.getElementById(id); if (e) e.hidden = true; });
  document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=20) as r:
        return r.read().decode()


async def main():
    cfg = json.loads(get('/api/config'))
    print('config version:', cfg.get('version'))
    print('sw cache v102:', 'dk-signal-v102' in get('/sw.js'))
    idx = get('/?lang=ko')
    print('index: tlPill', 'id="tlPill"' in idx, '| trSheet', 'id="trSheet"' in idx, '| tl-bar gone', 'id="tlBar"' not in idx)

    async with async_playwright() as p:
        b = await p.chromium.launch()
        for code in ('ko', 'en', 'th'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/?tab=cheer&lang=' + code, wait_until='networkidle')
            await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
            await pg.wait_for_timeout(900)
            geo = await pg.evaluate("""() => {
              const row = document.querySelector('.fc-title-row'), pill = document.getElementById('tlPill');
              const t = row.querySelector('.panel-title');
              const pr = pill.getBoundingClientRect(), tr = t.getBoundingClientRect();
              return { pill: pill.innerText.replace(/\\n/g, ' '), pillW: Math.round(pr.width),
                       sameLine: Math.abs((pr.top + pr.height/2) - (tr.top + tr.height/2)) < 6,
                       gap: Math.round(pr.left - tr.right), oldBar: !!document.getElementById('tlBar'),
                       doc: document.documentElement.scrollWidth - document.documentElement.clientWidth };
            }""")
            print(code, geo, 'errors:', errs[:2])
            await pg.screenshot(path=str(OUT / ('v3581-live-01-head-%s.png' % code)))
            await pg.click('#tlPill'); await pg.wait_for_timeout(500)
            opened = await pg.is_visible('#trSheet')
            sheet_t = await pg.inner_text('#trTitle')
            chips = await pg.eval_on_selector_all('#tlChips .tl-chip', 'els=>els.length')
            print(code, 'sheet open:', opened, '| title:', sheet_t, '| chips:', chips)
            await pg.screenshot(path=str(OUT / ('v3581-live-02-sheet-%s.png' % code)))
            await pg.click('#trSheetOk'); await pg.wait_for_timeout(300)
            print(code, 'sheet closed:', await pg.is_hidden('#trSheet'))
            await ctx.close()

        ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2)
        pg = await ctx.new_page()
        await pg.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=str(OUT / 'v3581-live-03-head-pc-ko.png'))
        await pg.click('#tlPill'); await pg.wait_for_timeout(450)
        await pg.screenshot(path=str(OUT / 'v3581-live-04-sheet-pc-ko.png'))
        print('pc sheet:', await pg.is_visible('#trSheet'))
        await ctx.close()
        await b.close()

asyncio.run(main())
