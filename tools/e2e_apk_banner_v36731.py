#!/usr/bin/env python3
"""딮기 시그널 v3.67.31 — 📱 안드로이드 전용 앱(APK) 출시 안내 배너 2종 Playwright 검증 + 시안 스크린샷

    python3 tools/e2e_apk_banner_v36731.py

검증 (모바일 뷰포트 390x844 · Android Chrome UA / PC Chrome UA / window.DKAndroid 주입)
  A. Android Chrome UA
     · 홈 상단 슬림 배너(#androidApkBanner) · 알림 설정 시트 상단 카드(#androidApkCard) 모두 노출
     · lineNotice 바로 아래 · #alertSheet 내부 상단(헤더/부제 아래 · 스포일러 행 위)
     · APK 링크 href="./dk-signal.apk" download="dk-signal.apk" (두 곳 모두)
     · [×] 닫기 → localStorage dk.signal.apkbanner.hide 에 7일 뒤 만료 시각 · 새로고침해도 숨김
     · 7일 만료(과거 시각)면 다시 노출 · 알림 설정 카드는 닫기 뒤에도 그대로
     · 10개국어 모두 제목·부제·버튼이 잘리거나 겹치지 않음
     · 스크린샷 2장 → /workspace/downloads/dk-signal-banner-home-preview.png · dk-signal-banner-sheet-preview.png
  B. PC Chrome UA → 둘 다 숨김 (iOS UA 도 숨김)
  C. Android UA + window.DKAndroid 주입(네이티브 앱) → 둘 다 숨김
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
DOWNLOAD_DIR = "/workspace/downloads"
SHOT_HOME = os.path.join(DOWNLOAD_DIR, "dk-signal-banner-home-preview.png")
SHOT_SHEET = os.path.join(DOWNLOAD_DIR, "dk-signal-banner-sheet-preview.png")

ANDROID_UA = ("Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
PC_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
IOS_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 "
          "(KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']

PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open(port=8765):
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ, DK_FIXTURE="none", DK_SOLO_FIXTURE="1", DK_LIVE_FAKE="off",
               DK_ALLOW_MEMORY_STORE="1",
               PATH="/workspace/.tools/node-v22.11.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/workspace/tmp/dev8765-apkbanner.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


async def wait_for(page, expr, timeout=15.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = await page.evaluate(expr)
            if v:
                return v
        except Exception:
            pass
        await page.wait_for_timeout(140)
    return None


async def hide_popups(page):
    """첫 방문 안내 팝업(업뎃·서포트·투표 등)이 화면을 가리지 않게 닫아 둡니다 (알림 시트는 그대로)."""
    await page.evaluate(
        "document.querySelectorAll('.lg-modal').forEach(function (m) { "
        "if (m.id !== 'alertSheet' && m.id !== 'notifHub') m.hidden = true; });")
    await page.wait_for_timeout(80)


async def open_sheet(page):
    await hide_popups(page)
    await page.evaluate("document.querySelector('#nfSettings').click()")
    ok = await wait_for(page, "document.querySelector('#alertSheet') && !document.querySelector('#alertSheet').hidden")
    await page.evaluate("var s = document.querySelector('#alertSheet .lg-sheet'); if (s) s.scrollTop = 0; 0")
    await page.wait_for_timeout(200)
    return ok


BANNER_METRICS_JS = r"""() => {
  const bn = document.querySelector('#androidApkBanner');
  if (!bn) return { missing: true };
  const rb = bn.getBoundingClientRect();
  const el = (sel) => bn.querySelector(sel);
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, right: r.right, bottom: r.bottom, left: r.left }; };
  const ico = el('.apk-bn-ico'), txt = el('.apk-bn-txt'), ttl = el('.apk-bn-title'), sub = el('.apk-bn-sub'), cta = el('.apk-bn-cta'), x = el('.apk-bn-x');
  const appbar = document.querySelector('.appbar');
  const ln = document.querySelector('#lineNotice');
  const overlap = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
  const inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
  const R = { bn: rect(bn), ico: rect(ico), txt: rect(txt), ttl: rect(ttl), sub: rect(sub), cta: rect(cta), x: rect(x) };
  return {
    hidden: bn.hidden,
    display: getComputedStyle(bn).display,
    text: { title: ttl.textContent, sub: sub.textContent, cta: cta.textContent, closeAria: x.getAttribute('aria-label') },
    href: cta.getAttribute('href'), download: cta.getAttribute('download'),
    rects: R,
    appbarBottom: appbar.getBoundingClientRect().bottom,
    bannerTop: rb.top,
    afterLineNotice: ln.nextElementSibling === bn,
    overlaps: { icoTxt: overlap(R.ico, R.txt), txtCta: overlap(R.txt, R.cta), ctaX: overlap(R.cta, R.x), icoCta: overlap(R.ico, R.cta) },
    inside: { ico: inside(R.ico, R.bn), txt: inside(R.txt, R.bn), cta: inside(R.cta, R.bn), x: inside(R.x, R.bn) },
    clip: {
      bnW: bn.scrollWidth - bn.clientWidth, bnH: bn.scrollHeight - bn.clientHeight,
      title: ttl.scrollWidth - ttl.clientWidth,
      sub: sub.scrollHeight - sub.clientHeight,
      subW: sub.scrollWidth - sub.clientWidth,
      cta: cta.scrollWidth - cta.clientWidth,
      ctaH: cta.scrollHeight - cta.clientHeight,
    },
    docW: document.documentElement.scrollWidth, vw: window.innerWidth
  };
}"""

CARD_METRICS_JS = r"""() => {
  const card = document.querySelector('#androidApkCard');
  const sheet = document.querySelector('#alertSheet .lg-sheet');
  if (!card || !sheet) return { missing: true };
  const el = (sel) => card.querySelector(sel);
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, right: r.right, bottom: r.bottom, left: r.left }; };
  const top = el('.apk-card-top'), ico = el('.apk-card-ico'), txt = el('.apk-card-txt'), cta = el('.apk-card-cta'), ctaSpan = cta.querySelector('span');
  const sp = document.querySelector('#spRow');
  const rs = rect(sheet), rc = rect(card);
  const overlap = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
  const inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
  const R = { card: rc, top: rect(top), ico: rect(ico), txt: rect(txt), cta: rect(cta) };
  return {
    hidden: card.hidden,
    display: getComputedStyle(card).display,
    text: { txt: txt.textContent, cta: ctaSpan ? ctaSpan.textContent : cta.textContent },
    href: cta.getAttribute('href'), download: cta.getAttribute('download'),
    rects: R, sheet: rs,
    spTop: sp ? sp.getBoundingClientRect().top : null,
    overlaps: { icoTxt: overlap(R.ico, R.txt), topCta: overlap(R.top, R.cta) },
    inside: { card: inside(rc, rs), ico: inside(R.ico, rc), txt: inside(R.txt, rc), cta: inside(R.cta, rc) },
    clip: {
      cardW: card.scrollWidth - card.clientWidth,
      txt: txt.scrollHeight - txt.clientHeight,
      cta: cta.scrollWidth - cta.clientWidth,
      ctaH: cta.scrollHeight - cta.clientHeight,
      ctaSpan: ctaSpan ? ctaSpan.scrollWidth - ctaSpan.clientWidth : 0,
    },
    ctaWidth: R.cta.w, cardWidth: card.clientWidth,
    vh: window.innerHeight
  };
}"""


async def new_page(pw, ua, init_js=None):
    browser = await pw.chromium.launch(args=["--no-sandbox"])
    ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                    locale="ko-KR", timezone_id="Asia/Seoul", user_agent=ua)
    page = await ctx.new_page()
    if init_js:
        await page.add_init_script(init_js)
    await page.goto(BASE + "/index.html", wait_until="domcontentloaded")
    await wait_for(page, "window.DKAPK && document.querySelector('#feedDate')")
    await wait_for(page, "document.fonts && document.fonts.status === 'loaded'", 6)
    # 진입 팝업(서포트 1/2 → 2/2 등)은 900ms 뒤에 뜹니다 — 뜰 시간을 준 뒤 모두 닫습니다.
    await page.wait_for_timeout(1900)
    await hide_popups(page)
    await page.wait_for_timeout(300)
    await hide_popups(page)
    return browser, ctx, page


async def case_android(pw):
    browser, ctx, page = await new_page(pw, ANDROID_UA)
    await hide_popups(page)

    # ---------- ① 홈 상단 슬림 배너 ----------
    bn = await page.evaluate(BANNER_METRICS_JS)
    ck("[A] 앱 로드 후 DKAPK 노출 함수 존재 · 안드로이드 웹 → true",
       await page.evaluate("typeof window.DKAPK === 'object' && window.DKAPK.shouldShow() === true"),
       await page.evaluate("window.DKAPK && window.DKAPK.shouldShow()"))
    ck("[A] 홈 상단 배너 노출 (hidden=false · display)", bn.get("hidden") is False and bn.get("display") != "none", bn.get("display"))
    ck("[A] 배너는 lineNotice 바로 아래 (DOM 순서)", bn.get("afterLineNotice") is True, bn.get("afterLineNotice"))
    ck("[A] 배너가 앱바 아래 · 뷰포트 안 (390px 넘침 없음)",
       bn["bannerTop"] >= bn["appbarBottom"] - 1 and bn["rects"]["bn"]["left"] >= 0 and bn["rects"]["bn"]["right"] <= 390.5
       and bn["docW"] <= bn["vw"] + 1, {"bannerTop": bn["bannerTop"], "appbarBottom": bn["appbarBottom"], "bn": bn["rects"]["bn"], "docW": bn["docW"]})
    ck("[A] 배너 문구(제목 · 부제 · 버튼)",
       bn["text"]["title"] == "안드로이드 앱 출시" and bn["text"]["sub"] == "화면이 꺼져도 알림 바로 수신"
       and bn["text"]["cta"] == "APK 받기", bn["text"])
    ck("[A] 배너 APK 링크 href/download",
       bn["href"] == "./dk-signal.apk" and bn["download"] == "dk-signal.apk", {"href": bn["href"], "download": bn["download"]})
    ck("[A] 배너 자식 겹침 없음 · 카드 밖 넘침 없음",
       not any(bn["overlaps"].values()) and all(bn["inside"].values()), {"overlaps": bn["overlaps"], "inside": bn["inside"]})
    ck("[A] 배너 글자 잘림 없음 (제목 · 부제 2줄 · 버튼)",
       bn["clip"]["title"] <= 1 and bn["clip"]["sub"] <= 1 and bn["clip"]["subW"] <= 1 and bn["clip"]["cta"] <= 1
       and bn["clip"]["bnW"] <= 1, bn["clip"])

    # 시안 스크린샷 1 — 홈 상단 슬림 배너 (실제 홈 화면 위)
    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    await hide_popups(page)
    await page.wait_for_timeout(150)
    await hide_popups(page)
    pop_open = await page.evaluate("document.querySelectorAll('.lg-modal:not([hidden])').length")
    ck("[A] 시안 촬영 전 진입 팝업 모두 닫힘", pop_open == 0, pop_open)
    await page.screenshot(path=SHOT_HOME)
    ck("[A] 홈 시안 스크린샷 저장", os.path.exists(SHOT_HOME) and os.path.getsize(SHOT_HOME) > 20000, SHOT_HOME)

    # ---------- 10개국어 배너 레이아웃 (잘림 · 겹침 없음) ----------
    lang_bad = []
    lang_texts = {}
    for lc in LANGS:
        await page.evaluate("l => window.I18N.setLang(l, { persist: false })", lc)
        await page.wait_for_timeout(60)
        m = await page.evaluate(BANNER_METRICS_JS)
        lang_texts[lc] = m["text"]
        bad = []
        if any(m["overlaps"].values()) or not all(m["inside"].values()):
            bad.append("overlap/outside")
        if m["clip"]["title"] > 1 or m["clip"]["sub"] > 1 or m["clip"]["subW"] > 1 or m["clip"]["cta"] > 1 or m["clip"]["bnW"] > 1:
            bad.append("clip:" + json.dumps(m["clip"]))
        if m["text"]["title"] == "apk.bnTitle" or m["text"]["sub"] == "apk.bnSub" or m["text"]["cta"] == "apk.bnCta":
            bad.append("missing-key")
        if bad:
            lang_bad.append({"lang": lc, "bad": bad})
    ck("[A] 10개국어 배너 제목·부제·버튼 모두 잘림/겹침 없음", len(lang_bad) == 0, json.dumps(lang_bad, ensure_ascii=False)[:600])
    ck("[A] 10개국어 모두 한국어와 다른 번역문", sum(1 for c in LANGS if c != 'ko' and lang_texts[c]['title'] != lang_texts['ko']['title']) == 9,
       {c: lang_texts[c]['title'] for c in LANGS})
    await page.evaluate("window.I18N.setLang('ko', { persist: false })")
    await page.wait_for_timeout(120)

    # ---------- ② 알림 설정 시트 안내 카드 ----------
    ok_open = await open_sheet(page)
    ck("[A] 알림 설정 시트 열림", bool(ok_open), ok_open)
    card = await page.evaluate(CARD_METRICS_JS)
    ck("[A] 시트 카드 노출 (hidden=false · display)", card.get("hidden") is False and card.get("display") != "none", card.get("display"))
    ck("[A] 시트 카드 위치 — 시트 상단(스포일러 행 위) · 시트 안 · 뷰포트 안",
       card["spTop"] is not None and card["rects"]["card"]["top"] < card["spTop"]
       and card["inside"]["card"] and card["rects"]["card"]["bottom"] < card["vh"], {"card": card["rects"]["card"], "spTop": card["spTop"]})
    ck("[A] 시트 카드 문구 · 버튼",
       card["text"]["txt"] == "안드로이드 전용 앱으로 설치하면 백그라운드 알림이 끊기지 않아요"
       and card["text"]["cta"] == "Android 앱 받기 (APK)", card["text"])
    ck("[A] 시트 카드 APK 링크 href/download",
       card["href"] == "./dk-signal.apk" and card["download"] == "dk-signal.apk", {"href": card["href"], "download": card["download"]})
    ck("[A] 시트 카드 자식 겹침 없음 · 전체 너비 버튼 · 잘림 없음",
       not any(card["overlaps"].values()) and all(card["inside"].values())
       and card["ctaWidth"] >= card["cardWidth"] - 26 and card["clip"]["cardW"] <= 1
       and card["clip"]["txt"] <= 1 and card["clip"]["cta"] <= 1 and card["clip"]["ctaSpan"] <= 1, {**card["overlaps"], "cW": card["ctaWidth"], "cardW": card["cardWidth"], "clip": card["clip"]})

    # 시안 스크린샷 2 — 알림 설정 시트 상단 안내 카드
    await page.evaluate("var s = document.querySelector('#alertSheet .lg-sheet'); if (s) s.scrollTop = 0; 0")
    await page.wait_for_timeout(150)
    await page.screenshot(path=SHOT_SHEET)
    ck("[A] 시트 시안 스크린샷 저장", os.path.exists(SHOT_SHEET) and os.path.getsize(SHOT_SHEET) > 20000, SHOT_SHEET)

    # 10개국어 시트 카드 문구·버튼 잘림 없음
    card_bad = []
    for lc in LANGS:
        await page.evaluate("l => window.I18N.setLang(l, { persist: false })", lc)
        await page.wait_for_timeout(50)
        m = await page.evaluate(CARD_METRICS_JS)
        if m["text"]["txt"] == "apk.cardText" or m["text"]["cta"] == "apk.cardCta" or not all(m["inside"].values()):
            card_bad.append(lc)
        if m["clip"]["ctaSpan"] > 1 or m["clip"]["cta"] > 1 or m["clip"]["cardW"] > 1:
            card_bad.append(lc + ":clip:" + json.dumps(m["clip"]))
        if any(m["overlaps"].values()):
            card_bad.append(lc + ":overlap")
    ck("[A] 10개국어 시트 카드 문구·버튼 모두 잘림/겹침 없음", len(card_bad) == 0, card_bad)
    await page.evaluate("window.I18N.setLang('ko', { persist: false })")
    await page.wait_for_timeout(120)

    # ---------- ③ [×] 닫기 → 7일 숨김 ----------
    before = await page.evaluate("Date.now()")
    await page.evaluate("document.querySelector('#androidApkBannerClose').click()")
    await page.wait_for_timeout(180)
    closed = await page.evaluate("""() => {
      const bn = document.querySelector('#androidApkBanner');
      const raw = localStorage.getItem('dk.signal.apkbanner.hide');
      return { hidden: bn.hidden, display: getComputedStyle(bn).display, raw: raw, key: window.DKAPK.hideKey, days: window.DKAPK.hideDays,
               cardHidden: document.querySelector('#androidApkCard').hidden, cardDisplay: getComputedStyle(document.querySelector('#androidApkCard')).display };
    }""")
    until = float(closed["raw"]) if closed["raw"] else 0
    want = before + 7 * 24 * 3600 * 1000
    ck("[A] [×] 클릭 → 홈 배너 즉시 숨김", closed["hidden"] is True and closed["display"] == "none", closed["display"])
    ck("[A] localStorage dk.signal.apkbanner.hide = 7일 뒤 만료 시각",
       closed["key"] == "dk.signal.apkbanner.hide" and closed["days"] == 7 and abs(until - want) < 15000,
       {"key": closed["key"], "raw": closed["raw"], "diffMs": until - want})
    ck("[A] [×] 뒤에도 알림 설정 시트 카드는 그대로 노출", closed["cardHidden"] is False and closed["cardDisplay"] != "none", closed["cardDisplay"])

    # 새로고침해도 7일 숨김 유지
    await page.reload(wait_until="domcontentloaded")
    await wait_for(page, "window.DKAPK && document.querySelector('#feedDate')")
    await page.wait_for_timeout(500)
    await hide_popups(page)
    after_reload = await page.evaluate("({ bnHidden: document.querySelector('#androidApkBanner').hidden, bnDisplay: getComputedStyle(document.querySelector('#androidApkBanner')).display, cardHidden: document.querySelector('#androidApkCard').hidden })")
    ck("[A] 새로고침해도 홈 배너 숨김 유지", after_reload["bnHidden"] is True and after_reload["bnDisplay"] == "none", after_reload)
    ck("[A] 새로고침해도 시트 카드는 노출 상태", after_reload["cardHidden"] is False, after_reload)

    # 만료 시각이 지나면 다시 노출
    await page.evaluate("localStorage.setItem('dk.signal.apkbanner.hide', String(Date.now() - 1000))")
    await page.reload(wait_until="domcontentloaded")
    await wait_for(page, "window.DKAPK && document.querySelector('#feedDate')")
    await page.wait_for_timeout(500)
    exp = await page.evaluate("({ hidden: document.querySelector('#androidApkBanner').hidden, display: getComputedStyle(document.querySelector('#androidApkBanner')).display })")
    ck("[A] 7일 만료 뒤에는 홈 배너 다시 노출", exp["hidden"] is False and exp["display"] != "none", exp)

    await browser.close()


async def case_hidden_for(pw, label, ua, init_js=None):
    browser, ctx, page = await new_page(pw, ua, init_js)
    m = await page.evaluate("""() => ({
      should: window.DKAPK.shouldShow(),
      bnHidden: document.querySelector('#androidApkBanner').hidden,
      bnDisplay: getComputedStyle(document.querySelector('#androidApkBanner')).display,
      cardHidden: document.querySelector('#androidApkCard').hidden,
      cardDisplay: getComputedStyle(document.querySelector('#androidApkCard')).display,
      ua: navigator.userAgent,
      native: !!(window.DKAndroid)
    })""")
    ck("[%s] shouldShow() false · 홈 배너 숨김" % label, m["should"] is False and m["bnHidden"] is True and m["bnDisplay"] == "none", m)
    await open_sheet(page)
    cm = await page.evaluate(CARD_METRICS_JS)
    ck("[%s] 알림 설정 시트 카드도 숨김" % label, cm.get("hidden") is True and cm.get("display") == "none", {"hidden": cm.get("hidden"), "display": cm.get("display")})
    await browser.close()


async def main():
    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    srv = start_server()
    try:
        async with async_playwright() as pw:
            await case_android(pw)
            await case_hidden_for(pw, "B-PC", PC_UA)
            await case_hidden_for(pw, "B-iOS", IOS_UA)
            await case_hidden_for(
                pw, "C-native", ANDROID_UA,
                "window.DKAndroid = { getFcmToken: function () { return ''; }, isNativeApp: function () { return true; } };")
    finally:
        if srv:
            srv.terminate()
            try:
                srv.wait(timeout=5)
            except Exception:
                srv.kill()
    print("\n== apk banner e2e v3.67.31 ==\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED: " + ", ".join(FAIL))
    sys.exit(0 if not FAIL else 1)


if __name__ == "__main__":
    asyncio.run(main())
