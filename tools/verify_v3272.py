"""v3.27.2 검증 — 스매쉬 2주년 서포트 X 원문 링크를 주최자 새 글로 교체

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
    NODE_BIN=/workspace/.node/bin/node python3 tools/verify_v3272.py

확인하는 것
  A) 정적 — package.json 3.27.2 · /api/config VERSION 3.27.2 · sw 캐시 dk-signal-v44
  B) data.js SUPPORTS — 스매쉬 2주년 url = 새 링크(2128159289252741483) · 주최 @positiiivez ·
     쇼메이커 9주년 링크는 그대로
  C) 저장된 파일 어디에도 옛 링크(2124047316885942276) 없음 (scratch/ 제외 · git 추적 파일 기준)
  D) 진입 팝업 2/2 '원문 X 보기' → 새 링크 · 홈 팬 서포트 줄 → 새 링크
  E) 캘린더 12.10 상세 서포트 카드의 '원문 X 보기' → 새 링크
  F) 콘솔·페이지 에러 0
결과물: /workspace/downloads/dk-signal/_v3272-local-*.png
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

NEW = "https://x.com/positiiivez/status/2128159289252741483"
NEW_ID = "2128159289252741483"
OLD_ID = "2124047316885942276"
VERSION = "3.27.2"
CACHE = "dk-signal-v44"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node",
                 "/workspace/.tools/node-v22.14.0-linux-x64/bin/node"]:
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


# ---------------------------------------------------------------- 정적 검사
def static_checks():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    check(f"package.json {VERSION}", pkg.get("version") == VERSION, pkg.get("version"))
    check(f"package.json 설명 v{VERSION} 시작",
          str(pkg.get("description", "")).startswith(f"v{VERSION}:"), str(pkg.get("description"))[:40])
    cfg = (ROOT / "api" / "config.js").read_text(encoding="utf-8")
    check(f"/api/config VERSION {VERSION}", f"const VERSION = '{VERSION}';" in cfg)
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    check(f"sw.js 캐시 {CACHE}", f"const CACHE = '{CACHE}';" in sw)

    js = """
    const fs = require('fs'), vm = require('vm');
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('data.js', 'utf8') + '; globalThis.OUT = SUPPORTS;', ctx);
    console.log(JSON.stringify(ctx.OUT));
    """
    out = subprocess.run([node_bin(), "-e", js], cwd=str(ROOT), capture_output=True, text=True)
    if out.returncode != 0:
        check("data.js SUPPORTS 파싱", False, out.stderr)
        return
    sup = json.loads(out.stdout)
    by = {s["id"]: s for s in sup}
    sm = by.get("smash-2nd", {})
    check("스매쉬 2주년 원문 링크 = 새 링크", sm.get("url") == NEW, sm.get("url"))
    check("스매쉬 주최 @positiiivez 그대로", sm.get("host") == "@positiiivez", sm.get("host"))
    check("스매쉬 일정 그대로 (모금 12.03~2027.01.03 · 메시지북 ~12.31 · 드랍 2027.01.24)",
          sm.get("fund") == {"start": "2026-12-03", "end": "2027-01-03"}
          and (sm.get("messagebook") or {}).get("end") == "2026-12-31"
          and (sm.get("deliver") or {}).get("date") == "2027-01-24", sm)
    check("쇼메이커 9주년 원문 링크는 손대지 않음",
          by.get("showmaker-9th", {}).get("url") == "https://x.com/O722O119/status/2126914903198072863",
          by.get("showmaker-9th", {}).get("url"))

    # 옛 status id 가 남아 있는 파일 (git 추적 대상만 · scratch/ 는 .gitignore)
    tracked = subprocess.run(["git", "ls-files"], cwd=str(ROOT), capture_output=True, text=True).stdout.split()
    hits = []
    for rel in tracked:
        p = ROOT / rel
        try:
            if OLD_ID in p.read_text(encoding="utf-8"):
                hits.append(rel)
        except (UnicodeDecodeError, OSError):
            continue
    check("옛 링크(2124047316885942276) 남은 파일 0", hits == [], hits)

    v3260 = (ROOT / "tools" / "verify_v3260.py").read_text(encoding="utf-8")
    check("tools/verify_v3260.py 도 새 링크로 맞춤", NEW_ID in v3260 and OLD_ID not in v3260,
          [NEW_ID in v3260, OLD_ID in v3260])


# ---------------------------------------------------------------- 브라우저 검사
async def read_popup(page):
    return await page.evaluate("""() => {
      const m = document.getElementById('supPop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return {
        open: !!m && !m.hidden,
        title: q('#supPopTitleText'),
        go: (document.getElementById('supPopGo') || {}).href || '',
        goText: q('#supPopGo'),
      };
    }""")


async def wait_popup(page, timeout_s=8):
    for _ in range(timeout_s * 10):
        st = await read_popup(page)
        if st["open"]:
            return st
        await page.wait_for_timeout(100)
    return await read_popup(page)


async def close_vote(page):
    if await page.evaluate("() => { const v = document.getElementById('votePop'); return v && !v.hidden; }"):
        await page.click("#votePopDone")
        return True
    return False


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

            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(500)

            # 1) 진입 팝업 — 1/2 쇼메이커 → 2/2 스매쉬
            st1 = await wait_popup(page)
            check("진입 1/2 = 쇼메이커 (원문 링크 그대로)",
                  st1["open"] and "쇼메이커" in st1["title"]
                  and st1["go"] == "https://x.com/O722O119/status/2126914903198072863", st1)
            await page.click("#supPopDone")
            st2 = await wait_popup(page)
            check("진입 2/2 = 스매쉬 2주년 팝업", st2["open"] and "스매쉬" in st2["title"], st2)
            check("진입 팝업 '원문 X 보기' = 새 링크", st2["go"] == NEW, st2["go"])
            await page.screenshot(path=str(OUT / "_v3272-local-smash-popup.png"))
            await page.click("#supPopDone")
            await page.wait_for_timeout(700)
            await close_vote(page)
            await page.wait_for_timeout(500)

            # 2) 홈 팬 서포트 묶음 카드 — 스매쉬 줄 눌러 팝업 링크
            await page.click('#homeSched .sup-row[data-sup-open="smash-2nd"]')
            st3 = await wait_popup(page)
            check("홈 스매쉬 줄 → 팝업 '원문 X 보기' = 새 링크",
                  st3["open"] and "스매쉬" in st3["title"] and st3["go"] == NEW, st3)
            await page.click("#supPopDone")
            await page.wait_for_timeout(500)

            # 3) 캘린더 12.10 상세 — 서포트 카드의 '원문 X 보기'
            await page.click('[data-tab="official"]')
            await page.wait_for_timeout(700)
            await page.click('[data-official-view="calendar"]')
            await page.wait_for_timeout(700)
            await page.click('[data-cal-day="2026-12-10"]')
            await page.wait_for_timeout(600)
            cal_links = await page.evaluate("""() => Array.from(document.querySelectorAll('#calSheet a.sup-go')).map(a => ({
                text: (a.textContent || '').trim(), href: a.href }))""")
            smash_cal = [l for l in cal_links if l["href"] == NEW]
            check("캘린더 12.10 상세 — 스매쉬 '원문 X 보기' = 새 링크", bool(smash_cal), cal_links)
            old_cal = [l for l in cal_links if OLD_ID in l["href"]]
            check("캘린더 상세에 옛 링크 0", old_cal == [], old_cal)
            await page.screenshot(path=str(OUT / "_v3272-local-cal-day.png"))

            # 4) 화면 어디에도 옛 status id 링크 없음 (모든 앵커)
            await page.click("#calSheetClose") if await page.evaluate(
                "() => !!document.querySelector('#calSheetClose')") else None
            await page.wait_for_timeout(400)
            all_links = await page.evaluate("""() => Array.from(document.querySelectorAll('a[href]')).map(a => a.href)
                .filter(h => h.indexOf('positiiivez') > -1 || h.indexOf('2124047316885942276') > -1)""")
            check("화면 앵커 중 옛 스매쉬 링크 0", not any(OLD_ID in h for h in all_links), all_links)

            # 5) 쇼메이커/스매쉬 팝업을 모두 '오늘 하루 보지 않기' 한 뒤에도 투표 팝업 정상
            check("콘솔·페이지 에러 0", errors == [], errors[:3])
            await ctx.close()
            await browser.close()
    finally:
        server.terminate()

    print(f"\n== v3.27.2 verify == {sum(1 for _, ok in results if ok)} / {len(results)}")
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
