"""v3.24.2 라이브 캡처 — 🔔 지난 알림 시트 (스매쉬 칼바람 6건 aram 라벨 반영 확인)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_notif_aram.py

- 390px 모바일 화면에서 시트를 열어 스매쉬 6건의 '❄️ 칼바람 나락' 배지와
  '스매쉬 · {챔피언} · 칼바람 게임 시작' 제목을 확인합니다.
- downloads/dk-signal/live-v3242-notif-hub-final.png (계획서 지정 파일명)
- downloads/dk-signal/live-v3242-notif-hub-final-pc.png (데스크톱)
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
BASE = "https://dk-signal.vercel.app/"
CHAMPS = ["아지르", "제드", "바드", "제이스", "올라프", "카시오페아"]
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
            localStorage.removeItem('dk.signal.nf.read.at');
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
        recent = cfg.get("notifRecent") or []
        check("notifRecent 14건", len(recent) == 14, len(recent))
        aram_api = [e for e in recent if e.get("player") == "smash" and e.get("mode") == "aram"]
        check("API 기준 스매쉬 aram 7건", len(aram_api) == 7, len(aram_api))

        items = await page.evaluate("""() => [...document.querySelectorAll('#nfList .nf-item')].map((el) => ({
            tag: (el.querySelector('.nf-tag') || {}).textContent,
            icon: (el.querySelector('.nf-ic') || {}).textContent,
            title: (el.querySelector('.nf-title') || {}).textContent,
            who: [...el.querySelectorAll('.nf-who')].map((x) => x.textContent),
            time: (el.querySelector('.nf-time') || {}).textContent
        }))""")
        check("첫 화면 항목 14건", len(items) == 14, len(items))
        for it in items:
            print("   ", it["icon"], it["tag"], "|", " · ".join(it["who"]), "|", it["title"], "|", it["time"])

        smash = [i for i in items if "스매쉬" in " · ".join(i["who"])]
        check("스매쉬 항목 7건(첫 화면)", len(smash) == 7, len(smash))
        check("스매쉬 전부 '칼바람 나락' 배지", smash and all((i["tag"] or "").strip() == "칼바람 나락" for i in smash),
              [i["tag"] for i in smash])
        check("스매쉬 전부 ❄️ 아이콘", smash and all((i["icon"] or "").strip() == "❄️" for i in smash),
              [i["icon"] for i in smash])
        check("스매쉬에 '인게임' 배지 없음", smash and all((i["tag"] or "").strip() != "인게임" for i in smash),
              [i["tag"] for i in smash])
        for ch in CHAMPS:
            want = "스매쉬 · " + ch + " · 칼바람 게임 시작"
            hit = any((i["title"] or "").strip() == want for i in smash)
            check("제목 '" + want + "'", hit, [i["title"] for i in smash])
        check("야스오 제목", any((i["title"] or "").strip() == "스매쉬 · 야스오 · 칼바람 게임 시작" for i in smash),
              [i["title"] for i in smash])
        check("칼바람 제목 7건", sum(1 for i in smash if "칼바람 게임 시작" in (i["title"] or "")) == 7,
              [i["title"] for i in smash])

        tags = [(i["tag"] or "").strip() for i in items]
        check("도란 솔로랭크 배지 유지", "솔로랭크" in tags, tags)

        await page.screenshot(path=str(OUT / "live-v3242-notif-hub-final.png"))
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("[390] 가로 넘침 없음", overflow <= 0, overflow)
        check("콘솔 에러 없음", not errors, errors[:3])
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
        await page.screenshot(path=str(OUT / "live-v3242-notif-hub-final-pc.png"))
        await browser.close()

    bad = [n for n, ok in results if not ok]
    print("\n== %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
