import asyncio, json, sys
from playwright.async_api import async_playwright

URL = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"

CLOCK = """
(() => {
  const FIXED = Date.parse('2026-12-04T22:14:00+09:00');
  const Real = Date;
  class FakeDate extends Real {
    constructor(...a) { if (!a.length) super(FIXED); else super(...a); }
    static now() { return FIXED; }
  }
  window.Date = FakeDate;
})();
"""

HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{if(e)e.style.display='none';}); }"""


async def open_votes(pg):
    await pg.goto(URL, wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(2500)
    await pg.evaluate(HIDE)
    await pg.click('.tab[data-tab="official"]')
    await pg.wait_for_timeout(900)
    await pg.evaluate(HIDE)
    await pg.click('[data-official-view="votes"]')
    await pg.wait_for_timeout(1400)
    await pg.evaluate("() => { window.scrollTo(0,0); const a=document.querySelector('.app'); if(a) a.scrollTop=0; }")


async def shot(pg, name):
    await pg.screenshot(path=f"{OUT}/{name}")


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # ---------- 1) 실제 지금 시각(2026-12-05 00:5x)의 라이브 투표 탭
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        await open_votes(pg)
        await shot(pg, "live-v3310-vote-tab.png")
        st = await pg.evaluate("""() => { const h=document.getElementById('votesHost');
          return {dday:h.querySelectorAll('.vote-item.is-dday').length,
                  banner:!!h.querySelector('.vote-dday-banner'),
                  badges:[...h.querySelectorAll('.vote-item .vote-badge')].map(b=>b.textContent)}; }""")
        print("real-clock:", json.dumps(st, ensure_ascii=False))
        await ctx.close()

        # ---------- 2) 시계를 2026-12-04 22:14 KST 로 고정 (하이원 2건이 '오늘 마감')
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(CLOCK)
        await ctx.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.base','black');}catch(e){}")
        pg = await ctx.new_page()
        await open_votes(pg)
        st = await pg.evaluate("""() => { const h=document.getElementById('votesHost');
          const ban=h.querySelector('.vote-dday-banner');
          const li=h.querySelector('.vote-item.is-dday');
          return {dday:h.querySelectorAll('.vote-item.is-dday').length,
                  banner: ban? ban.querySelector('.vdb-txt').textContent : null,
                  badge: li? li.querySelector('.vote-badge').textContent : null,
                  left: li? li.querySelector('.vote-dday-left').textContent : null,
                  label: li? li.querySelector('.vck-txt').textContent : null}; }""")
        print("pinned-clock active:", json.dumps(st, ensure_ascii=False))
        await shot(pg, "live-v3310-vote-dday-active.png")

        # ---------- 3) 첫 카드를 '참여 완료'로 누른 상태
        await pg.click(".vote-item.is-dday .vote-dday-ck")
        await pg.wait_for_timeout(700)
        st2 = await pg.evaluate("""() => { const h=document.getElementById('votesHost');
          const ban=h.querySelector('.vote-dday-banner');
          const li=h.querySelector('.vote-item.is-ddone');
          return {dday:h.querySelectorAll('.vote-item.is-dday').length, done:h.querySelectorAll('.vote-item.is-ddone').length,
                  banner: ban? ban.querySelector('.vdb-txt').textContent : null,
                  badge: li? li.querySelector('.vote-badge').textContent : null,
                  label: li? li.querySelector('.vck-txt').textContent : null,
                  checked: li? li.querySelector('.vote-dday-ck').getAttribute('aria-checked') : null,
                  store: localStorage.getItem('dk.signal.voteDone')}; }""")
        print("pinned-clock done:", json.dumps(st2, ensure_ascii=False))
        await shot(pg, "live-v3310-vote-dday-done.png")
        await ctx.close()
        await b.close()


asyncio.run(main())
