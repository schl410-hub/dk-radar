"""딮기 시그널 v3.61.0 — 10개국어 검수 (메시지북 동선 · 시즌 책장 · 홈 한 줄 안내)

  tools/with_dev.sh 8799 python3 tools/check_v361_i18n.py 8799

- 10개 언어 × 390×844 에서 새 UI의 ① 번역 키 노출 ② 한글 잔여 ③ 가로 넘침 ④ 잘림을 확인합니다.
- 스크린샷: /workspace/scratch/mockup-v361/lang-<code>.png
"""
import asyncio, json, os, pathlib, re, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8799"
BASE = f"http://127.0.0.1:{PORT}/"
OUT = pathlib.Path("/workspace/scratch/mockup-v361")
OUT.mkdir(parents=True, exist_ok=True)

LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[가-힣]")
RAWKEY = re.compile(r"\b(?:mk|fp|gd|rc|hc)\.[a-zA-Z][a-zA-Z0-9]*\b")

INIT = """(lang) => { try {
  localStorage.setItem('dk.signal.lang', lang);
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.removeItem('dk.signal.homeCards');
  localStorage.setItem('dk.signal.cheerView', 'cheer');
} catch (e) {} }"""

DISMISS = """() => { let h = false;
  const s = document.querySelector('#supPopDone'); if (s && s.offsetParent) { s.click(); h = true; }
  const v = document.querySelector('#votePopClose'); if (v && v.offsetParent) { v.click(); h = true; }
  const u = document.querySelector('#upPopOk') || document.querySelector('#upPopClose'); if (u && u.offsetParent) { u.click(); h = true; }
  return h; }"""

PROBE = """() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), sw: el.scrollWidth, cw: el.clientWidth,
             txt: (el.innerText || '').trim() };
  };
  const clipped = [];
  document.querySelectorAll('#mkJoin .mk-t, #mkQuick .mk-q, #fpOpts .fp-opt .fo-t, #guideBn .gd-chip b, .rc-pg-k, .rc-nb-note').forEach(el => {
    if (el.scrollWidth > el.clientWidth + 2) clipped.push((el.innerText || '').slice(0, 24));
  });
  return {
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    join: box('#mkJoin'), quick: box('#mkQuick'), poll: box('#fcPoll'), guide: box('#guideBn'),
    pages: box('.rc-pages'), clipped,
    texts: {
      join: (document.querySelector('#mkJoin') || {}).innerText || '',
      quick: (document.querySelector('#mkQuick') || {}).innerText || '',
      poll: (document.querySelector('#fcPoll') || {}).innerText || '',
      shelf: (document.querySelector('.rc-year') || {}).innerText || '',
      guide: (document.querySelector('#guideBn') || {}).innerText || ''
    }
  };
}"""


async def main():
    fails = []
    rows = []

    def check(lang, name, ok, extra=""):
        if not ok:
            fails.append(f"{lang}:{name}" + (f" ({extra})" if extra else ""))
        return ok

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        for lang in LANGS:
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", is_mobile=True, has_touch=True)
            await ctx.add_init_script("(" + INIT + ")(" + json.dumps(lang) + ")")
            page = await ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(900)
            for _ in range(5):
                if not await page.evaluate(DISMISS):
                    break
                await page.wait_for_timeout(250)
            home = await page.evaluate(PROBE)
            await page.click('[data-tab="cheer"]')
            await page.wait_for_timeout(1300)
            cheer = await page.evaluate(PROBE)
            await page.screenshot(path=str(OUT / f"lang-{lang}-cheer.png"))
            await page.click('[data-tab="solo"]')
            await page.wait_for_timeout(600)
            await page.click('[data-match-view="records"]')
            await page.wait_for_timeout(700)
            await page.click('[data-rc-tab="shelf"]')
            await page.wait_for_timeout(800)
            shelf = await page.evaluate(PROBE)
            await page.screenshot(path=str(OUT / f"lang-{lang}-shelf.png"), full_page=False)
            await ctx.close()

            data = {"home": home, "cheer": cheer, "shelf": shelf}
            blob = json.dumps(data, ensure_ascii=False)
            check(lang, "번역 키 노출", not RAWKEY.search(blob), RAWKEY.findall(blob)[:3])
            if lang != "ko":
                check(lang, "한글 잔여 없음", not HANGUL.search(blob), HANGUL.findall(blob)[:5])
            check(lang, "문서 가로 넘침 0", all(abs(d["docOverflow"]) <= 2 for d in (home, cheer, shelf)),
                  [d["docOverflow"] for d in (home, cheer, shelf)])
            check(lang, "새 UI 잘림 0", not (cheer["clipped"] + shelf["clipped"]), (cheer["clipped"] + shelf["clipped"])[:4])
            check(lang, "참여 배너·앙케이트·책장 렌더", cheer["join"] and cheer["poll"] and shelf["pages"], None)
            check(lang, "콘솔 오류 0", not errs, errs[:2])
            rows.append({"lang": lang, "joinSub": (cheer["join"] or {}).get("txt", "")[:80],
                         "poll": (cheer["poll"] or {}).get("txt", "")[:80].replace("\n", " / "),
                         "next": (shelf["texts"] or {}).get("shelf", "")[:60].replace("\n", " ")})
        await browser.close()

    for r in rows:
        print(f"[{r['lang']}] {r['joinSub']} | {r['poll']} | {r['next']}")
    print("\n%d checks failed" % len(fails))
    if fails:
        print(" | ".join(fails))
        sys.exit(1)


asyncio.run(main())
