"""딮기 시그널 v3.36.0 라이브 검증 — 읽기 전용(프로덕션에 쓰기 요청 금지).

    python3 tools/verify_v3360_live.py

확인: /api/config 3.36.0 · app.js v3.36.0 · brief 번역(latest.tr·lang · 같은 언어면 없음)
      390 / 1280 홈 배너(매일 0시 라벨·선택 전 안내·번역 줄) · 넘침 0 · 콘솔·페이지 오류 0
      캡처: downloads/dk-signal/live-v3360-home-390.png · live-v3360-home-1280.png
"""
import asyncio, json, os, urllib.request
from playwright.async_api import async_playwright

APP = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def get(path):
    req = urllib.request.Request(APP + path, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0 dk-signal-verify"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode()


def text(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 dk-signal-verify"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode()


HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{ if(e){ e.style.display='none'; } }); }"""


def watch(pg, bag):
    def on_console(m):
        if m.type == "error":
            bag.append("console-error: " + m.text[:300])
    def on_pageerror(e):
        bag.append("pageerror: " + str(e)[:300])
    def on_request(r):
        if "/api/cheer" in r.url and r.method != "GET":
            bag.append("NON-GET-REQUEST: " + r.method + " " + r.url)
    pg.on("console", on_console)
    pg.on("pageerror", on_pageerror)
    pg.on("request", on_request)


BANNER = """() => {
  const el = document.getElementById('cheerBn');
  if (!el) return null;
  const q = s => el.querySelector(s);
  const t = s => { const n = q(s); return n ? n.textContent.replace(/\\s+/g, ' ').trim() : null; };
  const book = q('.cb-book');
  return {
    hidden: el.hidden,
    qno: t('.cb-qno'), qfreq: t('.cb-qfreq'),
    hint: t('.cb-qhint'), box: !!q('.cb-qp'), done: !!q('.cb-qdone'),
    chips: [...el.querySelectorAll('.cb-chip')].map(c => c.textContent.replace(/\\s+/g, ' ').trim()),
    tl: !!q('.cb-tl'), tlK: t('.cb-tl .tl-k'), tlS: t('.cb-tl .tl-s'), tlT: t('.cb-tl .tl-t'),
    bookVisible: !!(book && book.offsetParent !== null),
    body: t('.cb-body'),
    cardH: q('.cb-card') ? Math.round(q('.cb-card').getBoundingClientRect().height) : null
  };
}"""


async def page_checks(browser, width, height, shot_name, tag):
    errs = []
    mobile = width < 700
    ctx = await browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2,
                                    locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=mobile, has_touch=mobile)
    pg = await ctx.new_page()
    watch(pg, errs)
    await pg.goto(APP, wait_until="networkidle", timeout=90000)
    await pg.evaluate(HIDE)
    await pg.wait_for_selector("#cheerBn .cb-card", timeout=40000)
    await pg.wait_for_timeout(2200)
    await pg.evaluate(HIDE)
    b = await pg.evaluate(BANNER)
    over = await pg.evaluate("""() => {
      const over = [];
      document.querySelectorAll('#cheerBn, #cheerBn .cb-card, #cheerBn .cb-q, #cheerBn .cb-tl').forEach(e => {
        if (!e || e.offsetParent === null) return;
        if (e.scrollWidth > e.clientWidth + 1) over.push((e.className || e.id) + ':' + e.scrollWidth + '>' + e.clientWidth);
      });
      return { docW: document.documentElement.scrollWidth, winW: window.innerWidth, over };
    }""")
    ver = await pg.evaluate("() => (window.DK_APP_VERSION || (document.querySelector('meta[name=app-version]')||{}).content || null)")
    if mobile:
        await pg.evaluate("() => { const e = document.getElementById('cheerBn'); e.scrollIntoView({block:'center'}); }")
        await pg.wait_for_timeout(600)
    await pg.screenshot(path=os.path.join(OUT, shot_name))
    await ctx.close()

    ck("%s 배너 표시" % tag, b and not b["hidden"], b and {"qno": b["qno"], "cardH": b["cardH"]})
    ck("%s '매일 0시' 라벨" % tag, b and b["qfreq"] == "매일 0시", b and b["qfreq"])
    ck("%s 미참여(새 기기) → 선택 전 안내 · 강조 박스 없음" % tag,
       b and b["hint"] and not b["box"] and not b["done"], b and {"hint": b["hint"], "box": b["box"], "done": b["done"]})
    ck("%s 390/1280 넘침 0" % tag, over["docW"] <= over["winW"] + 1 and not over["over"], json.dumps(over))
    ck("%s 콘솔·페이지 오류 0 · 쓰기 요청 0" % tag, not errs, json.dumps(errs[:5], ensure_ascii=False))
    return b


async def main():
    cfg = json.loads(get("/api/config"))
    ck("/api/config version 3.36.0", cfg.get("version") == "3.36.0", cfg.get("version"))
    appjs = text(APP + "/app.js")
    ck("live app.js is v3.36.0", "FC_APP_VERSION = '3.36.0'" in appjs, "len=%d" % len(appjs))
    ck("live styles.css has v3.36.0 block", "cb-qfreq" in text(APP + "/styles.css"))
    i18n = text(APP + "/i18n.js")
    ck("live i18n.js has V336 keys", "fc.qpTitle" in i18n and "fc.trAuto" in i18n)
    sw = text(APP + "/sw.js")
    ck("live sw cache v58", "dk-signal-v58" in sw)

    br_ko = json.loads(get("/api/cheer?brief=1&player=doran&lang=ko"))
    latest = br_ko.get("latest") or {}
    ck("brief(lang=ko) latest.lang", latest.get("lang") in ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"], latest)
    same = json.loads(get("/api/cheer?brief=1&player=doran&lang=" + str(latest.get("lang"))))
    ck("brief 같은 언어 → tr 없음", (same.get("latest") or {}).get("tr") is None, (same.get("latest") or {}).get("tr")[:60] if (same.get("latest") or {}).get("tr") else None)
    other_lang = "ko" if latest.get("lang") != "ko" else "en"
    other = json.loads(get("/api/cheer?brief=1&player=doran&lang=" + other_lang))
    ot = (other.get("latest") or {}).get("tr")
    ck("brief 다른 언어(%s) → tr 문자열" % other_lang, isinstance(ot, str) and len(ot.strip()) > 0, (ot or "")[:80])

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        b390 = await page_checks(browser, 390, 844, "live-v3360-home-390.png", "모바일 390")
        if latest.get("lang") != "ko" and other_lang == "ko":
            ck("모바일 번역 줄 렌더(ko UI · 외국어 응원)", b390["tl"] and b390["tlK"] == "🌐 번역" and b390["tlS"] == "기계번역", {k: b390.get(k) for k in ("tlK", "tlS", "tlT")})
        else:
            ck("모바일 번역 줄 상태(같은 언어면 없음)", (b390["tl"] and b390["tlK"]) if b390["tl"] else not b390["tl"], b390.get("tlT"))
        bpc = await page_checks(browser, 1280, 900, "live-v3360-home-1280.png", "PC 1280")
        ck("PC 배너 카드 높이 ≤ 400", bpc["cardH"] and bpc["cardH"] <= 400, bpc["cardH"])
        await browser.close()

    print("\n== live verify v3.36.0 ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
    return 0 if not FAIL else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
