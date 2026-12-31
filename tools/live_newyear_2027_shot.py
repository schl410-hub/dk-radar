#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 라이브(v3.67.53) — 2027 새해 인사 팝업(#nyPop) 390px 스크린샷 + 콘솔 오류 확인

    python3 tools/live_newyear_2027_shot.py

→ work/dk-radar/mockups/live-newyear-2027-ko-390.png
"""
import asyncio, json, os
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "mockups", "live-newyear-2027-ko-390.png")
URL = "https://dk-signal.vercel.app/"
ANDROID_UA = ("Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")

# 앞선 진입 팝업은 모두 본 기기로 시드 → 라이브에서 2027 새해 인사 팝업이 바로 뜹니다.
SEED = """(() => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('dk.signal.supPop.hide', today);
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.apkup.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.apklaunch.seen', '1');
    localStorage.setItem('dk.signal.weekly.pop.seen', 'W99');
    localStorage.setItem('dk.signal.weekly.pop.openSeen', 'W99');
    localStorage.setItem('dk.signal.aramnotice.seen', 'aram-26744');
    localStorage.setItem('dk.signal.mvnotice.seen', 'mv-26752');
    localStorage.setItem('dk.signal.popSeenPurged', '2');
  } catch (e) {}
})();"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", user_agent=ANDROID_UA)
        await ctx.add_init_script(SEED)
        pg = await ctx.new_page()
        errs, bad = [], []
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)[:200]))
        pg.on("response", lambda r: bad.append("%d %s" % (r.status, r.url)) if r.status >= 400 else None)
        await pg.goto(URL + "index.html", wait_until="networkidle", timeout=60000)
        await pg.wait_for_function("() => { const m = document.querySelector('#nyPop'); return m && !m.hidden; }", timeout=15000)
        await pg.wait_for_timeout(1200)
        info = await pg.evaluate("""() => {
          const q = s => document.querySelector(s);
          const img = q('#nyPop .ny-hero img');
          const sheet = q('#nySheet');
          return {
            visible: !q('#nyPop').hidden,
            version: (document.querySelector('meta[name="dk-version"]') || {}).content || null,
            sw: navigator.serviceWorker && navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : null,
            title: q('#nyTitle').textContent.trim(),
            badge: q('#nyPop .up-badge').textContent.trim(),
            imgSrc: img.currentSrc, imgNatural: [img.naturalWidth, img.naturalHeight],
            imgComplete: img.complete,
            sheetW: Math.round(sheet.getBoundingClientRect().width),
            scroll: sheet.scrollHeight - sheet.clientHeight,
            tight: sheet.classList.contains('ny-tight'),
            docX: document.documentElement.scrollWidth - innerWidth,
            swCache: null
          };
        }""")
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        await pg.screenshot(path=OUT)
        print(json.dumps({"out": OUT, "info": info, "consoleErrors": errs, "httpErrors": bad}, ensure_ascii=False))
        await b.close()


asyncio.run(main())
