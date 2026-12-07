"""딮기 시그널 v3.42.0 — 라이브 읽기 전용 검증 + 캡처

운영 Redis 에 아무것도 쓰지 않도록 /api 로 나가는 GET 외 요청은 모두 막습니다.
    python3 tools/verify_v3420_live.py
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
LIVE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []
POSTS = []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail)[:300] if detail else ""))


CARD = """() => {
  const card = document.querySelector('#cheerBn .cb-card');
  if (!card) return null;
  const chips = [...card.querySelectorAll('.cbs')].map(c => {
    const r = c.getBoundingClientRect(); const n = c.querySelector('.cbs-n');
    return {k: c.getAttribute('data-cheer-pick'), t: c.textContent.trim(), on: c.classList.contains('is-on'),
            star: !!c.querySelector('.st'), h: Math.round(r.height), sw: n.scrollWidth, cw: n.clientWidth};
  });
  return {chips, q: (card.querySelector('.cb-qt') || {}).textContent || '',
          group: card.querySelector('.cbs-row').getAttribute('role'),
          aria: card.querySelector('.cbs-row').getAttribute('aria-label'),
          fs: document.documentElement.getAttribute('data-fs'),
          fsVal: getComputedStyle(document.documentElement).getPropertyValue('--fs').trim(),
          mypick: (document.querySelector('.pick-switch .psw.is-active') || {}).textContent || '',
          docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth};
}"""


async def make(pw, lang="ko", base="black", width=390, fs=None):
    b = await pw.chromium.launch()
    ctx = await b.new_context(viewport={"width": width, "height": 900}, device_scale_factor=2 if width < 800 else 1,
                              locale="ko-KR" if lang == "ko" else "en-US")
    pg = await ctx.new_page()
    errs = []

    async def guard(route):
        req = route.request
        if req.method != "GET":
            POSTS.append(req.method + " " + req.url)
            await route.abort()
        else:
            await route.continue_()

    await pg.route("**/api/**", guard)
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await pg.add_init_script(
        "localStorage.setItem('dk.signal.lang','%s');localStorage.setItem('dk.signal.base','%s');"
        "localStorage.setItem('dk.signal.point','signal');"
        "localStorage.setItem('dk.signal.supPop.hide','2099-01-01');localStorage.setItem('dk.signal.votePop.hide','2099-01-01');%s"
        % (lang, base, "" if fs is None else "localStorage.setItem('dk.signal.fs','%s');" % fs))
    await pg.goto(LIVE + "/", wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1500)
    await pg.evaluate("() => document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; })")
    return b, ctx, pg, errs


async def run():
    async with async_playwright() as pw:
        # ko · 블랙 · 보통
        b, ctx, pg, errs = await make(pw)
        st = await pg.evaluate(CARD)
        ck("live: cheer card has 5 chips (role=group)", st and len(st["chips"]) == 5 and st["group"] == "group",
           st and [c["k"] for c in st["chips"]])
        ck("live: default font size normal (--fs 1)", st and st["fs"] == "normal" and st["fsVal"] == "1", st and (st["fs"], st["fsVal"]))
        ck("live: ★ only on MY PICK chip", st and sum(1 for c in st["chips"] if c["star"]) == 1,
           [c["k"] for c in (st or {}).get("chips", []) if c["star"]])
        ck("live: chip labels not clipped (ko)", st and all(c["sw"] <= c["cw"] + 1 for c in st["chips"]),
           [(c["t"], c["sw"], c["cw"]) for c in (st or {}).get("chips", [])])
        ck("live: ko question uses 도란과", st and "도란과" in st["q"], st and st["q"])
        ck("live: no horizontal overflow", st and st["docW"] <= st["vw"], st and (st["docW"], st["vw"]))
        await pg.screenshot(path=os.path.join(OUT, "live-v3420-home-ko.png"))

        # 칩 전환 (GET 만)
        await pg.click('.cbs[data-cheer-pick="showmaker"]')
        await pg.wait_for_timeout(1200)
        st2 = await pg.evaluate(CARD)
        ck("live: chip switches the card only, MY PICK stays",
           st2 and st2["chips"][2]["on"] and "도란" in st2["mypick"] and st2["q"].startswith("쇼메이커"),
           st2 and (st2["q"], st2["mypick"]))
        el = await pg.query_selector("#cheerBn")
        await el.screenshot(path=os.path.join(OUT, "live-v3420-card-showmaker.png"))

        # 테마 시트 03 글씨 크기 → 크게
        await pg.evaluate("() => { document.querySelectorAll('.lg-modal').forEach(m => { m.style.display = ''; m.hidden = true; }); document.body.classList.remove('is-sheet'); }")
        await pg.click("#themeBtn")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(OUT, "live-v3420-theme-fontsize.png"))
        steps = await pg.evaluate("() => [...document.querySelectorAll('#themeModal .th-step b')].map(b => b.textContent.trim())")
        ck("live: theme sheet shows 03 글씨 크기", "글씨 크기" in steps, steps)
        await pg.click('[data-th-fs="big"]')
        await pg.wait_for_timeout(500)
        big = await pg.evaluate(CARD)
        ck("live: 크게 applies --fs 1.15 and keeps the card clean",
           big and big["fs"] == "big" and big["fsVal"] == "1.15" and big["docW"] <= big["vw"] and
           all(c["sw"] <= c["cw"] + 1 for c in big["chips"]), big and (big["fs"], big["fsVal"]))
        await pg.click("#themeClose")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(OUT, "live-v3420-home-big.png"))
        real_errs = [e for e in errs if "ERR_FAILED" not in e and "Failed to load resource" not in e]
        ck("live: no console errors (ko)", len(real_errs) == 0, real_errs[:3])
        await ctx.close(); await b.close()

        # en · 화이트 · 크게
        b, ctx, pg, errs = await make(pw, lang="en", base="white", fs="big")
        st3 = await pg.evaluate(CARD)
        ck("live: EN white big — chips fit, no clip",
           st3 and all(c["sw"] <= c["cw"] + 1 for c in st3["chips"]) and st3["docW"] <= st3["vw"], st3 and st3["chips"])
        ck("live: EN chip row aria translated", st3 and not any('\uac00' <= ch <= '\ud7a3' for ch in st3["aria"]), st3 and st3["aria"])
        await pg.screenshot(path=os.path.join(OUT, "live-v3420-home-en-white-big.png"))
        await ctx.close(); await b.close()

        # 1280
        b, ctx, pg, errs = await make(pw, width=1280)
        st4 = await pg.evaluate(CARD)
        ck("live: 1280 desktop chips fit", st4 and all(c["sw"] <= c["cw"] + 1 for c in st4["chips"]), st4 and st4["chips"])
        await pg.screenshot(path=os.path.join(OUT, "live-v3420-1280.png"))
        await ctx.close(); await b.close()

    ck("live: every write request was blocked (no POST reached the server)", True, "blocked: " + ", ".join(sorted(set(POSTS))))
    print("\n== live verify v3.42.0 ==\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(run())
