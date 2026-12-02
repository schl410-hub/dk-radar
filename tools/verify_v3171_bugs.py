"""딮기 시그널 v3.17.1 버그 검증 — ① 5인 라이브&공지 🔔 즉시 ON/OFF ② 요약 카드(탭 없이 최근 경기 카드 하나, v3.22.1)

  python3 tools/verify_v3171_bugs.py

- dev_server(8771)를 띄우고 모바일 390×844 · PC 1440×900 에서 확인합니다.
- 확인 항목
  1) `5인 라이브 & 공지` 보드의 스매쉬·딜라이트 종 버튼: 클릭 즉시 `is-off` 클래스와
     `aria-checked` 가 함께 토글되고, 한 번 더 누르면 원래대로 돌아온다.
  2) 오늘 공식 경기가 없는 날(`DK_FIXTURE=none`, v3.22.1): `오늘 요약 카드` 를 열면 카드 종류 탭이
     없고 바로 최근 경기 결과 카드(세트 버튼)가 그려진다.
  3) 오늘 공식 경기가 있는 날(경기 응답을 브라우저에서 바꿔 넣음): 탭 없이 오늘 경기 카드가 바로 그려진다.
- 스크린샷: /workspace/downloads/dk-signal-v3/v3171-*.png
"""
import asyncio
import json
import os

# 이 환경의 chromium 은 libnspr4 등 시스템 라이브러리를 /workspace/.libs 에서 읽습니다.
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8771
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal-v3")

results = []


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env["DK_FIXTURE"] = "none"
    env["DK_MATCH_FIXTURE"] = "1"
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(120):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise SystemExit("dev server did not start: " + out.decode(errors="replace")[:800])


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def launch(p):
    chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
    opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                     "--disable-dev-shm-usage", "--disable-gpu",
                     "--disable-features=Translate,BackForwardCache"]}
    if chrome.exists():
        opts["executable_path"] = str(chrome)
    return await p.chromium.launch(**opts)


async def prep_ctx(browser, width, height, today_match=False):
    ctx = await browser.new_context(viewport={"width": width, "height": height},
                                    device_scale_factor=2, locale="ko-KR",
                                    color_scheme="dark")
    await ctx.add_init_script("""
      try {
        var d = new Date();
        var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        localStorage.setItem('dk.signal.votePop.hide', t);
        localStorage.setItem('dk.signal.supPop.hide', t);   /* v3.17.1: 쇼메이커 9주년 서포트 안내 팝업 */
      } catch (e) {}
    """)
    if today_match:
        body = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/official?lang=ko").read())
        recent = body.get("recent") or []
        src = json.loads(json.dumps(recent[0]))
        src["id"] = "999999999999999999"
        d = time.gmtime(time.time() + 9 * 3600)   # KST 오늘
        today = time.strftime("%Y-%m-%d", d)
        src["startIso"] = today + "T18:00:00+09:00"
        src["state"] = "completed"
        body["recent"] = [src] + recent

        async def handler(route):
            await route.fulfill(status=200, content_type="application/json; charset=utf-8",
                                body=json.dumps(body))
        await ctx.route("**/api/official**", handler)
        ctx._today_id = "999999999999999999"
    return ctx


async def page_errors(ctx):
    page = await ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text)
            if m.type == "error" and "compute-pressure" not in m.text else None)
    return page, errs


async def bell_state(page, key):
    return await page.evaluate("""(k) => {
      var b = document.querySelector('#statusGrid [data-solo-toggle="' + k + '"]');
      if (!b) return null;
      return { off: b.classList.contains('is-off'), aria: b.getAttribute('aria-checked'),
               cls: b.className };
    }""", key)


async def sum_state(page):
    return await page.evaluate("""() => {
      var wrap = document.getElementById('scSrc');
      function st(sel) {
        var b = document.querySelector('#scSrc [data-sc-src="' + sel + '"]');
        return b ? { on: b.classList.contains('is-on'), aria: b.getAttribute('aria-pressed') } : null;
      }
      var sets = document.getElementById('scSets');
      var pom = document.getElementById('scPom');
      var img = document.getElementById('scImg');
      return {
        visible: wrap && !wrap.hidden,
        match: st('match'), daily: st('daily'),
        setsShown: sets ? !sets.hidden && sets.getBoundingClientRect().height > 0 : false,
        setCount: sets ? sets.querySelectorAll('[data-sc-set]').length : 0,
        pomShown: pom ? !pom.hidden : false,
        imgW: img ? img.naturalWidth : 0,
        imgHidden: img ? img.hidden : true,
        imgSrc: img && img.src ? img.src.length : 0,
        setsHostCls: sets ? sets.className : '',
        note: (document.getElementById('scNote') || {}).textContent || ''
      };
    }""")


async def run_suite(browser, width, height, tag, today_match=False):
    ctx = await prep_ctx(browser, width, height, today_match)
    page, errs = await page_errors(ctx)
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(1200)

    # ---------- ① 5인 라이브 & 공지 종 버튼 ----------
    for key, label in (("smash", "스매쉬"), ("delight", "딜라이트")):
        before = await bell_state(page, key)
        check(f"{tag} ①{label} 종 버튼 존재", before is not None, before)
        if not before:
            continue
        await page.click(f'#statusGrid [data-solo-toggle="{key}"]')
        await page.wait_for_timeout(120)
        after = await bell_state(page, key)
        check(f"{tag} ①{label} 클릭 즉시 is-off 토글", after and after["off"] != before["off"],
              f'{before} -> {after}')
        check(f"{tag} ①{label} aria-checked 토글", after and after["aria"] != before["aria"],
              f'{before and before["aria"]} -> {after and after["aria"]}')
        await page.click(f'#statusGrid [data-solo-toggle="{key}"]')
        await page.wait_for_timeout(120)
        back = await bell_state(page, key)
        check(f"{tag} ①{label} 한 번 더 누르면 원래대로", back and back["off"] == before["off"]
              and back["aria"] == before["aria"], f'{before} -> {back}')

    # 알림 시트 · MY PICK 배너의 종도 같은 값으로 움직이는지 (현재 선수 = 도란)
    solo_ls = await page.evaluate("() => localStorage.getItem('dk.signal.solo.notify')")
    pick_off = await page.evaluate("""() => {
      var b = document.querySelector('#pickBanner [data-solo-toggle]');
      return b ? b.classList.contains('is-off') : null;
    }""")
    board_off = await bell_state(page, "doran")
    check(f"{tag} ①보드·MY PICK 종 상태 일치", pick_off is not None and pick_off == board_off["off"],
          f'pick={pick_off} board={board_off["off"]} ls={solo_ls}')

    # 보드에서 현재 선수(도란) 종을 누르면 MY PICK 배너 종도 같이 바뀐다
    await page.click('#statusGrid [data-solo-toggle="doran"]')
    await page.wait_for_timeout(150)
    pick_after = await page.evaluate("""() => {
      var b = document.querySelector('#pickBanner [data-solo-toggle]');
      return b ? { off: b.classList.contains('is-off'), aria: b.getAttribute('aria-checked') } : null;
    }""")
    board_after = await bell_state(page, "doran")
    check(f"{tag} ①MY PICK 배너 종도 함께 토글", pick_after is not None
          and pick_after["off"] == board_after["off"] and pick_after["off"] != board_off["off"],
          f'{board_off} -> board={board_after} pick={pick_after}')
    await page.click('#statusGrid [data-solo-toggle="doran"]')
    await page.wait_for_timeout(150)
    pick_back = await page.evaluate("""() => {
      var b = document.querySelector('#pickBanner [data-solo-toggle]');
      return b ? b.classList.contains('is-off') : null;
    }""")
    check(f"{tag} ①MY PICK 배너 종 원래대로", pick_back == pick_off, f'{pick_off} -> {pick_back}')

    # ---------- ② 요약 카드: 카드 종류 탭 없이 최근 경기 카드 하나 (v3.22.1) ----------
    await page.click("#summaryBtn")
    await page.wait_for_selector("#summaryModal:not([hidden])")
    await page.wait_for_timeout(1800)
    s = await sum_state(page)
    check(f"{tag} ②카드 종류 탭 없음", not s["visible"] and s["match"] is None and s["daily"] is None, s)
    if today_match:
        check(f"{tag} ②오늘 경기 있는 날 = 오늘 경기 결과 카드", s["setsShown"], s)
    else:
        check(f"{tag} ②오늘 경기 없는 날 = 최근 경기 결과 카드", s["setsShown"] and s["setCount"] >= 1, s)
    check(f"{tag} ②카드 이미지 그려짐", s["imgW"] > 0 and not s["imgHidden"], s)
    await page.screenshot(path=str(OUT / f"v3171-{tag}-summary-one-card.png"))
    await page.click("#summaryClose")
    await page.wait_for_timeout(200)

    check(f"{tag} 콘솔 오류 0", len(errs) == 0, errs[:4])
    await ctx.close()


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv = start_server()
    try:
        async with async_playwright() as p:
            browser = await launch(p)
            await run_suite(browser, 390, 844, "mobile")
            await run_suite(browser, 1440, 900, "pc")
            await run_suite(browser, 390, 844, "mobile-today", today_match=True)
            await browser.close()
    finally:
        srv.terminate()

    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)}/{len(results)} 통과")
    if bad:
        raise SystemExit(1)


asyncio.run(main())
