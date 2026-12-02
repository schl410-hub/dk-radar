"""v3.24.1 라이브 캡처 — 홈 · 지난 알림 시트(390×844)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_v3241_live.py

- 운영 https://dk-signal.vercel.app 을 390px 로 열어
  downloads/dk-signal/live-v3241-home.png · live-v3241-notif-hub.png 를 남깁니다.
- 선수 필터 칩 잘림(높이·scrollHeight)과 「이전 알림 더보기」 동작을 함께 확인합니다.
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

        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2600)
        await page.evaluate("() => window.scrollTo(0, 0)")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "live-v3241-home.png"))
        overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("[390] 홈 가로 넘침 없음", overflow <= 0, overflow)
        home_cards = await page.evaluate("""() => ({
            bellCard: document.querySelectorAll('[data-card="bell"]').length,
            alertCard: document.querySelectorAll('.hm-alertcard').length,
            cards: [...document.querySelectorAll('#homeGrid [data-card]')].map((el) => el.getAttribute('data-card'))
        })""")
        check("홈에 🔔 알림 설정 카드 없음", home_cards["bellCard"] == 0 and home_cards["alertCard"] == 0, home_cards)

        ver = await page.evaluate("fetch('./api/config',{cache:'no-store'}).then(r=>r.json()).then(d=>d.version)")
        check("라이브 버전 3.24.1", ver == "3.24.1", ver)

        await page.click("#notifBell")
        await page.wait_for_timeout(700)
        check("지난 알림 시트 열림", await page.locator("#notifHub").is_visible())
        txt = await page.inner_text("#notifHub")
        check("7일 삭제 안내 없음", "7일이 지난 알림은 자동으로 정리돼요" not in txt)
        geo = await page.evaluate("""() => {
            const r = (el) => el.getBoundingClientRect();
            const chips = document.getElementById('nfChips');
            const chip = chips && chips.querySelector('.nf-chip');
            const sub = document.getElementById('nfSub');
            const line = document.getElementById('nfLine');
            if (!chip) return null;
            return {
                chipH: r(chip).height, chipScroll: chip.scrollHeight, chipClient: chip.clientHeight,
                chipsTop: r(chips).top, chipsBottom: r(chips).bottom, chipBottom: r(chip).bottom,
                subBottom: r(sub).bottom, lineTop: r(line).top
            };
        }""")
        check("칩 높이 28px 이상", geo and geo["chipH"] >= 28, geo)
        check("칩 글씨 잘림 없음", geo and geo["chipScroll"] <= geo["chipClient"] + 1, geo)
        check("칩 아래 여백", geo and geo["chipBottom"] + 3 <= geo["chipsBottom"], geo)
        check("부제·안내줄과 겹치지 않음", geo and geo["subBottom"] <= geo["chipsTop"] + 1 and geo["chipsBottom"] <= geo["lineTop"] + 1, geo)
        items = await page.locator("#nfList .nf-item").count()
        total_new = await page.evaluate("""() => (window.LIVE && Array.isArray(window.LIVE.config && window.LIVE.config.notifRecent)) ? window.LIVE.config.notifRecent.length : 0""")
        check("처음 15건 이하 렌더", items <= 15, items)
        has_more = await page.locator("#nfMore").count()
        await page.screenshot(path=str(OUT / "live-v3241-notif-hub.png"))
        if has_more:
            # 목록 끝까지 내려 「이전 알림 더보기」 버튼이 보이는 화면
            await page.evaluate("() => { const l = document.getElementById('nfList'); l.scrollTop = l.scrollHeight; }")
            await page.wait_for_timeout(400)
            await page.screenshot(path=str(OUT / "live-v3241-notif-hub-bottom.png"))
        overflow2 = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("[390] 시트 가로 넘침 없음", overflow2 <= 0, overflow2)
        print("   알림 보관함:", total_new, "건 · 첫 화면", items, "건 · 더보기 버튼", has_more)
        if has_more:
            await page.click("#nfMore")
            await page.wait_for_timeout(500)
            items2 = await page.locator("#nfList .nf-item").count()
            check("더보기 뒤 늘어남", items2 > items, items2)
            await page.screenshot(path=str(OUT / "live-v3241-notif-more.png"))
        check("콘솔·페이지 오류 0", len(errors) == 0, errors[:3])
        await browser.close()

    bad = [n for n, ok in results if not ok]
    print("\n== %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
