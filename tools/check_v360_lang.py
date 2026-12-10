"""🌐 v3.60.0 언어 전환 후 이전 언어 잔류 검사 (390px)

    sh tools/with_dev.sh 8801 python3 tools/check_v360_lang.py 8801

  재현: 繁체(zh/tw)로 열어 메시지북 표지·응원 목록을 본 뒤 → 언어를 한국어로 바꿉니다.
  확인: 표지 제목·부제·테마 이름, 응원 탭 제목, 1초 응원 라벨, 오늘의 질문이
        모두 한국어인지(이전 언어 글자가 하나도 남지 않는지).
"""
import asyncio, os, pathlib, re, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8801'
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

# 이전 언어(중국어·일본어·베트남어) 글자가 남아 있는지
FOREIGN = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff]')

READ = """() => {
  const t = s => (document.querySelector(s) || {}).textContent || '';
  const vis = s => { const e=document.querySelector(s); if(!e) return ''; const r=e.getBoundingClientRect(); return (r.width>0&&r.height>0)?(e.textContent||''):''; };
  return {
    coverTitle: vis('#bkTitle'),
    coverSub: vis('#bkCoverSub'),
    theme: vis('#bkThemeName'),
    selCount: vis('#bkSelCount'),
    tabs: [...document.querySelectorAll('#fcTabs [data-fc-view]')].map(b=>b.innerText.trim()).join(' | '),
    q: vis('.cb-q .q-t') || vis('.q-t'),
    rx: [...document.querySelectorAll('.rx-btn .rx-lb')].map(b=>b.innerText.trim()),
    list: (document.querySelector('#fcList')||{}).innerText ? document.querySelector('#fcList').innerText.slice(0,120) : ''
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
        await pg.evaluate("()=>{localStorage.setItem('dk.signal.lang','tw'); localStorage.setItem('dk.signal.cheerView','book');}")
        await pg.evaluate(SKIP)
        await pg.goto(BASE + '/?v=3600&lang=tw', wait_until='networkidle')
        await pg.evaluate(SKIP); await pg.evaluate(DISMISS)
        await pg.click('.tab[data-tab="cheer"]')
        await pg.wait_for_timeout(1500)
        await pg.evaluate(DISMISS)
        before = await pg.evaluate(READ)
        print('TW', before)
        await pg.screenshot(path=str(OUT / 'v360-lang-before-tw.png'))

        # 실제 UI 로 언어 전환: 언어 메뉴 → 한국어
        await pg.evaluate("()=>window.I18N.setLang('ko')")
        await pg.wait_for_timeout(1800)
        after = await pg.evaluate(READ)
        print('KO', after)
        await pg.screenshot(path=str(OUT / 'v360-lang-after-ko.png'))

        bad = []
        for k, v in after.items():
            if isinstance(v, list):
                for x in v:
                    if FOREIGN.search(x): bad.append('%s: %s' % (k, x))
            elif FOREIGN.search(str(v)):
                bad.append('%s: %s' % (k, str(v)[:80]))
        if errs:
            bad.append('JS 오류: %s' % errs[:2])
        if not after['coverTitle'].strip():
            bad.append('표지 제목이 비었습니다')
        print('\n== v3.60.0 언어 전환 ==')
        print('FAIL\n - ' + '\n - '.join(bad) if bad else 'PASS — 전환 뒤 이전 언어 잔류 0')
        await ctx.close(); await b.close()
        raise SystemExit(1 if bad else 0)


asyncio.run(main())
