"""🧪 v3.59.2 ⚙️ 홈 편집 — fixed 4종(투표·티켓팅·설문·오늘의 질문) 켜고 끄기가
   실제 배너 자리(#ddayBn · #gameBn · #surveyBn · #cheerBn.is-hide-q)에 적용되는지 확인

    sh ../../tools/with_dev.sh 8797 python3 tools/check_v3592_toggle.py 8797
"""
import asyncio, os, sys, pathlib

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8797'
BASE = 'http://127.0.0.1:' + PORT
OUT = pathlib.Path('/workspace/downloads/dk-signal'); OUT.mkdir(parents=True, exist_ok=True)
PASS, FAIL = [], []

def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:200]) if detail else ''))

DISMISS = """() => {
  ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; e.remove(); }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""
SKIP = """() => {
  const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide',ymd); localStorage.setItem('dk.signal.supPop.hide',ymd);
  localStorage.removeItem('dk.signal.homeCards');
}"""

STATE = """() => {
  const g = id => document.getElementById(id);
  const dday = g('ddayBn'), game = g('gameBn'), survey = g('surveyBn'), cheer = g('cheerBn');
  const hiddenOf = el => !el || el.hidden || el.getBoundingClientRect().height === 0 || getComputedStyle(el).display === 'none';
  return {
    ddayOff: hiddenOf(dday), gameOff: hiddenOf(game), surveyOff: hiddenOf(survey),
    qOff: !cheer || cheer.classList.contains('is-hide-q'),
    cheerOn: !!cheer && !hiddenOf(cheer),
    shrink: [...document.querySelectorAll('#homeGrid [data-card]')].filter(el => !(el.innerText||'').trim()).length
  };
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/', wait_until='networkidle')
        await pg.evaluate(SKIP)
        await pg.goto(BASE + '/?v=3592', wait_until='networkidle')
        await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
        await pg.wait_for_timeout(1400)
        on = await pg.evaluate(STATE)
        print('before', on)
        ck('기본: 배너 4종 모두 보임', not (on['ddayOff'] or on['gameOff'] or on['surveyOff'] or on['qOff']), on)
        ck('기본: 빈 카드 0', on['shrink'] == 0, on['shrink'])

        # ⚙️ 홈 편집 → fixed 4종 끄고 저장
        await pg.click('#homeCustomBtn'); await pg.wait_for_timeout(500)
        for hid in ('dday', 'game', 'survey', 'q'):
            await pg.click('#hcList [data-hc-id="%s"] .hc-sw' % hid)
            await pg.wait_for_timeout(120)
        await pg.click('#hcSave'); await pg.wait_for_timeout(1200)
        off = await pg.evaluate(STATE)
        print('after off', off)
        ck('끄기: 오늘 마감 투표 배너 숨김', off['ddayOff'], off)
        ck('끄기: 티켓팅 배너 숨김', off['gameOff'], off)
        ck('끄기: 설문 배너 숨김', off['surveyOff'], off)
        ck('끄기: 오늘의 질문 접힘(응원 글은 유지)', off['qOff'] and off['cheerOn'], off)
        ck('끄기: 빈 카드 0', off['shrink'] == 0, off['shrink'])
        await pg.screenshot(path=str(OUT / 'v3592-local-off-top.png'))

        # 다시 켜고 저장
        await pg.click('#homeCustomBtn'); await pg.wait_for_timeout(500)
        for hid in ('dday', 'game', 'survey', 'q'):
            await pg.click('#hcList [data-hc-id="%s"] .hc-sw' % hid)
            await pg.wait_for_timeout(120)
        await pg.click('#hcSave'); await pg.wait_for_timeout(1200)
        back = await pg.evaluate(STATE)
        print('after on', back)
        ck('다시 켜기: 배너 4종 복귀', not (back['ddayOff'] or back['gameOff'] or back['surveyOff'] or back['qOff']), back)
        ck('다시 켜기: 빈 카드 0', back['shrink'] == 0, back['shrink'])
        ck('JS 오류 0', not errs, errs[:2])
        await ctx.close(); await b.close()
        print('\n== toggle ==\n%d passed, %d failed' % (len(PASS), len(FAIL)))
        if FAIL:
            raise SystemExit(1)

asyncio.run(main())
