"""v3.22.2 라이브(dk-signal.vercel.app) 검증 + 390×844 캡처 — 2버튼(📷 이미지 저장 · 𝕏 바로 올리기).

    cd work/dk-radar
    python3 tools/shoot_v3222_live.py

- 라이브 `/api/config` version 3.22.2 · `sw.js` 캐시 dk-signal-v33 확인
- 요약 카드 시트에 `#scSave` · `#scPostX` 2개만(옛 `#scOpen` 없음) · 너비 균등 · 화면 안에 보임
- 모바일 𝕏 클릭 → navigator.share(이미지 + 글) 1회 (stub 으로 값만 확인)
- 콘솔·페이지 오류 0
- 결과물: /workspace/downloads/dk-signal/live-v3222-modal.png (390×844)
          /workspace/downloads/dk-signal/live-v3222-modal-actions.png (버튼 줄 확대)
"""
import os
import pathlib
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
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
      y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      hOverflow: b.scrollWidth - b.clientWidth,
      vOverflow: b.scrollHeight - b.clientHeight,
      lines: span ? span.getClientRects().length : 0,
      textCut: span ? (span.scrollWidth - span.clientWidth) : 0
    };
  })
"""


async def main():
    OUT.mkdir(parents=True, exist_ok=True)

    cfg = urllib.request.urlopen("https://dk-signal.vercel.app/api/config", timeout=20).read().decode()
    sw = urllib.request.urlopen("https://dk-signal.vercel.app/sw.js", timeout=20).read().decode()
    html = urllib.request.urlopen(LIVE, timeout=20).read().decode()
    check("라이브 /api/config version 3.22.2", '"version":"3.22.2"' in cfg,
          cfg[cfg.find('"version"'):cfg.find('"version"') + 30])
    check("라이브 sw.js 캐시 dk-signal-v33", "'dk-signal-v33'" in sw)
    check("라이브 index.html 에 #scPostX 있음", 'id="scPostX"' in html)
    check("라이브 index.html 에 #scOpen 없음", "scOpen" not in html)

    async with async_playwright() as p:
        opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                         "--disable-dev-shm-usage", "--disable-gpu",
                         "--disable-features=Translate,BackForwardCache"]}
        if CHROME.exists():
            opts["executable_path"] = str(CHROME)
        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
        await ctx.add_init_script(HIDE_POP)
        await ctx.add_init_script(SHARE_STUB)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

        await page.goto(LIVE, wait_until="networkidle", timeout=60000)
        await page.wait_for_timeout(3000)
        version = await page.evaluate("fetch('./api/config').then(r=>r.json()).then(d=>d.version)")
        check("페이지에서 읽은 버전 3.22.2", version == "3.22.2", version)

        await page.click("#summaryBtn")
        await page.wait_for_timeout(400)
        img = page.locator("#scImg")
        for _ in range(80):
            if await img.is_visible():
                break
            await page.wait_for_timeout(250)
        await page.wait_for_timeout(600)
        check("요약 카드 시트 열림 · 카드 이미지 렌더", await page.locator("#summaryModal").is_visible()
              and await img.is_visible())

        ms = await page.evaluate(MEASURE)
        check("버튼 2개(#scSave · #scPostX)", [m["id"] for m in ms] == ["scSave", "scPostX"],
              [(m["id"], m["text"], m["w"]) for m in ms])
        check("두 버튼 너비 균등", len(ms) == 2 and abs(ms[0]["w"] - ms[1]["w"]) <= 2, [m["w"] for m in ms])
        bad = [m for m in ms if m["hOverflow"] > 1 or m["vOverflow"] > 1 or m["lines"] > 1 or m["textCut"] > 1]
        check("버튼 글자 잘림 없음 · 한 줄", not bad, bad)
        check("옛 #scOpen(새 창) 없음", await page.locator("#scOpen").count() == 0)

        await page.evaluate("""() => {
            const sheet = document.querySelector('#summaryModal .lg-sheet');
            if (sheet) sheet.scrollTop = sheet.scrollHeight;
        }""")
        await page.wait_for_timeout(700)
        ms = await page.evaluate(MEASURE)
        btn = await page.locator("#scPostX").bounding_box()
        check("390×844 안에 두 버튼 모두 보임",
              bool(btn) and btn["y"] >= 0 and btn["y"] + btn["height"] <= 844,
              {"postX": btn, "y": [m["y"] for m in ms]})

        await page.screenshot(path=str(OUT / "live-v3222-modal.png"))
        print("shot:", OUT / "live-v3222-modal.png")
        await page.locator("#summaryModal .sc-actions").screenshot(path=str(OUT / "live-v3222-modal-actions.png"))
        print("shot:", OUT / "live-v3222-modal-actions.png")

        await page.evaluate("() => { window.__shared = null; }")
        for _ in range(3):
            await page.click("#scPostX")
            for _ in range(30):
                shared = await page.evaluate("() => window.__shared || null")
                if shared:
                    break
                await page.wait_for_timeout(200)
            if shared:
                break
        check("라이브 모바일 𝕏 → navigator.share 호출", bool(shared), shared)
        if shared:
            check("이미지(PNG) 1장 + 글에 URL/#DK/#딮기시그널",
                  len(shared["files"]) == 1 and shared["files"][0].split("|")[1] == "image/png"
                  and "https://dk-signal.vercel.app" in (shared["text"] or "")
                  and "#DK" in shared["text"] and "#딮기시그널" in shared["text"],
                  shared)

        check("콘솔·페이지 오류 0", len(errors) == 0, errors[:4])
        await browser.close()

    bad = [n for n, ok, _ in results if not ok]
    print("\n== summary == %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        print("FAILED: " + ", ".join(bad))
        raise SystemExit(1)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
