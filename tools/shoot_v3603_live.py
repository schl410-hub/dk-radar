"""딮기 시그널 v3.60.3 라이브 확인 — b.stage 대상 본선(도란)

  python3 tools/shoot_v3603_live.py

- https://dk-signal.vercel.app 라이브에서 진입 투표 팝업·홈 카드·투표 모아보기를 확인하고 캡처합니다.
- 스크린샷: /workspace/downloads/dk-signal/v3603-live-*.png
"""
import asyncio, json, os, pathlib, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
FINAL_URL = "https://bstageplus.com/ranking/6b1ac05787fdb52864f0147f"

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("[PASS] " if cond else "[FAIL] ") + name + ((" · " + str(extra)) if extra else ""))

INIT = """try {
  localStorage.removeItem('dk.signal.votePop.hide');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
  localStorage.setItem('dk.signal.lang', 'ko');
} catch (e) {}"""

SUP = """() => { const m = document.querySelector('#supPop');
  if (m && !m.hidden) { const b = document.querySelector('#supPopDone'); if (b) b.click(); return true; } return false; }"""


async def open_pop(page):
    for _ in range(8):
        if await page.evaluate("() => { const m = document.querySelector('#votePop'); return m && !m.hidden; }"):
            return True
        if await page.evaluate(SUP):
            await page.wait_for_timeout(500)
            continue
        await page.wait_for_timeout(500)
    return False


async def main():
    with urllib.request.urlopen(LIVE + "api/config", timeout=25) as r:
        cfg = json.loads(r.read().decode())
    b = cfg.get("bstageVote") or {}
    check("라이브 api/config 3.60.3", cfg.get("version") == "3.60.3", cfg.get("version"))
    check("라이브 bstageVote 본선 실시간", b.get("rank") == 1 and b.get("votes", 0) > 0
          and str(b.get("updatedAt", "")).startswith("12.11"), json.dumps(b, ensure_ascii=False))
    with urllib.request.urlopen(LIVE + "sw.js", timeout=20) as r:
        sw = r.read().decode()
    check("라이브 sw 캐시 v109", "dk-signal-v109" in sw, None)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(LIVE, wait_until="networkidle")
        opened = await open_pop(page)
        check("라이브 진입 투표 팝업", opened)
        await page.wait_for_timeout(800)
        info = await page.evaluate("""() => {
          const li = document.querySelector('#votePopList .vp-item');
          if (!li) return null;
          return {name: (li.querySelector('.vp-name')||{}).textContent,
                  rank: li.querySelector('.vrank') ? li.querySelector('.vrank').innerText : '',
                  when: (li.querySelector('.vp-when')||{}).innerText,
                  href: (li.querySelector('.vp-go')||{}).getAttribute('href'),
                  items: document.querySelectorAll('#votePopList .vp-item').length};
        }""")
        print(json.dumps(info, ensure_ascii=False))
        check("라이브 팝업 본선 1건 + 순위 바 + 본선 주소",
              info and info["items"] == 1 and "본선" in (info["name"] or "") and "%" in (info["rank"] or "")
              and info["href"] == FINAL_URL, info)
        await page.screenshot(path=str(OUT / "v3603-live-popup-mobile.png"))
        await page.click("#votePopDone")
        await page.wait_for_timeout(700)
        await page.evaluate("""() => {
          const el = [...document.querySelectorAll('#homeSched .hm-ev')].find(e => e.className.indexOf('is-bstage') > -1);
          if (el) el.scrollIntoView({block: 'center'});
        }""")
        await page.wait_for_timeout(600)
        card = await page.query_selector("#homeSched .hm-ev.is-bstage")
        check("라이브 홈 본선 카드", card is not None)
        if card:
            await card.screenshot(path=str(OUT / "v3603-live-home-card-mobile.png"))
        await page.screenshot(path=str(OUT / "v3603-live-home-mobile.png"))
        # 투표 모아보기
        await page.evaluate("() => { const b = [...document.querySelectorAll('.tab')].find(x => x.getAttribute('data-tab') === 'official'); if (b) b.click(); }")
        await page.wait_for_timeout(900)
        await page.evaluate("() => { const b = document.querySelector('[data-official-view=\"votes\"]'); if (b) b.click(); }")
        await page.wait_for_timeout(700)
        v = await page.evaluate("""() => {
          const li = document.querySelector('#votesHost .vote-item.is-open');
          return li ? {name: (li.querySelector('.vote-name')||{}).textContent,
                       rank: li.querySelector('.vrank') ? li.querySelector('.vrank').innerText : '',
                       when: (li.querySelector('.vote-when')||{}).textContent} : null;
        }""")
        check("라이브 투표 모아보기 본선", v and "본선" in (v["name"] or "") and "%" in (v["rank"] or ""), v)
        await page.screenshot(path=str(OUT / "v3603-live-votes-mobile.png"))
        real = [e for e in errs if 'favicon' not in e.lower()]
        check("라이브 콘솔 오류 0", not real, real[:3])
        await browser.close()

    ok = all(r[1] for r in results)
    print("\n%d passed, %d failed" % (sum(1 for r in results if r[1]), sum(1 for r in results if not r[1])))
    print("ALL PASS" if ok else "SOME FAILED")
    return 0 if ok else 1

if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
