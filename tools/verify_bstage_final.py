"""딮기 시그널 v3.60.3 · b.stage Awards 대상 본선(12.11 10:00~12.20 23:59) 로컬 검증

  python3 tools/verify_bstage_final.py

- dev_server(8774)를 띄워 실제 api/config(b.stage 본선 실시간 fetch)까지 그대로 확인합니다.
- 확인 항목
  1) 진입 투표 팝업: 본선 항목 1건 — NEW·D-DAY·순위 바·집계 시각·광고 투표권·본선 CTA
  2) 홈 '다가오는 일정 & 투표': 본선 카드 + 순위 바
  3) 캘린더(official) 투표 모아보기: 진행 중 본선 + 마감된 예선(순위 바 없음)
  4) 캘린더 12.20 상세·막대에 'b.stage 대상 본선 마감 · 도란'
  5) 10개국어 전환 시 글자 넘침·한글 잔여 0
  6) PC 1280×800 홈 카드·팝업
  7) 콘솔 오류 0
- 스크린샷: /workspace/downloads/dk-signal/v3603-*.png
"""
import asyncio, json, os, pathlib, subprocess, sys, time, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = 8774
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
NODE = "/workspace/.node/bin/node"
FINAL_URL = "https://bstageplus.com/ranking/6b1ac05787fdb52864f0147f"

results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("[PASS] " if cond else "[FAIL] ") + name + ((" · " + str(extra)) if extra else ""))

def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env["DK_FIXTURE"] = "none"
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(NODE) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([NODE, str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(120):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    print("dev server did not start")
    sys.exit(1)

def raw_api(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/config", timeout=25) as r:
        return json.loads(r.read().decode())

INIT_JS = """try {
  localStorage.removeItem('dk.signal.votePop.hide');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
} catch (e) {}"""

SUP_CLOSE = """() => { const m = document.querySelector('#supPop');
  if (m && !m.hidden) { const b = document.querySelector('#supPopDone'); if (b) b.click(); return true; } return false; }"""


async def main():
    cfg = raw_api(PORT)
    b = cfg.get("bstageVote") or {}
    check("api/config version 3.60.3", cfg.get("version") == "3.60.3", cfg.get("version"))
    check("api/config bstageVote 본선 실시간(1위·득표율·득표수·집계시각)",
          b.get("rank") == 1 and b.get("pct", 0) > 0 and b.get("votes", 0) > 0 and b.get("totalVotes", 0) > 0
          and len(str(b.get("updatedAt") or "")) == 11, json.dumps(b, ensure_ascii=False))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR")
        await ctx.add_init_script(INIT_JS)
        page = await ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(BASE, wait_until="networkidle")
        for _ in range(6):
            if await page.evaluate("() => { const m = document.querySelector('#votePop'); return m && !m.hidden; }"):
                break
            if await page.evaluate(SUP_CLOSE):
                await page.wait_for_timeout(500)
                continue
            await page.wait_for_timeout(500)
        await page.wait_for_selector("#votePop:not([hidden])", timeout=10000)
        await page.wait_for_timeout(700)

        first = await page.evaluate("""() => {
          const li = document.querySelector('#votePopList .vp-item');
          return {
            cls: li.className,
            event: (li.querySelector('.vp-event')||{}).textContent,
            name: (li.querySelector('.vp-name')||{}).textContent,
            cand: (li.querySelector('.vp-cand')||{}).textContent,
            rank: (li.querySelector('.vrank')||{}).innerText,
            when: (li.querySelector('.vp-when')||{}).innerText,
            method: (li.querySelector('.vmethod')||{}).innerText,
            cta: (li.querySelector('.vp-go')||{}).textContent,
            href: (li.querySelector('.vp-go')||{}).getAttribute('href'),
            count: (document.querySelector('#votePopCount')||{}).textContent,
            items: document.querySelectorAll('#votePopList .vp-item').length,
            txt: li.innerText,
            err: document.querySelector('#votePopList .vp-item') ? '' : 'none'
          };
        }""")
        print(json.dumps(first, ensure_ascii=False, indent=1))
        check("팝업 1건 — b.stage 본선(NEW)", first["items"] == 1 and "is-new" in first["cls"] and "b.stage" in (first["event"] or ""))
        check("팝업 제목 '대상 본선 투표'", "대상 본선 투표" in (first["name"] or ""), first["name"])
        check("순위/득표/집계 표기", ("위" in (first["rank"] or "")) and ("%" in (first["rank"] or ""))
              and ("표" in (first["rank"] or "")) and ("집계" in (first["when"] or "")), first["rank"])
        check("집계 옆 10분 자동 갱신 안내", "10분마다 자동 갱신" in (first["when"] or ""), first["when"])
        check("본선 기간 12.11 10:00 ~ 12.20 23:59", "12.11 10:00" in (first["when"] or "") and "12.20 23:59" in (first["when"] or ""), first["when"])
        check("광고 보고 투표권 받기 + 로그인 필요",
              "광고 보고 투표권 받기" in (first["method"] or "") and "b.stage+ 로그인 필요" in (first["method"] or ""), first["method"])
        check("CTA 본선 공식 주소", first["href"] == FINAL_URL, first["href"])
        await page.screenshot(path=str(OUT / "v3603-popup-mobile.png"))
        box = await page.evaluate("""() => {
          const sheet = document.querySelector('#votePop .vp-sheet');
          const last = [...document.querySelectorAll('#votePopList .vp-item')].pop();
          const r2 = last.getBoundingClientRect();
          return {scrollH: sheet.scrollHeight, clientH: sheet.clientHeight, lastBottom: r2.bottom};
        }""")
        check("팝업 내용이 시트 안에 들어감(잘림 없음)", box["scrollH"] <= box["clientH"] + 2, json.dumps(box))

        await page.click("#votePopDone")
        await page.wait_for_timeout(600)
        if await page.evaluate(SUP_CLOSE):
            await page.wait_for_timeout(400)
        await page.evaluate("""() => {
          const card = document.querySelector('[data-card="sched"]');
          if (card) card.scrollIntoView({block: 'center'});
        }""")
        await page.wait_for_timeout(500)
        home = await page.evaluate("""() => {
          const host = document.querySelector('#homeSched');
          const cards = [...host.querySelectorAll('.hm-ev')].map(el => ({
            cls: el.className,
            kicker: (el.querySelector('.hm-ev-k')||{}).textContent,
            dday: (el.querySelector('.hm-ev-d')||{}).textContent,
            title: (el.querySelector('.hm-ev-t')||{}).textContent,
            meta: el.querySelector('.vcard-meta') ? el.querySelector('.vcard-meta').innerText : '',
            rank: el.querySelector('.vrank') ? el.querySelector('.vrank').innerText : '',
            upd: el.querySelector('.vcard-meta.is-upd') ? el.querySelector('.vcard-meta.is-upd').innerText : '',
            href: el.querySelector('.vgo') ? el.querySelector('.vgo').getAttribute('href') : '',
            overflowW: el.scrollWidth - el.clientWidth,
          }));
          return {cards, sub: (document.querySelector('[data-card="sched"] .hs-sub')||{}).textContent || ''};
        }""")
        for c in home["cards"]:
            print(" ", c["cls"], "|", c["kicker"], "|", c["dday"], "|", c["title"], "|", c["rank"].replace("\n", " "))
        bscard = next((c for c in home["cards"] if "is-bstage" in c["cls"]), None)
        check("홈에 b.stage 본선 카드", bool(bscard), home["sub"])
        check("홈 카드 순위 바 + 집계·자동 갱신", bscard and "%" in (bscard["rank"] or "")
              and "10분마다 자동 갱신" in (bscard.get("upd") or ""), (bscard or {}).get("upd"))
        check("홈 카드 기간 12.11 10:00 ~ 12.20 23:59", bscard and "12.11 10:00" in (bscard.get("meta") or "")
              and "12.20 23:59" in (bscard.get("meta") or ""), (bscard or {}).get("meta"))
        check("홈 카드 CTA 본선 주소", bscard and bscard["href"] == FINAL_URL, (bscard or {}).get("href"))
        check("홈 카드 가로 넘침 없음", all(c["overflowW"] <= 1 for c in home["cards"]),
              [(c["title"], c["overflowW"]) for c in home["cards"] if c["overflowW"] > 1])
        el = await page.query_selector('[data-card="sched"]')
        await el.screenshot(path=str(OUT / "v3603-home-sched-mobile.png"))
        await page.screenshot(path=str(OUT / "v3603-home-full-mobile.png"))

        # 10개국어: 언어를 바꿔 새로 열어 팝업 내용이 그 언어로 나오는지·넘침 0 확인
        lang_fail, hangul_fail = [], []
        for code in ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
            await page.evaluate("(c) => { try { localStorage.setItem('dk.signal.lang', c); localStorage.removeItem('dk.signal.votePop.hide'); } catch(e){} }", code)
            await page.reload(wait_until="networkidle")
            for _ in range(6):
                if await page.evaluate("() => { const m = document.querySelector('#votePop'); return m && !m.hidden; }"):
                    break
                if await page.evaluate(SUP_CLOSE):
                    await page.wait_for_timeout(400)
                    continue
                await page.wait_for_timeout(400)
            await page.wait_for_timeout(500)
            info = await page.evaluate("""() => {
              const bad = [];
              document.querySelectorAll('#votePopList .vp-item, #votePopList .vrank, #votePopList .vmethod, #votePopList .vp-when').forEach(el => {
                if (el.scrollWidth - el.clientWidth > 2) bad.push(el.className + ':' + (el.scrollWidth - el.clientWidth));
              });
              const li = document.querySelector('#votePopList .vp-item');
              return {bad, txt: li ? li.innerText : '', open: !document.querySelector('#votePop').hidden};
            }""")
            print(" ", code, "|", info["txt"].replace("\n", " | ")[:160])
            if info["bad"] or not info["open"]:
                lang_fail.append((code, info["bad"], info["open"]))
            if code != "ko" and any("\uac00" <= ch <= "\ud7a3" for ch in info["txt"]):
                hangul_fail.append((code, info["txt"].replace("\n", " | ")[:120]))
            await page.evaluate("() => { document.querySelector('#votePop').hidden = true; document.body.classList.remove('is-sheet'); }")
        check("10개국어 팝업 가로 넘침 0", not lang_fail, lang_fail)
        check("10개국어 팝업 한글 잔여 0", not hangul_fail, hangul_fail)
        await page.evaluate("() => { try { localStorage.setItem('dk.signal.lang', 'ko'); } catch(e){} }")
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(800)
        if await page.evaluate("() => { const m = document.querySelector('#votePop'); return m && !m.hidden; }"):
            await page.click("#votePopDone")
            await page.wait_for_timeout(500)

        # 캘린더 → 투표 모아보기
        await page.evaluate("() => { const btn = [...document.querySelectorAll('.tab')].find(b => b.getAttribute('data-tab') === 'official'); if (btn) btn.click(); }")
        await page.wait_for_timeout(900)
        await page.evaluate("""() => {
          const b = document.querySelector('[data-official-view="votes"]');
          if (b) b.click();
        }""")
        await page.wait_for_timeout(700)
        votes = await page.evaluate("""() => {
          const open = [...document.querySelectorAll('#votesHost .vote-item.is-open')].map(li => ({
            name: (li.querySelector('.vote-name')||{}).textContent,
            rank: li.querySelector('.vrank') ? li.querySelector('.vrank').innerText : '',
            when: (li.querySelector('.vote-when')||{}).textContent,
            href: (li.querySelector('.vote-link')||{}).getAttribute('href'),
            overflowW: li.scrollWidth - li.clientWidth
          }));
          const shut = [...document.querySelectorAll('#votesHost .vote-item.is-closed')].map(li => ({
            name: (li.querySelector('.vote-name')||{}).textContent,
            rank: !!li.querySelector('.vrank')
          }));
          const badge = document.querySelector('#voteCountBadge');
          return {open, shut, badge: badge ? badge.textContent : '', badgeHidden: badge ? badge.hidden : null};
        }""")
        print(" open:", json.dumps(votes["open"], ensure_ascii=False))
        print(" shut:", json.dumps(votes["shut"], ensure_ascii=False))
        check("투표 모아보기 — 진행 중 본선 1건 + 순위 바", len(votes["open"]) == 1
              and "본선" in (votes["open"][0]["name"] or "") and "%" in (votes["open"][0]["rank"] or ""), votes["open"])
        check("투표 모아보기 — 본선 CTA 주소", votes["open"] and votes["open"][0]["href"] == FINAL_URL)
        check("투표 모아보기 — 예선은 마감 기록(순위 바 없음)", any("예선" in (s["name"] or "") for s in votes["shut"])
              and not any(s["rank"] for s in votes["shut"]), votes["shut"])
        check("투표 모아보기 가로 넘침 없음", all(o["overflowW"] <= 1 for o in votes["open"]))
        card = await page.query_selector("#votesCard")
        await card.screenshot(path=str(OUT / "v3603-votes-mobile.png"))

        # 캘린더 12.20 상세
        await page.evaluate("""() => {
          const b = document.querySelector('[data-official-view="calendar"]');
          if (b) b.click();
        }""")
        await page.wait_for_timeout(800)
        cal = await page.evaluate("""() => {
          const txt = document.body.innerText;
          return {
            hasTitle: txt.indexOf('b.stage 대상 본선 마감 · 도란') > -1,
            hasSub: txt.indexOf('2026 b.stage Awards with FLO · 23:59까지') > -1,
            bars: [...document.querySelectorAll('.cal-bar.cat-vote')].map(b => b.textContent.trim()),
          };
        }""")
        print(" calendar:", json.dumps(cal, ensure_ascii=False))
        check("캘린더에 본선 마감 표기", cal["hasTitle"] or cal["hasSub"], cal)
        check("캘린더 투표 막대에 본선", any("본선" in b for b in cal["bars"]), cal["bars"])
        await page.screenshot(path=str(OUT / "v3603-calendar-mobile.png"))

        real_err = [e for e in errors if 'favicon' not in e.lower()]
        check("모바일 콘솔 오류 0", not real_err, real_err[:3])
        await browser.close()

        # PC 1280×800
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 800}, locale="ko-KR")
        await ctx.add_init_script(INIT_JS)
        page = await ctx.new_page()
        perr = []
        page.on("console", lambda m: perr.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: perr.append(str(e)))
        await page.goto(BASE, wait_until="networkidle")
        for _ in range(6):
            if await page.evaluate("() => { const m = document.querySelector('#votePop'); return m && !m.hidden; }"):
                break
            if await page.evaluate(SUP_CLOSE):
                await page.wait_for_timeout(500)
                continue
            await page.wait_for_timeout(500)
        await page.wait_for_selector("#votePop:not([hidden])", timeout=10000)
        await page.wait_for_timeout(600)
        pcinfo = await page.evaluate("""() => {
          const li = document.querySelector('#votePopList .vp-item');
          const sheet = document.querySelector('#votePop .vp-sheet');
          return {name: (li.querySelector('.vp-name')||{}).textContent,
                  rank: li.querySelector('.vrank') ? li.querySelector('.vrank').innerText : '',
                  overflowW: li.scrollWidth - li.clientWidth,
                  sheetScroll: sheet.scrollHeight <= sheet.clientHeight + 2};
        }""")
        check("PC 팝업 본선 + 순위 바 + 넘침 없음", "본선" in (pcinfo["name"] or "") and "%" in (pcinfo["rank"] or "")
              and pcinfo["overflowW"] <= 1 and pcinfo["sheetScroll"], json.dumps(pcinfo, ensure_ascii=False))
        await page.screenshot(path=str(OUT / "v3603-popup-pc.png"))
        await page.click("#votePopDone")
        await page.wait_for_timeout(700)
        await page.evaluate("""() => {
          const card = document.querySelector('[data-card="sched"]');
          if (card) card.scrollIntoView({block: 'center'});
        }""")
        await page.wait_for_timeout(500)
        pchome = await page.evaluate("""() => {
          const el = [...document.querySelectorAll('#homeSched .hm-ev')].find(e => e.className.indexOf('is-bstage') > -1);
          return el ? {rank: el.querySelector('.vrank') ? el.querySelector('.vrank').innerText : '',
                        overflowW: el.scrollWidth - el.clientWidth} : null;
        }""")
        check("PC 홈 본선 카드 + 넘침 없음", pchome and "%" in (pchome["rank"] or "") and pchome["overflowW"] <= 1,
              json.dumps(pchome, ensure_ascii=False))
        await page.screenshot(path=str(OUT / "v3603-home-pc.png"))
        real_perr = [e for e in perr if 'favicon' not in e.lower()]
        check("PC 콘솔 오류 0", not real_perr, real_perr[:3])
        await browser.close()

    ok = all(r[1] for r in results)
    print("\n%d passed, %d failed" % (sum(1 for r in results if r[1]), sum(1 for r in results if not r[1])))
    print("ALL PASS" if ok else "SOME FAILED")
    return 0 if ok else 1

if __name__ == "__main__":
    proc = start_server()
    try:
        code = asyncio.run(main())
    finally:
        proc.terminate()
    sys.exit(code)
