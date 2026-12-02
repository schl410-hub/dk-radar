"""v3.27.1 라이브 일치 검사 — 5인 최근 경기 전부: 위쪽 with/vs 배지 ↔ 10인 상세 라벨

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3271_live.py

- 서버(/api/solo)가 그 판에 붙인 매치업(tag.type = with|vs, ally)을 기준값으로 두고,
  화면에서 판을 펼쳐 ① 위쪽 배지 ② 10인 상세의 그 프로 줄 배지가 모두 같은지 봅니다.
- 5인(도란·카나비·쇼메이커·스매쉬·딜라이트) 최근 5판 · 프로 매치업이 있는 판 전부.
- 경기로그 '계정' 줄에 '다른 계정 N ▾' 버튼·목록이 없고 지금 쓰는 계정 1개만 있는지도 함께.
"""
import asyncio
import json
import os
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
TODAY = time.strftime("%Y-%m-%d")
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:400]))


def hide_init():
    keys = ["dk.signal.supPop.hide.showmaker-9th", "dk.signal.supPop.hide.smash-2nd", "dk.signal.votePop.hide"]
    body = "".join(f"try{{localStorage.setItem({json.dumps(k)},{json.dumps(TODAY)});}}catch(e){{}}" for k in keys)
    return "(() => {" + body + "})()"


def live_solo():
    with urllib.request.urlopen(BASE + "/api/solo", timeout=40) as r:
        return json.loads(r.read().decode("utf-8"))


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
        return {}
    try:
        await page.wait_for_function(
            "() => { const b = document.querySelector('.si-item.is-open .si-body'); return b && b.querySelectorAll('.si-prow').length === 10; }",
            timeout=15000)
    except Exception:
        return {}
    await page.wait_for_timeout(300)
    return await page.evaluate("""() => {
        const item = document.querySelector('.si-item.is-open');
        return {
            tags: Array.from(item.querySelectorAll('.si-l1 .mu')).map(e => e.innerText.replace(/\\s+/g, ' ').trim()),
            rows: Array.from(item.querySelectorAll('.si-prow')).map(r => {
                const nm = r.querySelector('.si-nm');
                return { name: nm ? nm.innerText.replace(/\\s+/g, ' ').trim() : '',
                         badges: Array.from(r.querySelectorAll('.si-badge')).map(b => ({ t: b.innerText.trim(), cls: b.className })) };
            })
        };
    }""")


async def main():
    data = live_solo()
    matchups = data.get("matchups") or {}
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
            "() => { const l = document.getElementById('soloList'); return l && l.querySelector('.si-item'); }", timeout=40000)
        await page.wait_for_timeout(1200)
        await page.click('.tab[data-tab="solo"]')
        await page.wait_for_timeout(800)

        total_pros = 0
        for p in data.get("players") or []:
            key = p["key"]
            await page.click(f'#pillsSolo [data-player="{key}"]')
            await page.wait_for_timeout(700)
            acct = await page.evaluate("""() => {
                const h = document.getElementById('soloAcctRow');
                return { text: h ? h.innerText.replace(/\\s+/g, ' ').trim() : '',
                         bad: h ? h.querySelectorAll('.acct-more,.acct-all,[data-acct-all]').length : -1,
                         chips: h ? h.querySelectorAll('.acct-chip').length : -1 };
            }""")
            check(f"{key} 계정 줄 = 지금 계정 1개 · 다른 계정 버튼 없음",
                  acct["bad"] == 0 and acct["chips"] == 1, acct)
            for m in p.get("matches") or []:
                tags = [t for t in (matchups.get(m.get("matchId")) or []) if t.get("type") in ("with", "vs")]
                if not tags:
                    continue
                info = await open_match(page, m.get("t"))
                if not info:
                    check(f"{key} {m.get('d')} {m.get('t')} 판 열기", False, m.get("matchId"))
                    continue
                for t in tags:
                    pro = (t.get("pro") or {})
                    name = pro.get("nameKo") or pro.get("name")
                    want = ("with " if t.get("ally") else "vs ") + name
                    head = [h for h in info.get("tags") or [] if name in h]
                    row = [r for r in info.get("rows") or [] if any(name in b["t"] for b in r["badges"])]
                    badge = row[0]["badges"][0] if row and row[0]["badges"] else None
                    total_pros += 1
                    check(f"{key} {m.get('d')} {m.get('t')} · {name} → {want}",
                          bool(head) and any(want in h for h in head) and bool(badge) and badge["t"] == want
                          and (("is-with" in badge["cls"]) == bool(t.get("ally"))),
                          {"head": info.get("tags"), "row": row})
        await browser.close()

    check("프로 매치업 있는 판 전부 확인(1건 이상)", total_pros >= 4, total_pros)
    check("콘솔 오류 0", errors == [], errors[:5])
    ok = sum(1 for _, passed in results if passed)
    print(f"\n== v3.27.1 live == {ok}/{len(results)} (프로 매치업 {total_pros}건)")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
