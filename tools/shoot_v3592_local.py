"""🧪 v3.59.2 로컬 화면 확인 — 홈 하단 빈 막대 4개(fixed 카드) 제거

    sh tools/with_dev.sh 8796 python3 tools/shoot_v3592_local.py 8796

 · 390px 홈: data-card 4종(dday·game·survey·q)이 카드로 그려지지 않는지 · 빈 hc-card 0
 · 기존 배너 4종·⚙️ 홈 편집 표시/동작 확인 · 다크/라이트 캡처(하단 = 5인 다가오는 기념일 아래·푸터 위)
"""
import asyncio, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8796'
BASE = 'http://127.0.0.1:' + PORT

DISMISS_JS = """() => {
  ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; e.remove(); }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

SKIP_POPUPS_JS = """() => {
  const d = new Date();
  const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide', ymd);
  localStorage.setItem('dk.signal.supPop.hide', ymd);
}"""

PROBE_JS = """() => {
  const cards = [...document.querySelectorAll('#homeGrid [data-card]')];
  const empty = cards.filter(el => (el.innerText || '').trim() === '');
  return {
    all: cards.map(el => el.getAttribute('data-card')),
    empty: empty.map(el => el.getAttribute('data-card')),
    emptyH: empty.map(el => Math.round(el.getBoundingClientRect().height)),
    dday: (() => { const e = document.getElementById('ddayBn'); return e ? { hidden: e.hidden, h: Math.round(e.getBoundingClientRect().height), txt: (e.innerText||'').trim().slice(0,30) } : null; })(),
    game: (() => { const e = document.getElementById('gameBn'); return e ? { hidden: e.hidden, h: Math.round(e.getBoundingClientRect().height), txt: (e.innerText||'').trim().slice(0,30) } : null; })(),
    survey: (() => { const e = document.getElementById('surveyBn'); return e ? { hidden: e.hidden, h: Math.round(e.getBoundingClientRect().height), txt: (e.innerText||'').trim().slice(0,30) } : null; })(),
    q: (() => { const e = document.getElementById('cheerBn'); return e ? { hidden: e.hidden, hideQ: e.classList.contains('is-hide-q'), h: Math.round(e.getBoundingClientRect().height), txt: (e.innerText||'').trim().slice(0,30) } : null; })(),
    gear: (() => { const e = document.getElementById('homeCustomBtn'); return e ? (e.innerText||'').trim() : null; })(),
    docH: Math.round(document.documentElement.scrollHeight)
  };
}"""


async def bottom_shot(pg, name):
    """홈 맨 아래(푸터 위)가 화면에 들어오게 스크롤해 캡처합니다."""
    await pg.evaluate("""() => {
      const f = document.querySelector('#panel-feed .foot');
      if (f) f.scrollIntoView({ block: 'end' });
      window.scrollBy(0, 0);
    }""")
    await pg.wait_for_timeout(450)
    await pg.screenshot(path=str(OUT / name))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        bad = []
        for base_theme in ('dark', 'white'):
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("(v) => { localStorage.setItem('dk.signal.base', v); }", base_theme)
            await pg.evaluate(SKIP_POPUPS_JS)
            await pg.goto(BASE + '/?v=3592', wait_until='networkidle')
            await pg.evaluate(SKIP_POPUPS_JS)
            await pg.evaluate(DISMISS_JS)
            await pg.wait_for_timeout(1400)
            info = await pg.evaluate(PROBE_JS)
            print(base_theme, info)
            await bottom_shot(pg, 'v3592-local-bottom-%s.png' % base_theme)
            await pg.screenshot(path=str(OUT / ('v3592-local-full-%s.png' % base_theme)), full_page=True)
            if info['empty']:
                bad.append('%s 빈 카드: %s' % (base_theme, info['empty']))
            if errs:
                bad.append('%s JS 오류: %s' % (base_theme, errs[:2]))
            # ⚙️ 홈 편집 시트 — fixed 4종이 '위치 고정'으로 남아 있는지
            await pg.evaluate("() => window.scrollTo(0, 0)")
            await pg.click('#homeCustomBtn')
            await pg.wait_for_timeout(600)
            sheet = await pg.evaluate("""() => {
              const rows = [...document.querySelectorAll('#hcList li.hc-row')].map(li => ({
                id: li.getAttribute('data-hc-id'),
                fixed: li.classList.contains('is-fixed'),
                sw: !!li.querySelector('.hc-sw')
              }));
              return { rows, sum: (document.getElementById('hcSum')||{}).innerText || '' };
            }""")
            print(base_theme, 'sheet', sheet)
            await pg.screenshot(path=str(OUT / ('v3592-local-sheet-%s.png' % base_theme)))
            await ctx.close()
        await b.close()
        print('\n== v3.59.2 local ==')
        if bad:
            print('FAIL\n' + '\n'.join(bad))
            raise SystemExit(1)
        print('PASS — 빈 카드 0 · JS 오류 0')


asyncio.run(main())
