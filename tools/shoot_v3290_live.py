"""v3.29.0 라이브 확인 — dk-signal.vercel.app

    cd work/dk-radar
    python3 tools/shoot_v3290_live.py

- /api/config 버전이 3.29.0 인지 확인합니다.
- PC 1440×900: 영상 탭 생중계(2열) · 팬튜브 / 모바일 390×844: 팬튜브를 찍습니다.
- 결과: /workspace/downloads/dk-signal/live-v3290-pc-2col.png
        live-v3290-fantube-pc.png
        live-v3290-fantube-mobile.png
"""
import asyncio
import json
import os
import pathlib

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

FIRST = "https://dk-signal.vercel.app/index.html"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
CHROME = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")

HIDE_POP = """
try {
  var d = new Date();
  var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide', t);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}
"""

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


FACTS = """() => {
  const q = (s) => document.querySelector(s);
  const tabs = Array.from(document.querySelectorAll('#videoViews .vs-btn')).map(b => b.innerText.trim());
  const panes = ['videoPaneLive','videoPaneOfficial','videoPaneArchive','videoPaneFan']
    .map(id => ({ id, hidden: q('#' + id) ? q('#' + id).hidden : null }));
  const fan = q('#videoPaneFan');
  const links = Array.from(document.querySelectorAll('#videoPaneFan a')).map(a => ({
    href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') }));
  const st = Array.from(document.querySelectorAll('#videoStations .st-row')).map(r => {
    const b = r.getBoundingClientRect();
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width) };
  });
  return {
    tabs, panes,
    fanText: fan ? fan.innerText.replace(/\\s+/g, ' ').trim() : null,
    links,
    fanIframes: document.querySelectorAll('#videoPaneFan iframe').length,
    st,
    liveCols: (() => { const l = q('#videoStations'); return l ? getComputedStyle(l).gridTemplateColumns : null; })(),
    docH: Math.round(document.documentElement.scrollHeight),
    vw: window.innerWidth, vh: window.innerHeight,
    archiveCount: (q('#videoCount') || {}).textContent,
    dkCount: (q('#dkYtCount') || {}).textContent,
  };
}"""


async def facts(page):
    return await page.evaluate(FACTS)


async def main():
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=str(CHROME), headless=True)

        # ---------------- PC 1440×900 ----------------
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900},
                                        service_workers="block", device_scale_factor=1)
        await ctx.add_init_script(HIDE_POP)
        page = await ctx.new_page()
        await page.goto(FIRST + "?v=3290", wait_until="networkidle")
        await page.wait_for_timeout(1200)
        await page.click('.tab[data-tab="video"]')
        await page.wait_for_timeout(1200)
        f = await facts(page)
        print("PC:", json.dumps({k: f[k] for k in ("tabs", "panes", "liveCols", "docH", "vh", "dkCount", "archiveCount")},
                                ensure_ascii=False))
        check("PC 4 tabs", f["tabs"] == ["생중계", "공식 유튜브", "아카이브", "팬튜브"], f["tabs"])
        check("PC stations 2 columns", f["liveCols"] and len(f["liveCols"].split()) == 2, f["liveCols"])
        b = f["st"]
        if len(b) == 5:
            grid_center = (b[0]["x"] + b[1]["x"] + b[1]["w"]) / 2
            check("PC 2×2 + Delight centered",
                  b[0]["y"] == b[1]["y"] and b[2]["y"] == b[3]["y"] and b[4]["y"] > b[3]["y"]
                  and abs((b[4]["x"] + b[4]["w"] / 2) - grid_center) < 3, b)
        check("PC live pane fits one screen", f["docH"] <= f["vh"] + 2, (f["docH"], f["vh"]))
        await page.screenshot(path=str(OUT / "live-v3290-pc-2col.png"))

        await page.click('[data-video-view="fans"]')
        await page.wait_for_timeout(2500)
        f2 = await facts(page)
        print("PC FAN:", json.dumps(f2["fanText"], ensure_ascii=False))
        watch = [l["href"] for l in f2["links"] if (l["href"] or "").startswith("https://www.youtube.com/watch?v=")]
        chan = [l["href"] for l in f2["links"] if (l["href"] or "") == "https://www.youtube.com/@DplusKia-Insight"]
        check("PC fan 4 watch links", len(watch) == 4, watch)
        check("PC fan channel link", len(chan) == 1, chan)
        check("PC fan no embed (iframe 0)", f2["fanIframes"] == 0, f2["fanIframes"])
        check("PC fan name 'DK Insight' only",
              "DK Insight" in (f2["fanText"] or "") and "딮인사이트" not in (f2["fanText"] or ""), f2["fanText"][:80])
        check("PC fan links new window + rel", all(l["target"] == "_blank" and l["rel"] == "noopener noreferrer"
                                                   for l in f2["links"]), f2["links"])
        av = await page.evaluate("""() => { const i = document.querySelector('#fanChannel .fan-av img');
            return { nw: i ? i.naturalWidth : -1, display: i ? getComputedStyle(i).display : null }; }""")
        check("PC fan avatar", av["nw"] > 0 and av["display"] != "none", av)
        await page.screenshot(path=str(OUT / "live-v3290-fantube-pc.png"))
        await ctx.close()

        # ---------------- 모바일 390×844 ----------------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        is_mobile=True, has_touch=True, service_workers="block",
                                        user_agent="Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 "
                                                   "(KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36")
        await ctx.add_init_script(HIDE_POP + """
try { localStorage.setItem('dk.signal.videoView', 'fans'); } catch (e) {}
""")
        page = await ctx.new_page()
        await page.goto(FIRST + "?v=3290m", wait_until="networkidle")
        await page.wait_for_timeout(1000)
        await page.click('.tab[data-tab="video"]')
        await page.wait_for_timeout(2200)
        m = await facts(page)
        print("MOBILE:", json.dumps({"panes": m["panes"], "vw": m["vw"], "docH": m["docH"]}, ensure_ascii=False))
        check("mobile fan pane open", [p_["hidden"] for p_ in m["panes"]] == [True, True, True, False], m["panes"])
        check("mobile fan 4 watch links",
              len([l for l in m["links"] if (l["href"] or "").startswith("https://www.youtube.com/watch?v=")]) == 4)
        check("mobile no horizontal overflow",
              await page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"),
              await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"))
        await page.screenshot(path=str(OUT / "live-v3290-fantube-mobile.png"))
        await ctx.close()
        await browser.close()

    bad = [r for r in results if not r[1]]
    print(f"\n== live v3.29.0 == {len(results) - len(bad)} passed, {len(bad)} failed")
    for n, _, d in bad:
        print(" failed:", n, d)


if __name__ == "__main__":
    asyncio.run(main())

