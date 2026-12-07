"""v3.46.0 라이브 검증 — https://dk-signal.vercel.app 실제 배포 화면 캡처(390 · 1280 · 한국어/영어)

    python3 tools/verify_v346_live.py
"""
import asyncio, os, json, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
BASE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(n, ok, d=""):
    (PASS if ok else FAIL).append(n)
    print(("PASS " if ok else "FAIL ") + n + (" :: " + str(d)[:260] if d else ""))


async def close_popups(pg):
    for _ in range(4):
        try:
            if await pg.is_visible("#supPopClose"):
                await pg.click("#supPopClose", timeout=1200)
                await pg.wait_for_timeout(500)
                continue
            if await pg.is_visible("#votePopClose"):
                await pg.click("#votePopClose", timeout=1200)
                await pg.wait_for_timeout(500)
                continue
        except Exception:
            pass
        await pg.evaluate("""() => { ['supPop','votePop'].forEach(id => {
          const el = document.getElementById(id); if (el) el.hidden = true; });
          document.body.style.overflow = ''; }""")
        await pg.wait_for_timeout(400)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h, tag, lang in [(390, 844, "m", "ko"), (390, 844, "m", "en"), (1280, 900, "pc", "ko")]:
            pg = await b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
            await pg.goto("%s/?tab=cheer&lang=%s" % (BASE, lang), wait_until="networkidle")
            await close_popups(pg)
            await pg.wait_for_timeout(1400)
            ver = await pg.evaluate("""async () => {
              try { const r = await fetch('./api/config', {cache:'no-store'}); const d = await r.json(); return d.version; }
              catch (e) { return ''; }
            }""")
            ck("앱 버전 3.46.0 (%s/%s)" % (tag, lang), ver == "3.46.0", ver)
            swc = await pg.evaluate("""async () => { try { const t = await (await fetch('./sw.js',{cache:'no-store'})).text();
              const m = t.match(/CACHE = '([^']+)'/); return m ? m[1] : ''; } catch(e){ return ''; } }""")
            ck("sw 캐시 v71 (%s/%s)" % (tag, lang), swc == "dk-signal-v71", swc)
            tabs = await pg.eval_on_selector_all(".tab span", "els => els.map(e => e.textContent)")
            ck("상단 탭 6개 (%s/%s)" % (tag, lang), len(tabs) == 6, tabs)
            for view in ("cheer", "playlist", "book"):
                await pg.click('[data-fc-view="%s"]' % view)
                await pg.wait_for_timeout(2600)
                vis = await pg.is_visible("#fcPane" + view.capitalize())
                ck("%s 칸 열림 (%s/%s)" % (view, tag, lang), vis)
                await pg.screenshot(path="%s/v3460-%s-%s-%s.png" % (OUT, tag, lang, view), full_page=(tag == "m" and lang == "ko"))
                if tag == "m" and lang == "ko":
                    await pg.screenshot(path="%s/v3460-%s-%s-%s-view.png" % (OUT, tag, lang, view))
            ck("콘솔 에러 0 (%s/%s)" % (tag, lang), not errs, errs[:4])
            # 칸 이동 시 가로 스크롤 없음
            over = await pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            ck("가로 스크롤 없음 (%s/%s)" % (tag, lang), over <= 1, over)
            await pg.close()
        await b.close()
    print("\n==== PASS %d · FAIL %d ====" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


asyncio.run(main())
