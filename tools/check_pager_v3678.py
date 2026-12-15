#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.8 전적·기록 솔로랭크 페이지 넘김 — 로컬 검증

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_pager_v3678.py

로컬 dev 서버(DK_SOLO_FIXTURE=1, 8798)를 띄우고 /api/solo?player= 응답만 30판짜리로 갈아
페이지 넘김을 검증합니다. 스크린샷은 downloads/dk-signal/v3678/ 에 남깁니다.
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3678")
NODE = "/workspace/.cache/node/node-v20.18.0-linux-x64/bin/node"
PORT = 8798
BASE = "http://127.0.0.1:%d" % PORT
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:200]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:400]) if detail else ""))


# ---- 30판짜리 가짜 응답 만들기 (실제 fixture 5판을 복제해 시각·결과만 바꿉니다) ----
def build_pages():
    src = json.loads((ROOT / "tools/fixtures/solo-live.json").read_text(encoding="utf-8"))
    base = []
    for pl in src.get("players", []):
        if pl.get("key") == "doran":
            base = pl.get("matches") or []
    if not base:
        base = (src.get("matches") or [])[:5]
    rows = []
    for i in range(30):
        m = dict(base[i % len(base)])
        m["matchId"] = "KR_TEST%06d" % i
        m["ts"] = 1797263706522 - i * 3600 * 1000
        m["win"] = (i % 3) != 0
        m["d"] = "12.%02d." % (15 - (i // 8))
        m["t"] = "%02d:%02d" % (23 - (i % 24), (i * 7) % 60)
        m["dur"] = "%d:%02d" % (24 + (i % 9), (i * 13) % 60)
        rows.append(m)
    return rows


PAGES = build_pages()
# 60판짜리 목록 — '다음'이 직접 더 받는 경우를 끝까지 걷기 위한 사본
PAGES60 = PAGES + [dict(m, matchId="KR_TEST1%05d" % i, ts=(m["ts"] - 40 * 3600 * 1000))
                   for i, m in enumerate(PAGES[:30])]
PAGES60.sort(key=lambda m: -m["ts"])

DISMISS = """
() => {
  ['supPop', 'votePop', 'upPop', 'entryPop'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
}
"""


async def settle(page, ms=2200):
    await page.wait_for_timeout(ms)
    for _ in range(4):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env["PATH"] = "/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + env.get("PATH", "")
    env.update({"DK_ALLOW_MEMORY_STORE": "1", "DK_E2E_TRANSLATE": "1", "DK_FIXTURE": "next",
                "DK_SOLO_FIXTURE": "1", "PORT": str(PORT), "DK_SEED": "1"})
    log = open("/tmp/dev%d.log" % PORT, "wb")
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env, stdout=log, stderr=log)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                await asyncio.sleep(0.4)

        async with async_playwright() as pw:
            browser = await pw.chromium.launch()
            ctx = await browser.new_context(viewport={"width": 360, "height": 640},
                                            device_scale_factor=2, is_mobile=True, has_touch=True)
            page = await ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))

            async def route_solo(route):
                """player 파라미터가 있는 '더 받기' 요청만 30판 중에서 잘라 돌려줍니다."""
                u = route.request.url
                m = re.search(r"start=(\d+)&count=(\d+)", u)
                start, count = (int(m.group(1)), int(m.group(2))) if m else (0, 5)
                body = {"ok": True, "source": "riot", "player": "doran", "start": start, "count": count,
                        "accounts": [], "matches": PAGES[start:start + count],
                        "hasMore": start + count < len(PAGES)}
                await route.fulfill(status=200, content_type="application/json",
                                    body=json.dumps(body, ensure_ascii=False))

            await page.route("**/api/solo?player=*", route_solo)

            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await page.evaluate("""() => { try {
                localStorage.clear();
                localStorage.setItem('dk.signal.votePop.hide', new Date().toISOString().slice(0,10));
                localStorage.setItem('dk.signal.lang', 'ko');
                localStorage.setItem('dk.signal.base', 'black');
            } catch (e) {} }""")
            await page.goto(BASE + "/?tab=solo", wait_until="load")
            await page.wait_for_selector("#soloList .si-item", timeout=30000)
            await settle(page)

            state = await page.evaluate("""() => {
              const items = [...document.querySelectorAll('#soloList .si-item')];
              const pager = document.querySelector('#soloPager');
              return {
                items: items.length,
                pagerHidden: pager ? pager.hidden : null,
                status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
                nums: [...document.querySelectorAll('#soloPager .si-pg-num')].map(b => b.textContent),
                numsShown: (() => { const n = document.querySelector('#soloPager .si-pg-nums'); return n ? getComputedStyle(n).display !== 'none' : false; })(),
                current: [...document.querySelectorAll('#soloPager .si-pg-num.is-on')].map(b => b.textContent),
                prevDisabled: (document.querySelector('#soloPager [data-si-page="prev"]') || {}).disabled,
                nextDisabled: (document.querySelector('#soloPager [data-si-page="next"]') || {}).disabled,
                moreBtn: !!document.querySelector('#soloMoreBtn'),
                overflowX: pager ? pager.scrollWidth - pager.clientWidth : 0,
                pagerBox: pager ? (b => ({x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height)}))(pager.getBoundingClientRect()) : null,
                openCards: document.querySelectorAll('#soloList .si-item.is-open').length,
                replayBars: document.querySelectorAll('#soloList .si-replay-bar').length
              };
            }""")
            check("로컬 · 1페이지 10판", state["items"] == 10, state)
            check("로컬 · '더 보기' 버튼 제거", state["moreBtn"] is False)
            check("로컬 · 페이지 바 표시", state["pagerHidden"] is False, state["pagerHidden"])
            check("로컬 · 모바일에서 번호 숨김(‹ 1 / N ›)", state["numsShown"] is False, state["numsShown"])
            check("로컬 · 현재/전체 표시", re.match(r"^1 / \d+\+?$", state["status"] or "") is not None, state["status"])
            check("로컬 · 1페이지에서 이전 비활성", state["prevDisabled"] is True)
            check("로컬 · 360px 가로 넘침 없음", state["overflowX"] <= 0, state["overflowX"])
            await page.screenshot(path=str(OUT / "local-mobile-p1.png"), full_page=False)

            # 2페이지로
            first_p1 = await page.evaluate("() => document.querySelector('#soloList .si-item .si-res + .si-champ-sm') ? document.querySelector('#soloList .si-item').innerText : ''")
            await page.evaluate("() => window.scrollTo(0, 1200)")
            await page.wait_for_timeout(300)
            before_y = await page.evaluate("() => window.scrollY")
            await page.click('#soloPager [data-si-page="next"]')
            await page.wait_for_timeout(1200)
            s2 = await page.evaluate("""() => ({
              status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
              items: document.querySelectorAll('#soloList .si-item').length,
              first: (document.querySelector('#soloList .si-item') || {}).innerText || '',
              y: Math.round(window.scrollY),
              openCards: document.querySelectorAll('#soloList .si-item.is-open').length,
              listTop: Math.round(document.querySelector('#soloList').getBoundingClientRect().top),
              maxScroll: document.scrollingElement.scrollHeight - window.innerHeight,
              prevDisabled: (document.querySelector('#soloPager [data-si-page="prev"]') || {}).disabled
            })""")
            check("로컬 · 2페이지로 이동", s2["status"].startswith("2 /"), s2["status"])
            check("로컬 · 2페이지도 10판", s2["items"] == 10, s2["items"])
            check("로컬 · 페이지마다 다른 판", s2["first"] != first_p1)
            check("로컬 · 페이지 전환 시 목록 상단으로 스크롤",
                  (0 <= s2["listTop"] <= 120) or s2["y"] >= s2["maxScroll"] - 2,
                  (before_y, s2["y"], s2["listTop"], s2["maxScroll"]))
            check("로컬 · 페이지 전환 시 펼침 접힘", s2["openCards"] == 0, s2["openCards"])
            check("로컬 · 2페이지에서 이전 활성", s2["prevDisabled"] is False)
            await page.screenshot(path=str(OUT / "local-mobile-p2.png"))

            # 이전으로
            await page.click('#soloPager [data-si-page="prev"]')
            await page.wait_for_timeout(900)
            s3 = await page.evaluate("() => (document.querySelector('#soloPager .si-pg-status') || {}).textContent || ''")
            check("로컬 · 1페이지로 복귀", s3.startswith("1 /"), s3)

            # 카드 펼치기(10명 상세) + 리플레이 바 보존
            await page.click("#soloList .si-item .si-head")
            await page.wait_for_timeout(1600)
            s4 = await page.evaluate("""() => ({
              open: document.querySelectorAll('#soloList .si-item.is-open').length,
              rows: document.querySelectorAll('#soloList .si-item.is-open .si-prow').length,
              replay: document.querySelectorAll('#soloList .si-item.has-replay').length,
              bars: document.querySelectorAll('#soloList .si-replay-bar').length
            })""")
            check("로컬 · 카드 펼침 = 10명 상세", s4["open"] == 1 and s4["rows"] >= 10, s4)
            # 로컬 fixture 판에는 리플레이 색인이 없습니다 — 실데이터는 라이브 검증에서 확인합니다.
            check("로컬 · 리플레이 바 코드 경로 보존(static)",
                  "siReplayBarHTML(m)" in (ROOT / "app.js").read_text(encoding="utf-8"), s4)
            await page.screenshot(path=str(OUT / "local-mobile-open.png"))

            # 선수 전환 → 1페이지
            await page.click('#soloPager [data-si-page="next"]')
            await page.wait_for_timeout(900)
            await page.click('#pillsSolo .pill:nth-child(2)')
            await page.wait_for_timeout(2500)
            s5 = await page.evaluate("""() => ({
              status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
              hidden: document.querySelector('#soloPager').hidden,
              items: document.querySelectorAll('#soloList .si-item').length
            })""")
            check("로컬 · 선수 전환 시 1페이지 복귀", s5["status"].startswith("1 /") or s5["hidden"], s5)

            # 필터(승리) → 1페이지 · 페이지 바 없으면 숨김
            await page.click('#pillsSolo .pill:nth-child(1)')
            await page.wait_for_timeout(1500)
            await page.click('#filterRow [data-filter="win"]')
            await page.wait_for_timeout(1200)
            s6 = await page.evaluate("""() => ({
              status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
              items: document.querySelectorAll('#soloList .si-item').length,
              allWin: [...document.querySelectorAll('#soloList .si-item .si-res')].every(e => e.classList.contains('win'))
            })""")
            check("로컬 · 승리 필터 → 1페이지", s6["status"].startswith("1 /") or s6["status"] == "", s6)
            check("로컬 · 승리 필터 결과만", s6["allWin"] is True, s6)
            await page.click('#filterRow [data-filter="all"]')
            await page.wait_for_timeout(800)

            check("로컬 · JS 오류 없음", not errors, errors[:3])

            # ---- '다음'이 직접 판을 더 받는 경우(로딩 표시·실패 시 페이지 유지) ----
            # 서버가 한 번에 5판씩만 준다고 가정하면 자동 채우기 예산(4묶음)이 바닥나
            # 마지막에 '다음' 클릭이 곧 API 호출이 됩니다.
            ctx3 = await browser.new_context(viewport={"width": 360, "height": 640}, is_mobile=True, has_touch=True)
            p3 = await ctx3.new_page()
            p3.on("pageerror", lambda e: errors.append(str(e)))

            async def route5(route):
                u = route.request.url
                m = re.search(r"start=(\d+)&count=(\d+)", u)
                start = int(m.group(1)) if m else 0
                if start >= 15:
                    await asyncio.sleep(1.6)
                await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                    "ok": True, "source": "riot", "player": "doran", "start": start, "count": 5,
                    "accounts": [], "matches": PAGES60[start:start + 5],
                    "hasMore": start + 5 < len(PAGES60)}, ensure_ascii=False))

            await p3.route("**/api/solo?player=*", route5)
            await p3.goto(BASE + "/", wait_until="domcontentloaded")
            await p3.evaluate("""() => { try {
                localStorage.clear();
                localStorage.setItem('dk.signal.votePop.hide', new Date().toISOString().slice(0,10));
                localStorage.setItem('dk.signal.lang','ko'); localStorage.setItem('dk.signal.base','black');
            } catch (e) {} }""")
            await p3.goto(BASE + "/?tab=solo", wait_until="load")
            await p3.wait_for_selector("#soloList .si-item", timeout=30000)
            await settle(p3)
            async def idle(timeout=15000):
                await p3.wait_for_function(
                    "() => { const p = document.querySelector('#soloPager'); return p && p.getAttribute('aria-busy') === 'false'; }",
                    timeout=timeout)

            walked, busy_seen = [], False
            for _ in range(4):
                await idle()
                walked.append(await p3.evaluate("() => (document.querySelector('#soloPager .si-pg-status') || {}).textContent || ''"))
                disabled = await p3.evaluate("() => (document.querySelector('#soloPager [data-si-page=\"next\"]') || {}).disabled")
                if disabled:
                    break
                await p3.click('#soloPager [data-si-page="next"]')
                try:
                    await p3.wait_for_function(
                        "() => { const p = document.querySelector('#soloPager'); return p && p.getAttribute('aria-busy') === 'true'; }",
                        timeout=1500)
                    busy_seen = True
                except Exception:
                    pass
            await idle()
            walked.append(await p3.evaluate("() => (document.querySelector('#soloPager .si-pg-status') || {}).textContent || ''"))
            page_items = await p3.evaluate("() => document.querySelectorAll('#soloList .si-item').length")
            check("로컬 · '다음'이 직접 더 받을 때 '불러오는 중' 표시", busy_seen, walked)
            check("로컬 · 3페이지 이상 넘어감", any(w.startswith("3") or w.startswith("4") for w in walked), walked)
            check("로컬 · 페이지마다 10판", page_items == 10, page_items)

            # 실패하면 페이지 유지 + 오류 문구 + 다시 시도 가능
            async def fail5(route):
                await route.fulfill(status=500, content_type="application/json", body='{"ok":false,"error":"test"}')
            await p3.unroute("**/api/solo?player=*")
            await p3.route("**/api/solo?player=*", fail5)
            await idle()
            before_fail = await p3.evaluate("() => (document.querySelector('#soloPager .si-pg-status') || {}).textContent || ''")
            nd = await p3.evaluate("() => (document.querySelector('#soloPager [data-si-page=\"next\"]') || {}).disabled")
            if nd is False:
                await p3.click('#soloPager [data-si-page="next"]')
                await p3.wait_for_timeout(1600)
            fail3 = await p3.evaluate("""() => ({
              status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
              err: document.querySelector('#soloMoreErr') ? (document.querySelector('#soloMoreErr').hidden === false ? document.querySelector('#soloMoreErr').textContent : '') : '',
              errHidden: document.querySelector('#soloMoreErr') ? document.querySelector('#soloMoreErr').hidden : null,
              nextDisabled: (document.querySelector('#soloPager [data-si-page="next"]') || {}).disabled
            })""")
            check("로컬 · 받기 실패해도 페이지 유지", fail3["status"] == before_fail and nd is False, (before_fail, fail3, nd))
            check("로컬 · 받기 실패 문구 표시", fail3["errHidden"] is False and bool(fail3["err"]), fail3)
            check("로컬 · 실패 뒤 다시 시도 가능(다음 활성)", fail3["nextDisabled"] is False, fail3)
            await ctx3.close()

            # ---- 라이트 테마 대비 ----
            await page.evaluate("() => { localStorage.setItem('dk.signal.base','white'); location.reload(); }")
            await page.wait_for_selector("#soloList .si-item", timeout=30000)
            await settle(page)
            light = await page.evaluate("""() => {
              const on = document.querySelector('#soloPager .si-pg-num.is-on');
              const st = document.querySelector('#soloPager .si-pg-status');
              const ar = document.querySelector('#soloPager .si-pg-arrow');
              const g = (el, p) => el ? getComputedStyle(el)[p] : '';
              return { onColor: g(on, 'color'), onBg: g(on, 'backgroundColor'),
                       stColor: g(st, 'color'), arColor: g(ar, 'color'), arBg: g(ar, 'backgroundColor'),
                       pagerBg: g(document.querySelector('#soloPager'), 'backgroundColor') };
            }""")
            check("라이트 · 페이지 바 색 적용", bool(light["stColor"]), light)
            await page.screenshot(path=str(OUT / "local-light-mobile.png"))
            await page.evaluate("() => { localStorage.setItem('dk.signal.base','black'); }")

            # ---- 10개국어 ----
            for lang in LANGS:
                await page.evaluate("(l) => { localStorage.setItem('dk.signal.lang', l); location.reload(); }", lang)
                try:
                    await page.wait_for_selector("#soloList .si-item", timeout=30000)
                except Exception:
                    check("번역 · " + lang, False, "카드 없음")
                    continue
                await settle(page, 1500)
                tr = await page.evaluate("""() => ({
                  prev: (document.querySelector('#soloPager [data-si-page="prev"]')||{}).getAttribute ? document.querySelector('#soloPager [data-si-page="prev"]').getAttribute('aria-label') : '',
                  next: (document.querySelector('#soloPager [data-si-page="next"]')||{}).getAttribute ? document.querySelector('#soloPager [data-si-page="next"]').getAttribute('aria-label') : '',
                  nav: document.querySelector('#soloPager').getAttribute('aria-label'),
                  status: (document.querySelector('#soloPager .si-pg-status')||{}).textContent || '',
                  statusAria: document.querySelector('#soloPager .si-pg-status') ? document.querySelector('#soloPager .si-pg-status').getAttribute('aria-label') : '',
                  overflow: (() => { const p = document.querySelector('#soloPager'); return p.scrollWidth - p.clientWidth; })()
                })""")
                txt = " ".join([tr["prev"] or "", tr["next"] or "", tr["nav"] or "", tr["statusAria"] or ""])
                ok = bool(tr["prev"]) and bool(tr["next"]) and bool(tr["statusAria"]) and tr["statusAria"].find("{a}") == -1
                if lang != "ko":
                    ok = ok and not HANGUL.search(txt)
                ok = ok and tr["overflow"] <= 0
                check("번역 · " + lang, ok, {k: tr[k] for k in ("prev", "next", "nav", "statusAria", "overflow")})

            # ---- 데스크톱 1280 ----
            ctx2 = await browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
            p2 = await ctx2.new_page()
            p2.on("pageerror", lambda e: errors.append(str(e)))
            await p2.route("**/api/solo?player=*", route_solo)
            await p2.goto(BASE + "/", wait_until="domcontentloaded")
            await p2.evaluate("""() => { try {
                localStorage.setItem('dk.signal.votePop.hide', new Date().toISOString().slice(0,10));
                localStorage.setItem('dk.signal.lang', 'ko'); localStorage.setItem('dk.signal.base','black');
            } catch (e) {} }""")
            await p2.goto(BASE + "/?tab=solo", wait_until="load")
            await p2.wait_for_selector("#soloList .si-item", timeout=30000)
            await settle(p2)
            d = await p2.evaluate("""() => {
              const pager = document.querySelector('#soloPager');
              const nums = [...document.querySelectorAll('#soloPager .si-pg-num')].map(b => b.textContent);
              const on = document.querySelector('#soloPager .si-pg-num.is-on');
              const cur = on ? on.closest('.si-pg-num').getAttribute('aria-current') : null;
              return { nums, cur, status: (document.querySelector('#soloPager .si-pg-status')||{}).textContent||'',
                       overflow: pager.scrollWidth - pager.clientWidth,
                       w: Math.round(pager.getBoundingClientRect().width) };
            }""")
            check("PC · 번호형 페이지 바", len(d["nums"]) >= 2 and d["nums"][0] == "1", d["nums"])
            check("PC · 현재 페이지 aria-current", d["cur"] == "page", d["cur"])
            check("PC · 가로 넘침 없음", d["overflow"] <= 0, d)
            await p2.screenshot(path=str(OUT / "local-pc-p1.png"))
            # 번호 클릭으로 2페이지
            await p2.click('#soloPager .si-pg-num:nth-of-type(2)')
            await p2.wait_for_timeout(1200)
            d2 = await p2.evaluate("() => ({ status: (document.querySelector('#soloPager .si-pg-status')||{}).textContent||'', items: document.querySelectorAll('#soloList .si-item').length })")
            check("PC · 번호 클릭으로 페이지 이동", d2["status"].startswith("2 /"), d2)
            await p2.screenshot(path=str(OUT / "local-pc-p2.png"))
            await ctx2.close()

            await browser.close()

        summary = {"passed": passed, "failed": failed}
        (OUT / "check-local.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        print("\n== %d passed, %d failed ==" % (passed, len(failed)))
        if failed:
            print("FAILED: " + ", ".join(failed))
    finally:
        srv.terminate()


if __name__ == "__main__":
    asyncio.run(main())
