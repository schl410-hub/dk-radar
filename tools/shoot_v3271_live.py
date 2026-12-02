"""v3.27.1 라이브 확인 — dk-signal.vercel.app 10인 상세 with/vs · 경기로그 계정 줄

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/shoot_v3271_live.py

- 진입 팝업은 이 브라우저에서만 '오늘 하루 보지 않기'로 미리 꺼 둡니다(서버 집계에 테스트 클릭이 섞이지 않게).
- 결과: /workspace/downloads/dk-signal/live-v3271-fix.png (도란 암베사 — with 커즈)
        live-v3271-fix-smash.png (스매쉬 베인 — with 리헨즈)
        live-v3271-fix-vs.png (쇼메이커 애니비아 — vs 기인 · with 쵸비)
"""
import asyncio
import json
import os
import pathlib
import time

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
TODAY = time.strftime("%Y-%m-%d")


def hide_init():
    keys = ["dk.signal.supPop.hide.showmaker-9th", "dk.signal.supPop.hide.smash-2nd", "dk.signal.votePop.hide"]
    body = "".join(f"try{{localStorage.setItem({json.dumps(k)},{json.dumps(TODAY)});}}catch(e){{}}" for k in keys)
    return "(() => {" + body + "})()"


async def select_player(page, key):
    await page.click(f'#pillsSolo [data-player="{key}"]')
    await page.wait_for_timeout(700)


async def open_match(page, hhmm):
    found = await page.evaluate("""(t) => {
        const items = Array.from(document.querySelectorAll('#soloList .si-item'));
        const it = items.filter(el => { const h = el.querySelector('.si-head'); return h && h.innerText.indexOf(t) > -1; })[0];
        if (!it) return '';
        const head = it.querySelector('.si-head');
        if (!it.classList.contains('is-open')) head.click();
        return head.innerText.replace(/\\s+/g, ' ').trim();
    }""", hhmm)
    if not found:
        return "", {}
    try:
        await page.wait_for_function(
            "() => { const b = document.querySelector('.si-item.is-open .si-body'); return b && b.querySelectorAll('.si-prow').length === 10; }",
            timeout=15000)
    except Exception:
        return found, {}
    await page.wait_for_timeout(400)
    info = await page.evaluate("""() => {
        const item = document.querySelector('.si-item.is-open');
        const tags = Array.from(item.querySelectorAll('.si-l1 .mu')).map(e => e.innerText.trim());
        const rows = Array.from(item.querySelectorAll('.si-prow')).map(r => {
            const nm = r.querySelector('.si-nm');
            return { name: nm ? nm.innerText.replace(/\\s+/g, ' ').trim() : '',
                     badges: Array.from(r.querySelectorAll('.si-badge')).map(b => b.innerText.trim()) };
        });
        return { tags, rows };
    }""")
    await page.evaluate("""() => { const it = document.querySelector('.si-item.is-open'); if (it) it.scrollIntoView({block: 'start'}); }""")
    await page.wait_for_timeout(400)
    return found, info


def pro_rows(info):
    return [r for r in info.get("rows") or [] if any(b.startswith(("with ", "vs ")) for b in r["badges"])]


async def main():
    errors = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script(hide_init())
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await page.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_function(
            "() => { const l = document.getElementById('soloList'); return l && l.querySelector('.si-item'); }",
            timeout=40000)
        await page.wait_for_timeout(1200)

        await page.click('.tab[data-tab="solo"]')
        await page.wait_for_timeout(800)

        # 계정 줄: 다른 계정 버튼·목록이 없어야 합니다.
        acct = {}
        for key in ("doran", "kanavi", "showmaker", "smash", "delight"):
            await select_player(page, key)
            acct[key] = await page.evaluate("""() => {
                const host = document.getElementById('soloAcctRow');
                return { text: host ? host.innerText.replace(/\\s+/g, ' ').trim() : '',
                         more: host ? host.querySelectorAll('.acct-more, .acct-all, [data-acct-all]').length : -1,
                         chips: host ? host.querySelectorAll('.acct-chip').length : -1 };
            }""")
        print("acct:", json.dumps(acct, ensure_ascii=False))

        shots = []
        # ① 도란 암베사 (12.02 23:34) — with 커즈
        await select_player(page, "doran")
        head, d = await open_match(page, "23:34")
        print("doran:", head, json.dumps(d.get("tags"), ensure_ascii=False), json.dumps(pro_rows(d), ensure_ascii=False))
        if head:
            await page.screenshot(path=str(OUT / "live-v3271-fix-page.png"))
            # 판 카드 하나만 — 위쪽 🤝 with 커즈 배지와 10인 상세 커즈 줄이 한 장에 보이게.
            # 카드가 화면보다 길어서, 캡처 동안만 세로를 늘립니다.
            await page.set_viewport_size({"width": 390, "height": 1700})
            await page.wait_for_timeout(700)
            await page.evaluate("() => { const it = document.querySelector('.si-item.is-open'); if (it) it.scrollIntoView({block: 'start'}); }")
            await page.wait_for_timeout(400)
            await page.locator('.si-item.is-open').screenshot(path=str(OUT / "live-v3271-fix.png"))
            await page.set_viewport_size({"width": 390, "height": 844})
            await page.wait_for_timeout(400)
            await page.locator('#soloInlineCard').screenshot(path=str(OUT / "live-v3271-fix-acct.png"))
            shots += ["live-v3271-fix.png", "live-v3271-fix-page.png", "live-v3271-fix-acct.png"]

        # ② 스매쉬 베인 (12.03 03:45) — with 리헨즈
        await select_player(page, "smash")
        head2 = None
        for t in ("03:45", "03:16", "02:38", "04:20"):
            head2, d2 = await open_match(page, t)
            if head2 and pro_rows(d2):
                break
        print("smash:", head2, json.dumps(pro_rows(d2 if head2 else {}), ensure_ascii=False))
        if head2:
            await page.screenshot(path=str(OUT / "live-v3271-fix-smash.png"))
            shots.append("live-v3271-fix-smash.png")

        # ③ 쇼메이커 애니비아 (10.15 02:29) — vs 기인 · with 쵸비
        await select_player(page, "showmaker")
        head3, d3 = await open_match(page, "02:29")
        print("showmaker:", head3, json.dumps(pro_rows(d3), ensure_ascii=False))
        if head3:
            await page.screenshot(path=str(OUT / "live-v3271-fix-vs.png"))
            shots.append("live-v3271-fix-vs.png")

        print("shots:", shots)
        print("errors:", errors[:5])
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
