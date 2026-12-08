"""v3.57.4 라이브 확인 캡처 — ① 기록실 5인 버튼 2줄 ② 기록실 → 게임 탭(겹침 0) ③ LIVE NOW 슬림 배너

    python3 tools/shoot_v3574_live.py
"""
import asyncio, json, os, pathlib, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'https://dk-signal.vercel.app'

HIDE = """() => {
  ['supPop','votePop','themeModal','notifHub','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

STATE = """() => {
  const vis = el => !!(el && el.getClientRects().length) && getComputedStyle(el).display !== 'none' && !el.closest('[hidden]');
  const panels = [...document.querySelectorAll('.panel')].filter(vis).map(p => p.id);
  const rec = document.getElementById('recordsPane');
  const ps = document.getElementById('pillsRecords');
  const items = ps ? [...ps.querySelectorAll('.pill')] : [];
  const pr = ps ? ps.getBoundingClientRect() : null;
  return {
    panels, recShown: vis(rec), recParent: rec ? (rec.parentElement || {}).id : '',
    recText: rec && vis(rec) ? (rec.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 50) : '',
    pills: {n: items.length,
            rows: [...new Set(items.map(e => Math.round(e.getBoundingClientRect().top)))].length,
            outside: pr ? items.filter(e => { const r = e.getBoundingClientRect(); return r.right > pr.right + 1 || r.left < pr.left - 1; }).length : -1,
            last: items.length ? items[items.length - 1].innerText.replace(/\\s+/g, ' ').trim() : ''}
  };
}"""


async def main():
    ver = json.loads(urllib.request.urlopen(BASE + '/api/config', timeout=20).read())['version']
    print('live version:', ver)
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
            localStorage.setItem('dk.signal.supPop.hide', t);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.setItem('dk.signal.lang', 'ko');
          } catch (e) {}
        """)
        pg = await ctx.new_page()

        # ① 기록실 — 5인 버튼 2줄
        await pg.goto(BASE + '/?tab=records&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(2200)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(400)
        st = await pg.evaluate(STATE)
        print('records:', json.dumps(st, ensure_ascii=False))
        await pg.screenshot(path=str(OUT / 'v3574-live-01-records-pills-2rows.png'))

        # ② 기록실 → 게임 탭
        await pg.click('.tab[data-tab="game"]')
        await pg.wait_for_timeout(1300)
        await pg.evaluate(HIDE)
        st2 = await pg.evaluate(STATE)
        print('after game tab:', json.dumps(st2, ensure_ascii=False))
        await pg.screenshot(path=str(OUT / 'v3574-live-02-records-to-game.png'))

        # ②-b 기록실 → 홈 / 캘린더 / 팬 응원 / 영상
        for tab, fn in (('feed', 'v3574-live-03-records-to-home.png'),
                        ('official', 'v3574-live-04-records-to-calendar.png'),
                        ('video', 'v3574-live-06-records-to-video.png')):
            await pg.click('.tab[data-tab="solo"]')
            await pg.wait_for_timeout(700)
            await pg.click('#matchSwitch [data-match-view="records"]')
            await pg.wait_for_timeout(800)
            await pg.click('.tab[data-tab="%s"]' % tab)
            await pg.wait_for_timeout(1200)
            await pg.evaluate(HIDE)
            stx = await pg.evaluate(STATE)
            print('after %s:' % tab, json.dumps(stx, ensure_ascii=False))
            await pg.screenshot(path=str(OUT / fn))

        # ③ 영상 > 생중계 LIVE NOW
        await pg.goto(BASE + '/?tab=video&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(2500)
        await pg.evaluate(HIDE)
        hero = await pg.evaluate("""() => {
          const t = document.querySelector('#liveHeroBody .lh-thumb');
          if (!t) return {err: 'none'};
          const r = t.getBoundingClientRect();
          const cap = t.querySelector('.lh-cap');
          return {cls: t.className, h: Math.round(r.height), w: Math.round(r.width),
                  title: cap ? (cap.querySelector('b') || {}).innerText : '',
                  meta: cap ? (cap.querySelector('span') || {}).innerText : ''};
        }""")
        print('live hero:', json.dumps(hero, ensure_ascii=False))
        await pg.screenshot(path=str(OUT / 'v3574-live-05-live-now-slender.png'))
        await b.close()


asyncio.run(main())
