"""v3.28.0 라이브 확인 — dk-signal.vercel.app 서포트 계좌·안내·참여 폼 버튼

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3280_live.py

- 진입 팝업을 그대로 띄워 1/2(쇼메이커 9주년) → 닫으면 2/2(스매쉬 2주년) 순서를 실제로 확인합니다.
- 캘린더 12/4 날짜 상세 시트에 두 서포트의 계좌·폼 버튼이 모두 있는지 확인합니다.
- 결과: /workspace/downloads/dk-signal/live-v3280-showmaker-popup.png
        live-v3280-smash-popup.png
        live-v3280-cal-detail.png
"""
import asyncio
import json
import os
import pathlib

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
DAY = "2026-12-04"

INIT = """
  try { localStorage.setItem('dk.signal.lang', 'ko'); } catch (e) {}
"""


async def sheet_metrics(page, modal_id):
    return await page.evaluate("""(id) => {
        const s = document.querySelector('#' + id + ' .lg-sheet');
        if (!s) return null;
        const r = s.getBoundingClientRect();
        return {client: Math.round(s.clientHeight), scroll: Math.round(s.scrollHeight),
                top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width)};
    }""", modal_id)


async def popup_facts(page):
    return await page.evaluate("""() => {
        const p = document.querySelector('#supPop');
        const info = document.querySelector('#supPopInfo');
        return {
          kicker: (document.querySelector('#supPopKicker') || {}).textContent,
          title: (document.querySelector('#supPopTitleText') || {}).textContent,
          text: (p ? p.innerText : '').replace(/\\n+/g, ' | '),
          infoText: (info ? info.innerText : '').replace(/\\n+/g, ' | '),
          links: Array.from(document.querySelectorAll('#supPopInfo a.sup-cta')).map(a => ({
            label: a.innerText.replace(/\\s+/g, ' ').trim(), href: a.href })),
          perksBox: !!Array.from(document.querySelectorAll('#supPopInfo .sup-bl')).find(e => e.textContent.indexOf('특전') > -1),
        };
    }""")


async def full_shot(page, modal_id, path, pad=36):
    """시트 전체가 한 장에 들어오도록 세로만 늘려 찍습니다(가로 390 그대로)."""
    m = await sheet_metrics(page, modal_id)
    h = min(1800, max(844, (m["h"] if m else 844) + pad))
    await page.set_viewport_size({"width": 390, "height": h})
    await page.wait_for_timeout(500)
    await page.screenshot(path=str(path))
    print("  shot", path.name, "viewport 390x", h, "sheet", m)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844},
                                        device_scale_factor=2, locale="ko-KR",
                                        user_agent=("Mozilla/5.0 (Linux; Android 14; SM-S918N) "
                                                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                                                    "Chrome/130.0.0.0 Mobile Safari/537.36"))
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

        await page.goto(BASE, wait_until="networkidle")
        version = await page.evaluate("() => fetch('/api/config?t=' + Date.now()).then(r => r.json()).then(j => j.version)")
        sw_cache = await page.evaluate("""() => navigator.serviceWorker.getRegistrations()
            .then(rs => rs.length)""")
        print("live version:", version, "| sw registrations:", sw_cache)

        # 1/2 — 쇼메이커 9주년
        await page.wait_for_selector("#supPop:not([hidden])", timeout=25000)
        await page.wait_for_timeout(1200)
        facts1 = await popup_facts(page)
        print("\n[1/2]", facts1["kicker"], "·", facts1["title"])
        print("  info:", facts1["infoText"])
        print("  links:", json.dumps(facts1["links"], ensure_ascii=False))
        print("  sheet@844:", await sheet_metrics(page, "supPop"))
        await page.screenshot(path=str(OUT / "_v3280-pop1-390x844.png"))
        await full_shot(page, "supPop", OUT / "live-v3280-showmaker-popup.png")

        # 2/2 — 닫으면 이어서 스매쉬
        await page.set_viewport_size({"width": 390, "height": 844})
        await page.wait_for_timeout(400)
        await page.click("#supPopDone")
        await page.wait_for_selector("#supPop:not([hidden])", timeout=15000)
        await page.wait_for_timeout(1200)
        facts2 = await popup_facts(page)
        print("\n[2/2]", facts2["kicker"], "·", facts2["title"])
        print("  info:", facts2["infoText"])
        print("  links:", json.dumps(facts2["links"], ensure_ascii=False))
        print("  perks box painted:", facts2["perksBox"])
        print("  sheet@844:", await sheet_metrics(page, "supPop"))
        await page.screenshot(path=str(OUT / "_v3280-pop2-390x844.png"))
        await full_shot(page, "supPop", OUT / "live-v3280-smash-popup.png")

        await page.set_viewport_size({"width": 390, "height": 844})
        await page.wait_for_timeout(400)
        await page.click("#supPopDone")
        await page.wait_for_timeout(1400)
        # 두 서포트를 다 닫으면 투표 팝업이 이어짐 — 있으면 닫습니다
        if await page.locator("#votePop:not([hidden])").count():
            await page.evaluate("() => { const d = document.querySelector('#votePopDone'); if (d) d.click(); }")
            await page.wait_for_timeout(700)

        # 캘린더 12/4 날짜 상세
        await page.click('[data-tab="official"]')
        await page.wait_for_timeout(600)
        cal = page.locator('[data-official-view="calendar"]')
        if await cal.count():
            await cal.click()
            await page.wait_for_timeout(700)
        cell = page.locator(f'[data-cal-day="{DAY}"]').first
        await cell.scroll_into_view_if_needed()
        await cell.click()
        await page.wait_for_timeout(900)
        print("\ncalSheet visible:", await page.locator("#calSheet").is_visible())
        cal_facts = await page.evaluate("""() => {
            const list = document.querySelector('#calSheetList');
            const items = Array.from(list.querySelectorAll('li.sup-item'));
            return {
              title: (document.querySelector('#calSheetTitle') || {}).innerText,
              supCount: items.length,
              sups: items.map(li => ({
                name: (li.querySelector('.sup-title') || {}).innerText,
                info: (li.querySelector('.sup-info') ? li.querySelector('.sup-info').innerText : '').replace(/\\n+/g, ' | '),
                links: Array.from(li.querySelectorAll('.sup-cta')).map(a => a.innerText.replace(/\\s+/g, ' ').trim() + ' → ' + a.href)
              }))
            };
        }""")
        print(json.dumps(cal_facts, ensure_ascii=False, indent=1))
        print("  sheet@844:", await sheet_metrics(page, "calSheet"))
        await page.screenshot(path=str(OUT / "_v3280-cal-390x844.png"))
        # 시트를 다 펼쳐 두 서포트의 버튼까지 한 장에
        await page.add_style_tag(content="#calSheet .lg-sheet{max-height:none !important}")
        await page.wait_for_timeout(500)
        await full_shot(page, "calSheet", OUT / "live-v3280-cal-detail.png", pad=60)

        print("\nerrors:", errors[:10], "count", len(errors))
        await browser.close()


asyncio.run(main())
