"""v3.24.0 라이브(dk-signal.vercel.app) 검증 + 390×844 캡처

    cd work/dk-radar
    python3 tools/shoot_v3240_live.py

- 라이브 `/api/config` version 3.24.0 · `notifRecent`(최근 7일 알림) · `sw.js` 캐시 dk-signal-v36 확인
- 🔔 진입점 · 지난 알림 시트(항목·모드 배지·읽음 처리) · 발송 성공/실패 수치가 팬 화면에 없는지
- 오늘 요약 카드 C안이 1080×1350 으로 그려지는지 · 콘솔 오류 0 · 390px 가로 넘침 0
- 결과물: /workspace/downloads/dk-signal/live-v3240-home.png
          /workspace/downloads/dk-signal/live-v3240-notif-hub.png
          /workspace/downloads/dk-signal/live-v3240-summary-card.png (카드 원본)
          /workspace/downloads/dk-signal/live-v3240-summary-sheet.png
"""
import base64
import json
import os
import pathlib
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}
"""


async def main():
    cfg = json.loads(urllib.request.urlopen("https://dk-signal.vercel.app/api/config", timeout=20).read())
    check("라이브 /api/config version 3.24.0", cfg.get("version") == "3.24.0", cfg.get("version"))
    notifs = cfg.get("notifRecent")
    check("라이브 notifRecent 배열", isinstance(notifs, list) and len(notifs) > 0, len(notifs or []))
    leak = [k for k in ("sent", "failed", "gone", "targets", "pushStats") if k in json.dumps(notifs or [])]
    check("notifRecent 에 발송 수치 없음", not leak, leak)
    sw = urllib.request.urlopen("https://dk-signal.vercel.app/sw.js", timeout=20).read().decode("utf-8")
    check("라이브 sw.js 캐시 v36", "dk-signal-v36" in sw)

    async with async_playwright() as p:
        opts = {"args": ["--no-sandbox", "--force-color-profile=srgb", "--font-render-hinting=none",
                         "--disable-dev-shm-usage", "--disable-gpu"]}
        if CHROME.exists():
            opts["executable_path"] = str(CHROME)
        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

        await page.goto(LIVE, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # 1) 홈 + 🔔
        check("상단 앱바 🔔", await page.locator("#notifBell").is_visible())
        await page.evaluate("() => window.scrollTo(0, 0)")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-v3240-home.png"))
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("390px 가로 넘침 없음(홈)", overflow <= 0, overflow)

        # 2) 지난 알림 시트
        await page.click("#notifBell")
        await page.wait_for_timeout(700)
        check("지난 알림 시트 열림", await page.locator("#notifHub").is_visible())
        txt = await page.inner_text("#notifHub")
        items = await page.locator("#nfList .nf-item").count()
        check("알림 항목 표시", items > 0, items)
        check("'지난 알림' 제목", "지난 알림" in txt)
        check("최근 7일 안내", "최근 7일" in txt)
        check("선수 필터 칩 6개", await page.locator("#nfChips .nf-chip").count() == 6)
        check("팬 화면에 발송 성공/실패 수치 없음",
              not any(w in txt for w in ["성공", "실패", "도달률", "발송 건수"]), txt[:80])
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("390px 가로 넘침 없음(시트)", overflow <= 0, overflow)
        await page.screenshot(path=str(OUT / "live-v3240-notif-hub.png"))

        # 전체 읽음 → 배지 사라짐
        await page.click("#nfReadAll")
        await page.wait_for_timeout(500)
        check("전체 읽음 동작", await page.locator("#notifBadge").is_hidden())
        await page.click("#nfClose")
        await page.wait_for_timeout(300)

        # 3) 오늘 요약 카드 C안
        await page.click("#summaryBtn")
        await page.wait_for_timeout(800)
        img = page.locator("#scImg")
        for _ in range(80):
            if await img.is_visible():
                break
            await page.wait_for_timeout(250)
        check("요약 카드 그려짐", await img.is_visible())
        dims = await page.evaluate("() => { const i = document.getElementById('scImg'); return {w: i.naturalWidth, h: i.naturalHeight}; }")
        check("카드 1080×1350", dims == {"w": 1080, "h": 1350}, dims)
        src = await page.evaluate("() => document.getElementById('scImg').src")
        if src.startswith("data:image/png;base64,"):
            raw = base64.b64decode(src.split(",", 1)[1])
            (OUT / "live-v3240-summary-card.png").write_bytes(raw)
            check("카드 PNG 저장", len(raw) > 50000, len(raw))
        check("저장/X 버튼 2개", await page.locator("#scSave").is_visible() and await page.locator("#scPostX").is_visible())
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("390px 가로 넘침 없음(카드 시트)", overflow <= 0, overflow)
        await page.screenshot(path=str(OUT / "live-v3240-summary-sheet.png"))
        await page.evaluate("() => document.getElementById('summaryClose').click()")

        check("콘솔·페이지 오류 0", len(errors) == 0, errors[:4])
        await browser.close()

    bad = [n for n, ok, _ in results if not ok]
    print("\n== summary == %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        print("FAILED: " + ", ".join(bad))
        raise SystemExit(1)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
