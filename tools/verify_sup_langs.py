"""서포트 팝업·캘린더 상세가 10개국어에서 넘치지 않는지 점검 (390px).

    cd work/dk-radar
    python3 tools/mock_server.py 8771 &
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_sup_langs.py
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:8771/index.html")
OUT = pathlib.Path("/workspace/downloads/dk-signal")
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

INIT = """
  const d = new Date();
  const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        rows = []
        for code in LANGS:
            await page.goto(BASE, wait_until="networkidle")
            await page.evaluate("(c) => window.I18N.setLang(c)", code)
            await page.wait_for_timeout(500)
            await page.evaluate("() => { document.querySelectorAll('.lang-pop').forEach(e => e.hidden = true); }")
            for sid in ("showmaker-9th", "smash-2nd"):
                await page.evaluate("(id) => document.querySelector('[data-sup-open=\"' + id + '\"]').click()", sid)
                await page.wait_for_timeout(450)
                m = await page.evaluate("""() => {
                  const s = document.querySelector('#supPop .lg-sheet');
                  const sheet = s.getBoundingClientRect();
                  let over = 0, worst = '';
                  document.querySelectorAll('#supPop *').forEach(el => {
                    const r = el.getBoundingClientRect();
                    if (r.width && r.right > sheet.right + 1) { const o = r.right - sheet.right; if (o > over) { over = o; worst = el.className || el.tagName; } }
                  });
                  return {scroll: Math.round(s.scrollHeight), client: Math.round(s.clientHeight), over: Math.round(over), worst: worst};
                }""")
                rows.append((code, sid, m))
                if code in ("en", "th"):
                    await page.screenshot(path=str(OUT / f"_lang-{code}-{sid}.png"))
                await page.evaluate("() => document.querySelector('#supPopDone').click()")
                await page.wait_for_timeout(250)
        for r in rows:
            print(r)
        print("errors", errors[:5])
        await browser.close()


asyncio.run(main())
