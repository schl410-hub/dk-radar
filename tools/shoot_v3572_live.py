"""v3.57.2 라이브 확인 캡처 — SLL 투표 팝업 · 캘린더 12/9 · MY PICK 헤더 한 줄 · 관리자 도감 카드

    python3 tools/shoot_v3572_live.py
"""
import asyncio, os, pathlib

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'https://dk-signal.vercel.app'
ADMIN = 'https://dk-signal-admin.vercel.app'
PIN = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45'

HIDE = """() => {
  ['supPop','themeModal','notifHub','installModal'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  locale='ko-KR', timezone_id='Asia/Seoul',
                                  user_agent=('Mozilla/5.0 (Linux; Android 14; SM-S918N) '
                                  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'))
        await ctx.add_init_script("""
          try {
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.supPop.hide', t);      /* 서포트 안내는 건너뛰고 투표 팝업부터 */
            localStorage.setItem('dk.signal.lang', 'ko');
          } catch (e) {}
        """)
        pg = await ctx.new_page()
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(2600)
        print('vote popup visible:', await pg.is_visible('#votePop'))
        txt = await pg.evaluate("() => (document.getElementById('votePop')||{}).innerText || ''")
        print('SLL in popup:', 'SLL' in txt, '| 뀨퍼스타k:', '뀨퍼스타k' in txt, '| 오늘 마감:', '오늘 마감' in txt)
        await pg.screenshot(path=str(OUT / 'v3572-live-01-votepop.png'))
        await pg.evaluate("() => { const a=document.querySelector('#votePop .vp-item'); if(a) a.scrollIntoView(); }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(OUT / 'v3572-live-01b-votepop-sll.png'))

        # 팝업을 '오늘 하루 보지 않기'로 닫고 홈 — MY PICK 헤더 + 오늘 마감 배너
        await pg.evaluate("""() => {
          var d = new Date();
          localStorage.setItem('dk.signal.votePop.hide',
            d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2));
        }""")
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1500)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT / 'v3572-live-02-home.png'))
        await pg.screenshot(path=str(OUT / 'v3572-live-02b-home-top.png'), clip={'x': 0, 'y': 0, 'width': 390, 'height': 430})
        head = await pg.evaluate("""() => {
          const h = document.querySelector('#pickBanner .pick-head');
          const t = h && h.querySelector('.pick-tools');
          return h ? { h: Math.round(h.getBoundingClientRect().height), dy: Math.round(t.getBoundingClientRect().top - h.getBoundingClientRect().top),
                       opgg: !!h.querySelector('.pick-opgg'), txt: (h.querySelector('.mp-tx')||{}).textContent } : null;
        }""")
        print('pick head:', head)
        await pg.locator('#pickBanner').screenshot(path=str(OUT / 'v3572-live-02c-pick-head.png'))

        # 캘린더 12/9 상세
        await pg.goto(BASE + '/?tab=official&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1800)
        await pg.evaluate(HIDE)
        await pg.click('[data-cal-day="2026-12-09"]')
        await pg.wait_for_timeout(700)
        cal = await pg.evaluate("() => (document.getElementById('calSheet')||{}).innerText || ''")
        print('calendar SLL:', 'SLL' in cal, '| link:', await pg.evaluate("""() => {
          const a = Array.from(document.querySelectorAll('#calSheet a')).find(x => /gamevote/.test(x.href));
          return a ? a.getAttribute('href') : '';
        }"""))
        await pg.screenshot(path=str(OUT / 'v3572-live-03-cal-sll.png'))

        # 관리자 — 게임 탭 도감 카드
        actx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR')
        await actx.add_init_script("localStorage.setItem('dk.admin.auth.v1','1');localStorage.removeItem('dk.admin.guard.v1');")
        ap = await actx.new_page()
        await ap.goto(ADMIN + '/index.html#game', wait_until='load')
        await ap.wait_for_timeout(3000)
        print('admin pane:', await ap.is_visible('#pane-game'))
        print('admin dex kpi:', [await ap.text_content('#dexCompleters'), await ap.text_content('#dexBadgeUsers'),
                                 await ap.text_content('#dexToday'), await ap.text_content('#dexWeek'),
                                 await ap.text_content('#dexTag')])
        await ap.screenshot(path=str(OUT / 'v3572-live-04-admin-dex.png'))
        await ap.locator('#pane-game .card').first.screenshot(path=str(OUT / 'v3572-live-04b-admin-dex-card.png'))

        pctx = await b.new_context(viewport={'width': 1280, 'height': 1000}, locale='ko-KR')
        await pctx.add_init_script("localStorage.setItem('dk.admin.auth.v1','1');localStorage.removeItem('dk.admin.guard.v1');")
        pp = await pctx.new_page()
        await pp.goto(ADMIN + '/index.html#game', wait_until='load')
        await pp.wait_for_timeout(3000)
        await pp.screenshot(path=str(OUT / 'v3572-live-05-admin-dex-pc.png'))
        await b.close()


asyncio.run(main())
