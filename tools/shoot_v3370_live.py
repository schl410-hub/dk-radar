"""v3.37.0 라이브 캡처 — https://dk-signal.vercel.app (읽기 전용)

    python3 tools/shoot_v3370_live.py

- 390px에서 완전 블랙 적용 홈 · 테마 시트 2장을 downloads/dk-signal/ 에 저장합니다.
- localStorage(테마·팝업 숨김)만 쓰고, 서버에는 GET 만 보냅니다(프로덕션 Redis 쓰기 없음).
"""
import asyncio, json, os, time
from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)

HIDE = """
  (function () {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var t = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    try {
      localStorage.setItem('dk.signal.supPop.hide', t);
      localStorage.setItem('dk.signal.votePop.hide', t);
      sessionStorage.setItem('dk.signal.onboard', '1');
      localStorage.setItem('dk.signal.base', 'amoled');
      localStorage.setItem('dk.signal.point', 'signal');
      localStorage.setItem('dk.signal.lang', 'ko');
    } catch (e) {}
  })();
"""


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(HIDE)
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text[:160]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)[:160]))
        await pg.goto(BASE + "/?cb=" + str(int(time.time())), wait_until="networkidle", timeout=60000)
        await pg.wait_for_selector(".appbar", timeout=45000)
        await pg.wait_for_timeout(3500)

        st = await pg.evaluate("""() => ({
          base: document.documentElement.getAttribute('data-base'),
          bg: getComputedStyle(document.body).backgroundColor,
          meta: (document.querySelector('meta[name="theme-color"]') || {}).content,
          ver: document.querySelector('meta[name="app-version"]') ? document.querySelector('meta[name="app-version"]').content : null
        })""")
        print("live state:", st)

        home = os.path.join(OUT, "live-v3370-amoled-390.png")
        await pg.screenshot(path=home)
        print("saved", home, os.path.getsize(home))

        await pg.click("#themeBtn")
        await pg.wait_for_timeout(700)
        sheet = os.path.join(OUT, "live-v3370-theme-sheet-390.png")
        await pg.screenshot(path=sheet)
        print("saved", sheet, os.path.getsize(sheet))

        info = await pg.evaluate("""() => ({
          bases: [...document.querySelectorAll('#themeModal [data-th-base]')].map(b => ({b: b.getAttribute('data-th-base'), on: b.classList.contains('is-on'), t: (b.querySelector('.th-bs-row b')||{}).textContent})),
          cnt: (document.querySelector('#themeModal .th-cnt')||{}).textContent,
          now: (document.querySelector('#thNowLabel')||{}).textContent
        })""")
        print("sheet:", json.dumps(info, ensure_ascii=False))
        await pg.evaluate("() => { const c = document.getElementById('themeClose'); if (c) c.click(); }")
        await pg.wait_for_timeout(400)
        print("console errors:", errs[:5])
        await ctx.close()
        await br.close()


asyncio.run(main())
