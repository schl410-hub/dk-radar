"""v3.24.2 라이브 캡처 — 🔔 지난 알림 시트(복구 반영 확인)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_notif_restored.py

- 390px 모바일 화면에서 시트를 열어 항목(모드 배지·한국어 챔피언명·프로 배지)을 확인합니다.
- downloads/dk-signal/live-v3241-notif-hub-restored.png (계획서에서 지정한 파일명)
- downloads/dk-signal/live-v3241-notif-hub-restored-pc.png (데스크톱)
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
BASE = "https://dk-signal.vercel.app/"
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def open_sheet(page):
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(2200)
    await page.click("#notifBell")
    await page.wait_for_timeout(700)


async def main():
    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                         "--disable-dev-shm-usage", "--disable-gpu"]}
        chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
        if chrome.exists():
            opts["executable_path"] = str(chrome)
        browser = await p.chromium.launch(**opts)

        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                        service_workers="block")
        await ctx.add_init_script("""
          try {
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.setItem('dk.signal.supPop.hide', t);
            localStorage.setItem('dk.signal.lang', 'ko');
          } catch (e) {}
        """)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        await open_sheet(page)
        check("지난 알림 시트 열림", await page.locator("#notifHub").is_visible())
        cfg = await page.evaluate("fetch('./api/config',{cache:'no-store'}).then(r=>r.json())")
        check("라이브 버전 3.24.2", cfg.get("version") == "3.24.2", cfg.get("version"))
        check("notifRecent 14건", len(cfg.get("notifRecent") or []) == 14, len(cfg.get("notifRecent") or []))
        items = await page.evaluate("""() => [...document.querySelectorAll('#nfList .nf-item')].map((el) => ({
            tag: (el.querySelector('.nf-tag') || {}).textContent,
            title: (el.querySelector('.nf-title') || {}).textContent,
            who: [...el.querySelectorAll('.nf-who')].map((x) => x.textContent),
            pros: [...el.querySelectorAll('.nf-pro')].map((x) => x.textContent)
        }))""")
        check("첫 화면 항목 14건", len(items) == 14, len(items))
        for it in items:
            print("   ", it["tag"], "|", " · ".join(it["who"]), "|", it["title"], "|", it["pros"])
        titles = " ".join([i["title"] or "" for i in items])
        check("한국어 챔피언명(야스오·아지르·제이스·암베사·갱플랭크)", all(k in titles for k in ["야스오", "아지르", "제이스", "암베사", "갱플랭크"]), titles[:120])
        tags = [(i["tag"] or "").strip() for i in items]
        check("모드 배지 솔로랭크·칼바람 나락 있음", "솔로랭크" in tags and "칼바람 나락" in tags, tags)
        check("야스오 중복 1건", titles.count("야스오") == 1, titles.count("야스오"))
        proline = " ".join([" ".join(i["pros"] or []) for i in items])
        check("프로 배지(⚔️ vs 킹겐) 표시", "킹겐" in proline, proline)
        await page.screenshot(path=str(OUT / "live-v3241-notif-hub-restored.png"))
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("[390] 가로 넘침 없음", overflow <= 0, overflow)
        await browser.close()

        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 1440, "height": 960}, device_scale_factor=1,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                        service_workers="block")
        await ctx.add_init_script("""
          try {
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.setItem('dk.signal.supPop.hide', t);
            localStorage.setItem('dk.signal.lang', 'ko');
          } catch (e) {}
        """)
        page = await ctx.new_page()
        await open_sheet(page)
        await page.screenshot(path=str(OUT / "live-v3241-notif-hub-restored-pc.png"))
        await browser.close()

    bad = [n for n, ok in results if not ok]
    print("\n== %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
