"""v3.29.0 로컬 확인 — 영상 탭 4개 전환줄 · 생중계 PC 2열 · 팬튜브(DK Insight)

    cd work/dk-radar
    python3 tools/shoot_v3290_local.py

- tools/mock_server.py 핸들러를 그대로 띄워(노드 없는 환경) index.html 을 엽니다.
- 1440×900(PC) / 390×844(모바일)에서 4개 탭을 실제로 눌러 가며 확인합니다.
- 결과 이미지: /workspace/browser/local-v3290-*.png
"""
import importlib.util
import json
import os
import pathlib
import sys
import threading
from http.server import ThreadingHTTPServer

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/browser")
OUT.mkdir(parents=True, exist_ok=True)
PORT = 8790
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")

spec = importlib.util.spec_from_file_location("mock_server", ROOT / "tools" / "mock_server.py")
mock = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mock)
srv = ThreadingHTTPServer(("127.0.0.1", PORT), mock.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}
"""

CHECK_AVATAR = """
() => { const i = document.querySelector('#fanChannel .fan-av img');
  return { nw: i ? i.naturalWidth : -1, complete: i ? i.complete : false, display: i ? getComputedStyle(i).display : null }; }
"""

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def open_video(page):
    await page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
    await page.wait_for_timeout(700)
    await page.click('.tab[data-tab="video"]')
    await page.wait_for_timeout(500)


async def facts(page):
    return await page.evaluate("""() => {
      const q = (s) => document.querySelector(s);
      const tabs = Array.from(document.querySelectorAll('#videoViews .vs-btn')).map(b => ({
        label: b.innerText.trim(), on: b.classList.contains('is-on'),
        sel: b.getAttribute('aria-selected') }));
      const panes = ['videoPaneLive','videoPaneOfficial','videoPaneArchive','videoPaneFan']
        .map(id => ({ id, hidden: !!q('#' + id) && q('#' + id).hidden }));
      const fan = q('#videoPaneFan');
      const fanLinks = Array.from(document.querySelectorAll('#videoPaneFan a')).map(a => ({
        text: (a.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 60),
        href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
        tag: a.tagName
      }));
      const st = Array.from(document.querySelectorAll('#videoStations .st-row')).map(r => {
        const b = r.getBoundingClientRect();
        return { name: (r.querySelector('.st-id b') || {}).innerText, x: Math.round(b.x), y: Math.round(b.y),
                 w: Math.round(b.width), h: Math.round(b.height) };
      });
      const vid = q('#panel-video');
      return {
        version: (q('#appVersion') || {}).textContent || null,
        tabs, panes,
        fanText: fan ? fan.innerText.replace(/\\s+/g, ' ').slice(0, 400) : null,
        fanLinks,
        fanHasChannelName: fan ? fan.innerText.indexOf('DK Insight') > -1 : false,
        fanHasAltName: fan ? fan.innerText.indexOf('딮인사이트') > -1 : false,
        fanIframes: document.querySelectorAll('#videoPaneFan iframe').length,
        st,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        docH: Math.round(document.documentElement.scrollHeight),
        panelTop: vid ? Math.round(vid.getBoundingClientRect().top + window.scrollY) : null,
        switchBox: (() => { const s = q('#videoViews'); if (!s) return null; const b = s.getBoundingClientRect();
          return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x) }; })(),
        fanGridCols: (() => { const g = q('#fanGrid'); if (!g) return null;
          return getComputedStyle(g).gridTemplateColumns; })(),
        liveCols: (() => { const l = q('#videoStations'); if (!l) return null;
          return getComputedStyle(l).gridTemplateColumns; })(),
      };
    }""")


async def main():
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=str(CHROME), headless=True)

        # ---------------- PC 1440×900 ----------------
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        await open_video(page)
        f = await facts(page)
        print("PC:", json.dumps({k: f[k] for k in ("tabs", "panes", "switchBox", "liveCols", "fanGridCols")}, ensure_ascii=False))
        check("PC 4 tabs", [t["label"] for t in f["tabs"]] == ["생중계", "공식 유튜브", "아카이브", "팬튜브"], f["tabs"])
        check("PC live pane open by default", f["panes"] == [
            {"id": "videoPaneLive", "hidden": False}, {"id": "videoPaneOfficial", "hidden": True},
            {"id": "videoPaneArchive", "hidden": True}, {"id": "videoPaneFan", "hidden": True}], f["panes"])
        check("PC stations 2 columns", f["liveCols"].count("px") == 2 or len(f["liveCols"].split()) == 2, f["liveCols"])
        boxes = f["st"]
        check("PC station 5 rows", len(boxes) == 5, boxes)
        if len(boxes) == 5:
            grid_center = (boxes[0]["x"] + boxes[1]["x"] + boxes[1]["w"]) / 2
        check("PC stations 2x2 + centered 5th",
              boxes[0]["y"] == boxes[1]["y"] and boxes[2]["y"] == boxes[3]["y"] and boxes[4]["y"] > boxes[3]["y"]
              and boxes[0]["x"] < boxes[1]["x"] and abs((boxes[4]["x"] + boxes[4]["w"] / 2) - grid_center) < 3,
              [(b["name"], b["x"], b["y"], b["w"]) for b in boxes])
        check("PC live pane fits one screen (no scroll)", f["docH"] <= f["viewport"]["h"] + 2,
              (f["docH"], f["viewport"]["h"]))
        await page.screenshot(path=str(OUT / "local-v3290-pc-live.png"))

        # 공식 유튜브 탭
        await page.click('[data-video-view="official"]')
        await page.wait_for_timeout(600)
        f2 = await facts(page)
        check("PC official pane", [p_["hidden"] for p_ in f2["panes"]] == [True, False, True, True], f2["panes"])
        await page.screenshot(path=str(OUT / "local-v3290-pc-official.png"))

        # 아카이브 탭
        await page.click('[data-video-view="archive"]')
        await page.wait_for_timeout(600)
        f3 = await facts(page)
        check("PC archive pane", [p_["hidden"] for p_ in f3["panes"]] == [True, True, False, True], f3["panes"])
        await page.screenshot(path=str(OUT / "local-v3290-pc-archive.png"))

        # 팬튜브 탭
        await page.click('[data-video-view="fans"]')
        await page.wait_for_timeout(900)
        f4 = await facts(page)
        print("PC FAN:", json.dumps({k: f4[k] for k in ("fanText", "fanLinks", "fanGridCols")}, ensure_ascii=False))
        check("PC fan pane", [p_["hidden"] for p_ in f4["panes"]] == [True, True, True, False], f4["panes"])
        check("PC fan has no iframe (no embed)", f4["fanIframes"] == 0, f4["fanIframes"])
        check("PC fan channel name exactly 'DK Insight'", f4["fanHasChannelName"] and not f4["fanHasAltName"],
              (f4["fanHasChannelName"], f4["fanHasAltName"]))
        links = f4["fanLinks"]
        watch = [l for l in links if (l["href"] or "").startswith("https://www.youtube.com/watch?v=")]
        chan = [l for l in links if (l["href"] or "").startswith("https://www.youtube.com/@DplusKia-Insight")]
        check("PC fan 4 original watch links", len(watch) == 4, [l["href"] for l in watch])
        check("PC fan channel link", len(chan) == 1, [l["href"] for l in chan])
        check("PC fan links target=_blank + rel", all(l["target"] == "_blank" and l["rel"] == "noopener noreferrer" for l in links),
              [l["rel"] for l in links])
        check("PC fan grid 4 columns", len(f4["fanGridCols"].split()) == 4, f4["fanGridCols"])
        await page.wait_for_timeout(2500)
        av = await page.evaluate(CHECK_AVATAR)
        check("PC fan channel avatar loaded", av["nw"] > 0 and av["display"] != "none", av)
        await page.screenshot(path=str(OUT / "local-v3290-pc-fan.png"))
        await page.screenshot(path=str(OUT / "local-v3290-pc-fan-full.png"), full_page=True)
        await ctx.close()

        # ---------------- 모바일 390×844 ----------------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        is_mobile=True, has_touch=True,
                                        user_agent="Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 "
                                                   "(KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36")
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        await open_video(page)
        m = await facts(page)
        check("mobile live pane, stations 1 column",
              m["liveCols"].split() and len(m["liveCols"].split()) == 1, m["liveCols"])
        await page.screenshot(path=str(OUT / "local-v3290-mobile-live.png"))
        await page.click('[data-video-view="fans"]')
        await page.wait_for_timeout(900)
        mf = await facts(page)
        print("MOBILE FAN:", json.dumps({k: mf[k] for k in ("fanText", "fanLinks")}, ensure_ascii=False))
        check("mobile fan pane open", [p_["hidden"] for p_ in mf["panes"]] == [True, True, True, False], mf["panes"])
        check("mobile fan 4 watch links",
              len([l for l in mf["fanLinks"] if (l["href"] or "").startswith("https://www.youtube.com/watch?v=")]) == 4)
        check("mobile no horizontal overflow",
              await page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"),
              await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"))
        await page.screenshot(path=str(OUT / "local-v3290-mobile-fan.png"))
        await page.screenshot(path=str(OUT / "local-v3290-mobile-fan-full.png"), full_page=True)
        await ctx.close()
        await browser.close()

    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f"\n== local v3.29.0 == {len(results) - len(bad)} passed, {len(bad)} failed")
    for n, _, d in bad:
        print(" failed:", n, d)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
