"""v3.22.2 시안 — '오늘 요약 카드' 시트 하단에 𝕏 바로 올리기 (390×844).

    cd work/dk-radar
    python3 tools/shoot_v3222_modal_x.py

- dev_server.js 를 스스로 띄웁니다(DK_FIXTURE=none · DK_MATCH_FIXTURE=1 · DK_SOLO_FIXTURE=1).
- 확인:
  1) 하단 버튼 = 📷 이미지 저장 · 𝕏 바로 올리기 (2버튼 · '새 창' 없음)
  2) 버튼 글자가 10개국어 모두 잘리지 않음(줄바꿈·… 없음)
  3) 모바일 클릭 → navigator.share({files:[PNG], text}) 한 번에 호출 (텍스트에 #DK #딮기시그널 + URL)
  4) PC(공유 미지원) 클릭 → PNG 다운로드 + x.com 글쓰기 창
- 결과물: /workspace/downloads/dk-signal/local-v3222-modal.png (390×844 · 2버튼)
          /workspace/downloads/dk-signal/mockup-v3222-modal-x-share-i18n.png (10개국어 버튼 줄)
"""
import os
import pathlib
import subprocess
import time
import urllib.request

# 이 환경의 chromium 은 libnspr4 등 시스템 라이브러리를 /workspace/.libs 에서 읽습니다.
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

PORT = 8776
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
SCRATCH = ROOT / "scratch"
SCRATCH.mkdir(exist_ok=True)
URL = "https://dk-signal.vercel.app"

results = []


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env["DK_INGAME_FAKE"] = "1"
    env["DK_ALLOW_MEMORY_STORE"] = "1"
    env["DK_LIVE_FAKE"] = "1"
    env["DK_FIXTURE"] = "none"
    env["DK_MATCH_FIXTURE"] = "1"
    env["DK_SOLO_FIXTURE"] = "1"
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
    raise SystemExit("dev server did not start: " + out.decode(errors="replace")[:800])


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


INIT = """
  try {
    var d = new Date();
    var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    localStorage.setItem('dk.signal.votePop.hide', t);
    localStorage.setItem('dk.signal.supPop.hide', t);
  } catch (e) {}
"""

SHARE_STUB = """
  try {
    Object.defineProperty(Navigator.prototype, 'canShare', {
      configurable: true,
      value: function (d) { return !!(d && d.files && d.files.length); }
    });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: function (d) {
        window.__shared = {
          text: d && d.text,
          title: d && d.title,
          files: ((d && d.files) || []).map(function (f) { return f.name + '|' + f.type + '|' + f.size; })
        };
        return Promise.resolve();
      }
    });
  } catch (e) {}
"""

MEASURE = """
() => Array.from(document.querySelectorAll('#summaryModal .sc-actions'))
  .map(g => Array.from(g.querySelectorAll('.sc-btn')).filter(b => !b.hidden && b.offsetParent !== null))
  .flat()
  .map(b => {
    const span = b.querySelector('span');
    const r = b.getBoundingClientRect();
    return {
      id: b.id,
      text: (b.innerText || '').replace(/\\s+/g, ' ').trim(),
      w: Math.round(r.width),
      h: Math.round(r.height),
      hOverflow: b.scrollWidth - b.clientWidth,
      vOverflow: b.scrollHeight - b.clientHeight,
      lines: span ? span.getClientRects().length : 0,
      textCut: span ? (span.scrollWidth - span.clientWidth) : 0
    };
  })
"""


async def open_and_wait(page):
    await page.click("#summaryBtn")
    await page.wait_for_timeout(300)
    img = page.locator("#scImg")
    for _ in range(60):
        if await img.is_visible():
            break
        await page.wait_for_timeout(250)
    await page.wait_for_timeout(400)


async def scroll_sheet_bottom(page):
    await page.evaluate("""() => {
        const sheet = document.querySelector('#summaryModal .lg-sheet');
        if (sheet) sheet.scrollTop = sheet.scrollHeight;
    }""")
    await page.wait_for_timeout(500)


def compose_i18n():
    """10개국어 버튼 줄을 한 장으로 묶어 잘림 없음을 한눈에 보이게 합니다."""
    from PIL import Image, ImageDraw, ImageFont
    codes = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
    paths = [(c, SCRATCH / f"bar-{c}.png") for c in codes]
    paths = [(c, q) for c, q in paths if q.exists()]
    if not paths:
        return
    bars = [(c, Image.open(q).convert("RGB")) for c, q in paths]
    pad, label_w = 14, 96
    w = label_w + max(im.width for _, im in bars) + pad * 2
    h = sum(im.height for _, im in bars) + pad * (len(bars) + 1)
    sheet = Image.new("RGB", (w, h), (8, 20, 20))
    d = ImageDraw.Draw(sheet)
    font = None
    for cand in ["/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
                 "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]:
        if pathlib.Path(cand).exists():
            font = ImageFont.truetype(cand, 26)
            break
    y = pad
    for code, im in bars:
        d.text((pad, y + im.height / 2 - 14), code.upper(), fill=(136, 219, 225), font=font)
        sheet.paste(im, (label_w + pad, y))
        y += im.height + pad
    sheet.save(OUT / "mockup-v3222-modal-x-share-i18n.png")
    print("i18n sheet:", OUT / "mockup-v3222-modal-x-share-i18n.png", sheet.size)


async def click_share(page):
    """𝕏 버튼을 누르고 navigator.share 로 넘어간 값이 잡힐 때까지 기다립니다.
    (헤드리스에서 canvas.toBlob 콜백이 가끔 늦게 와 다시 누르는 경우가 있어 3번까지 재시도)"""
    await page.evaluate("() => { window.__shared = null; }")
    for _ in range(3):
        await page.click("#scPostX")
        for _ in range(30):
            shared = await page.evaluate("() => window.__shared || null")
            if shared:
                return shared
            await page.wait_for_timeout(200)
    return None


async def main():
    srv = start_server()
    try:
        async with async_playwright() as p:
            opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                             "--disable-dev-shm-usage", "--disable-gpu",
                             "--disable-features=Translate,BackForwardCache"]}
            chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
            if chrome.exists():
                opts["executable_path"] = str(chrome)
            browser = await p.chromium.launch(**opts)
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                            accept_downloads=True)
            await ctx.add_init_script(INIT + "try { localStorage.setItem('dk.signal.lang', 'ko'); } catch (e) {}")
            await ctx.add_init_script(SHARE_STUB)
            page = await ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(2500)
            await open_and_wait(page)

            # ---------- 1) 버튼 구성 ----------
            check("요약 카드 시트 열림", await page.locator("#summaryModal").is_visible())
            check("#scSave 보임", await page.locator("#scSave").is_visible())
            check("#scPostX 보임", await page.locator("#scPostX").is_visible())
            check("옛 #scShare 없음(𝕏 버튼으로 대체)", await page.locator("#scShare").count() == 0)
            check("옛 #scOpen(새 창) 제거됨", await page.locator("#scOpen").count() == 0)
            x_text = (await page.inner_text("#scPostX")).strip()
            check("𝕏 버튼 글자 = T('ig.share') + 로고", x_text == "바로 올리기" and
                  await page.locator("#scPostX svg").count() == 1, x_text)
            aria = await page.get_attribute("#scPostX", "aria-label")
            check("𝕏 버튼 aria", aria == "요약 카드를 X에 바로 올리기", aria)
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("가로 넘침 없음", overflow <= 0, overflow)

            ms = await page.evaluate(MEASURE)
            check("버튼 2개(이미지 저장 · 바로 올리기)", len(ms) == 2 and [m["id"] for m in ms] == ["scSave", "scPostX"],
                  [(m["id"], m["text"], m["w"]) for m in ms])
            check("두 버튼 너비 균등", len(ms) == 2 and abs(ms[0]["w"] - ms[1]["w"]) <= 2,
                  [m["w"] for m in ms])
            bad = [m for m in ms if m["hOverflow"] > 1 or m["vOverflow"] > 1 or m["lines"] > 1 or m["textCut"] > 1]
            check("[ko] 버튼 글자 잘림 없음 · 한 줄", not bad, bad)
            await page.locator("#summaryModal .sc-actions").screenshot(path=str(SCRATCH / "bar-ko.png"))

            # ---------- 2) 모바일: 이미지 + 글 한 번에 ----------
            await scroll_sheet_bottom(page)
            await page.screenshot(path=str(OUT / "local-v3222-modal.png"))
            btn = await page.locator("#scPostX").bounding_box()
            check("390×844 화면 안에 𝕏 버튼이 보임", btn and 0 <= btn["y"] and btn["y"] + btn["height"] <= 844,
                  btn)

            await page.click("#scPostX")
            shared = await click_share(page)
            check("navigator.share 호출됨", bool(shared), shared)
            if shared:
                check("이미지(PNG) 1장 함께 전달", len(shared["files"]) == 1 and shared["files"][0].split("|")[1] == "image/png",
                      shared["files"])
                check("글에 URL · #DK · #딮기시그널", URL in (shared["text"] or "") and "#DK" in shared["text"]
                      and "#딮기시그널" in shared["text"], shared["text"])
                check("글에 최근 경기 요약(DK vs 상대 · 세트 스코어)",
                      shared["text"].startswith("[DK SIGNAL] DK vs "), (shared["text"] or "").split("\n")[0])

            # ---------- 3) 10개국어: 라벨 잘림 + 번역 ----------
            for code in ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
                await page.evaluate("() => { const m = document.querySelector('#summaryModal'); if (m) m.hidden = true; }")
                await page.evaluate("(c) => window.I18N.setLang(c)", code)
                await page.wait_for_timeout(300)
                await open_and_wait(page)
                await scroll_sheet_bottom(page)
                ms = await page.evaluate(MEASURE)
                bad = [m for m in ms if m["hOverflow"] > 1 or m["vOverflow"] > 1 or m["lines"] > 1 or m["textCut"] > 1]
                check(f"[{code}] 버튼 글자 잘림 없음", not bad, bad)
                check(f"[{code}] 버튼 2개 · 𝕏 라벨 번역", len(ms) == 2 and "scPostX" in [m["id"] for m in ms],
                      [(m["id"], m["text"], m["w"]) for m in ms])
                label = [m["text"] for m in ms if m["id"] == "scPostX"]
                expect = await page.evaluate("() => window.I18N.t('ig.share')")
                check(f"[{code}] 𝕏 라벨 = ig.share", label and label[0] == expect, (label, expect))
                overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(f"[{code}] 가로 넘침 없음", overflow <= 0, overflow)
                await page.locator("#summaryModal .sc-actions").screenshot(path=str(SCRATCH / f"bar-{code}.png"))
            await page.evaluate("() => { const m = document.querySelector('#summaryModal'); if (m) m.hidden = true; }")
            await page.evaluate("() => window.I18N.setLang('ko')")
            await page.wait_for_timeout(300)

            # ---------- 4) 2버튼 최종 화면(390×844) 다시 한 장 ----------
            await open_and_wait(page)
            await scroll_sheet_bottom(page)
            await page.locator("#summaryModal .lg-sheet").screenshot(path=str(OUT / "local-v3222-modal-sheet.png"))

            # ---------- 5) PC: 공유 미지원 폴백 = PNG 저장 + X 글쓰기 창 ----------
            ctx2 = await browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR",
                                             accept_downloads=True, timezone_id="Asia/Seoul")
            await ctx2.add_init_script("""try {
                window.__opened = [];
                var raw = window.open;
                window.open = function (url, name, feats) {
                  window.__opened.push(String(url || ''));
                  return null;
                };
              } catch (e) {}""")
            await ctx2.add_init_script("""() => { try {
                navigator.canShare = undefined; navigator.share = undefined;
              } catch (e) {} }""")
            await ctx2.add_init_script(INIT)
            page2 = await ctx2.new_page()
            errors2 = []
            page2.on("pageerror", lambda e: errors2.append("pageerror: " + str(e)))
            await page2.goto(BASE, wait_until="networkidle")
            await page2.wait_for_timeout(2500)
            check("PC: navigator.share 없음", not await page2.evaluate("() => !!(navigator.share && navigator.canShare)"))
            await page2.click("#summaryBtn")
            await page2.wait_for_timeout(300)
            for _ in range(60):
                if await page2.locator("#scImg").is_visible():
                    break
                await page2.wait_for_timeout(250)
            dl = None
            try:
                async with page2.expect_download(timeout=8000) as dlinfo:
                    await page2.click("#scPostX")
                    dl = await dlinfo.value
            except Exception as e:
                print("fallback error:", e)
            await page2.wait_for_timeout(800)
            opened = await page2.evaluate("() => window.__opened || []")
            pop_url = opened[0] if opened else ""
            check("PC: PNG 다운로드 시작", bool(dl) and (dl.suggested_filename or "").endswith(".png"),
                  dl.suggested_filename if dl else None)
            check("PC: x.com 글쓰기 창 열림", "x.com/intent" in (pop_url or "") and "text=" in (pop_url or ""), pop_url)
            if pop_url:
                from urllib.parse import unquote
                dec = unquote(pop_url.split("text=", 1)[1])
                check("PC: 글쓰기 창에 요약 문구", dec.startswith("[DK SIGNAL] DK vs ") and "#딮기시그널" in dec, dec)
            check("PC: 콘솔·페이지 오류 0", len(errors2) == 0, errors2[:3])
            await ctx2.close()

            # ---------- 6) 경기 당일(MATCH DAY) · 경기 없음(5인 카드)에서도 같은 버튼 ----------
            import datetime
            import json

            async def share_with_official(mode):
                d = datetime.datetime.now()
                iso = d.strftime("%Y-%m-%dT17:00:00+09:00")
                dlab = d.strftime("%Y.%m.%d")
                entry = {"id": "test-" + mode, "state": "unstarted", "startIso": iso, "startTime": iso,
                         "date": dlab, "dateLabel": dlab, "dayLabel": dlab, "time": "17:00",
                         "weekday": "", "epoch": 0, "relative": "", "league": "LCK Cup",
                         "block": "1라운드", "bo": 3, "score": "", "win": None,
                         "dk": {"code": "DK", "name": "Dplus KIA", "gameWins": 0},
                         "opponent": {"code": "T1", "name": "T1", "gameWins": 0}, "streams": 0}
                body = {"ok": True, "source": "lolesports", "status": "scheduled",
                        "fetchedAt": d.isoformat() + "Z", "note": "",
                        "next": entry if mode == "matchday" else None,
                        "upcoming": [entry] if mode == "matchday" else [], "recent": []}
                c = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                              locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
                await c.add_init_script(INIT)
                await c.add_init_script(SHARE_STUB)
                payload = json.dumps(body)
                await c.route("**/api/official*", lambda route: route.fulfill(
                    status=200, content_type="application/json; charset=utf-8", body=payload))
                pg = await c.new_page()
                errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto(BASE, wait_until="networkidle")
                await pg.wait_for_timeout(2500)
                await open_and_wait(pg)
                sh = await click_share(pg)
                await c.close()
                return sh, errs

            sh, errs = await share_with_official("matchday")
            check("MATCH DAY: 공유 글 시작 = DK vs T1 · 경기 시각",
                  bool(sh) and sh["text"].startswith("[DK SIGNAL] DK vs T1") and "17:00" in sh["text"],
                  (sh or {}).get("text"))
            check("MATCH DAY: 이미지 + 오류 없음", bool(sh) and len(sh["files"]) == 1 and not errs, errs[:2])

            sh, errs = await share_with_official("empty")
            check("경기 없음: 5인 카드 문구로 공유", bool(sh) and "최근 5경기" in sh["text"] and URL in sh["text"],
                  (sh or {}).get("text"))
            check("경기 없음: 오류 없음", bool(sh) and not errs, errs[:2])

            check("모바일: 콘솔·페이지 오류 0", len(errors) == 0, errors[:4])
            await browser.close()
        compose_i18n()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
    bad = [n for n, ok, _ in results if not ok]
    print("\n== summary == %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        print("FAILED: " + ", ".join(bad))
        raise SystemExit(1)
