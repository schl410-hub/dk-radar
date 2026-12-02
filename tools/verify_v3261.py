"""v3.26.1 검증 — 진입 팝업 순서를 서포트 먼저로: 쇼메이커 9주년(1/2) → 스매쉬 2주년(2/2) → 투표 팝업

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3261.py

확인하는 것
  A) 새 기기 기본 진입 — 서포트 1/2 → 서포트 2/2 → 투표 팝업 → 끝 (서포트가 뜰 때 투표 팝업은 닫혀 있음)
  B) 서포트 둘 다 '오늘 하루 보지 않기' — 서포트 없이 투표 팝업이 바로
  C) 투표 팝업을 '오늘 하루 보지 않기' — 서포트 1/2 → 2/2 만 뜨고 끝 (투표 팝업 없음)
  D) 쇼메이커만 숨김 — 스매쉬(2/2) → 투표 팝업
  E) 홈 카드·캘린더에서 서포트 하나만 열고 닫으면 투표 팝업이 끼어들지 않음
  F) 정적 검사 — package.json 3.26.1 · /api/config 3.26.1 · sw.js 캐시 v41 · app.js 순서 코드
결과물: /workspace/downloads/dk-signal/_v3261-local-*.png
"""
import asyncio
import json
import os
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

PORT = 8793
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env.setdefault("DK_FIXTURE", "none")
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise RuntimeError("server failed: " + out.decode("utf-8", "replace")[:2000])


def static_checks():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    check("package.json version 3.26.1", pkg.get("version") == "3.26.1", pkg.get("version"))
    check("package.json 설명이 v3.26.1 로 시작", str(pkg.get("description", "")).startswith("v3.26.1:"),
          pkg.get("description", "")[:40])
    cfg = (ROOT / "api" / "config.js").read_text(encoding="utf-8")
    check("/api/config VERSION 3.26.1", "const VERSION = '3.26.1';" in cfg)
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    check("sw.js 캐시 버스트 dk-signal-v41", "const CACHE = 'dk-signal-v41';" in sw)
    app = (ROOT / "app.js").read_text(encoding="utf-8")
    check("app.js initEntryPopups — 서포트(nextSupId) 먼저, 없으면 투표(queueVotePop)",
          "function initEntryPopups() {\n    if (nextSupId()) { queueSupportPop(900); return; }\n    queueVotePop(900);\n  }" in app)
    check("app.js 마지막 서포트를 닫으면 queueVotePop(380) 이어짐",
          "if (nextSupId()) queueSupportPop(380);\n      else queueVotePop(380);" in app)
    head, _, tail = app.partition("function closeVotePop()")
    close_body = tail.split("function votePopAllowed")[0]
    check("closeVotePop 은 더 이상 서포트 팝업을 이어 붙이지 않음", "queueSupportPop" not in close_body, close_body[:200])
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check("index.html 주석도 서포트 먼저 순서로", "서포트가 먼저 뜨고, 둘 다 닫으면 진행 중인 투표 팝업이 이어집니다" in html)


def today():
    return time.strftime("%Y-%m-%d")


HIDE_BOTH = ["dk.signal.supPop.hide.showmaker-9th", "dk.signal.supPop.hide.smash-2nd"]


async def state(page):
    return await page.evaluate("""() => {
      const sup = document.getElementById('supPop');
      const vote = document.getElementById('votePop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return {
        sup: !!sup && !sup.hidden,
        vote: !!vote && !vote.hidden,
        title: q('#supPopTitleText'),
        kicker: q('#supPopKicker'),
        voteItems: document.querySelectorAll('#votePopList li').length,
        voteText: (document.getElementById('votePopList') || {}).innerText || '',
      };
    }""")


async def wait_until(page, pred, timeout_s=8.0):
    end = time.time() + timeout_s
    last = None
    while time.time() < end:
        last = await state(page)
        if pred(last):
            return last
        await page.wait_for_timeout(100)
    return last


async def new_page(browser, errors, init_js=None, viewport=None):
    ctx = await browser.new_context(viewport=viewport or {"width": 390, "height": 844}, device_scale_factor=2,
                                    locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
    if init_js:
        await ctx.add_init_script(init_js)
    page = await ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
    return ctx, page


def hide_script(keys):
    body = "".join(f"try{{localStorage.setItem({json.dumps(k)}, {json.dumps(today())});}}catch(e){{}}"
                   for k in keys)
    return "(() => {" + body + "})()"


async def main():
    static_checks()
    server = start_server()
    try:
        async with async_playwright() as p:
            opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none", "--disable-dev-shm-usage"]}
            chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
            if chrome.exists():
                opts["executable_path"] = str(chrome)
            browser = await p.chromium.launch(**opts)
            errors = []

            # ---------- A) 기본 진입 순서
            ctxA, a = await new_page(browser, errors)
            await a.goto(BASE, wait_until="networkidle")
            s1 = await wait_until(a, lambda s: s["sup"] or s["vote"])
            check("A-1 진입 첫 팝업 = 쇼메이커 9주년 서포트(1/2)",
                  s1["sup"] and s1["title"] == "쇼메이커 9주년 서포트" and s1["kicker"] == "FAN SUPPORT · 안내 1 / 2", s1)
            check("A-2 서포트가 떠 있는 동안 투표 팝업은 닫혀 있음", s1["vote"] is False, s1)
            await a.screenshot(path=str(OUT / "_v3261-A1-showmaker.png"))
            await a.click("#supPopDone")
            s2 = await wait_until(a, lambda s: s["sup"] or s["vote"])
            check("A-3 닫으면 스매쉬 2주년 서포트(2/2)",
                  s2["sup"] and s2["title"] == "스매쉬 2주년 서포트" and s2["kicker"] == "FAN SUPPORT · 안내 2 / 2", s2)
            check("A-4 2/2 에서도 투표 팝업은 아직 닫혀 있음", s2["vote"] is False, s2)
            await a.screenshot(path=str(OUT / "_v3261-A2-smash.png"))
            await a.click("#supPopDone")
            s3 = await wait_until(a, lambda s: s["vote"] or s["sup"])
            check("A-5 서포트 둘을 닫으면 투표 팝업이 이어서", s3["vote"] and not s3["sup"], s3)
            check("A-6 투표 팝업 내용 — 진행 중인 투표 1건 이상(스타즈)", s3["voteItems"] >= 1 and "스타즈" in s3["voteText"],
                  {"n": s3["voteItems"], "t": s3["voteText"][:120]})
            await a.screenshot(path=str(OUT / "_v3261-A3-vote.png"))
            await a.click("#votePopDone")
            await a.wait_for_timeout(1200)
            s4 = await state(a)
            check("A-7 투표 팝업까지 닫으면 더 뜨지 않음", s4["sup"] is False and s4["vote"] is False, s4)
            await ctxA.close()

            # ---------- B) 서포트 둘 다 오늘 하루 보지 않기 → 투표 팝업 바로
            ctxB, b = await new_page(browser, errors, hide_script(HIDE_BOTH))
            await b.goto(BASE, wait_until="networkidle")
            sB1 = await wait_until(b, lambda s: s["vote"] or s["sup"])
            check("B-1 서포트를 모두 숨기면 투표 팝업이 바로", sB1["vote"] and not sB1["sup"], sB1)
            await b.wait_for_timeout(1500)
            sB2 = await state(b)
            check("B-2 그 뒤 서포트 팝업이 끼어들지 않음", sB2["sup"] is False and sB2["vote"] is True, sB2)
            await b.screenshot(path=str(OUT / "_v3261-B-vote-only.png"))
            await ctxB.close()

            # ---------- C) 투표 팝업 오늘 하루 보지 않기 → 서포트만
            ctxC, c = await new_page(browser, errors, hide_script(["dk.signal.votePop.hide"]))
            await c.goto(BASE, wait_until="networkidle")
            sC1 = await wait_until(c, lambda s: s["sup"] or s["vote"])
            check("C-1 투표를 숨겨도 서포트 1/2 는 먼저", sC1["sup"] and sC1["title"] == "쇼메이커 9주년 서포트", sC1)
            await c.click("#supPopDone")
            sC2 = await wait_until(c, lambda s: s["sup"] or s["vote"])
            check("C-2 이어서 서포트 2/2", sC2["sup"] and sC2["title"] == "스매쉬 2주년 서포트", sC2)
            await c.click("#supPopDone")
            await c.wait_for_timeout(1500)
            sC3 = await state(c)
            check("C-3 투표를 숨겼으면 서포트만 뜨고 끝", sC3["sup"] is False and sC3["vote"] is False, sC3)
            await ctxC.close()

            # ---------- D) 쇼메이커만 숨김 → 스매쉬 → 투표
            ctxD, d = await new_page(browser, errors, hide_script(["dk.signal.supPop.hide.showmaker-9th"]))
            await d.goto(BASE, wait_until="networkidle")
            sD1 = await wait_until(d, lambda s: s["sup"] or s["vote"])
            check("D-1 숨긴 쇼메이커는 건너뛰고 스매쉬(2/2)부터",
                  sD1["sup"] and sD1["title"] == "스매쉬 2주년 서포트" and sD1["kicker"] == "FAN SUPPORT · 안내 2 / 2", sD1)
            await d.click("#supPopDone")
            sD2 = await wait_until(d, lambda s: s["vote"] or s["sup"])
            check("D-2 스매쉬를 닫으면 투표 팝업", sD2["vote"] and not sD2["sup"], sD2)
            await ctxD.close()

            # ---------- E) 홈 카드에서 하나만 열기 — 투표 팝업이 끼어들지 않음
            ctxE, e = await new_page(browser, errors, hide_script(HIDE_BOTH))
            await e.goto(BASE, wait_until="networkidle")
            await wait_until(e, lambda s: s["vote"])
            await e.click("#votePopDone")
            await e.wait_for_timeout(600)
            await e.evaluate("() => { const c = document.querySelector('#homeSched .hm-ev.is-support'); c && c.scrollIntoView({ block: 'center' }); }")
            await e.wait_for_timeout(400)
            await e.click('#homeSched .sup-row[data-sup-open="smash-2nd"]')
            sE1 = await wait_until(e, lambda s: s["sup"])
            check("E-1 홈 카드 줄 → 그 서포트 단독 팝업", sE1["sup"] and sE1["title"] == "스매쉬 2주년 서포트", sE1)
            await e.click("#supPopDone")
            await e.wait_for_timeout(1500)
            sE2 = await state(e)
            check("E-2 홈에서 하나만 열고 닫으면 투표 팝업이 끼어들지 않음",
                  sE2["sup"] is False and sE2["vote"] is False, sE2)
            await ctxE.close()

            # ---------- F) 모바일 360 · PC 1440 에서 순서 그대로
            for label, vp in (("360", {"width": 360, "height": 800}), ("1440", {"width": 1440, "height": 900})):
                ctxF, f = await new_page(browser, errors, viewport=vp)
                await f.goto(BASE, wait_until="networkidle")
                t1 = await wait_until(f, lambda s: s["sup"] or s["vote"])
                await f.click("#supPopDone")
                t2 = await wait_until(f, lambda s: s["sup"] or s["vote"])
                await f.click("#supPopDone")
                t3 = await wait_until(f, lambda s: s["vote"] or s["sup"])
                check(f"[{label}px] 서포트 1/2 → 2/2 → 투표 팝업 순서",
                      t1["title"] == "쇼메이커 9주년 서포트" and t2["title"] == "스매쉬 2주년 서포트"
                      and t3["vote"] and not t3["sup"], [t1["title"], t2["title"], t3["vote"]])
                ovf = await f.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                check(f"[{label}px] 가로 넘침 없음", ovf <= 1, ovf)
                await f.screenshot(path=str(OUT / f"_v3261-F-{label}-vote.png"))
                await ctxF.close()

            check("콘솔·페이지 에러 0", len(errors) == 0, errors[:5])
            await browser.close()
    finally:
        server.terminate()

    print("\n=== 결과:", sum(1 for _, ok in results if ok), "/", len(results), "통과")
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
    return 0 if not fails else 1


raise SystemExit(asyncio.run(main()))
