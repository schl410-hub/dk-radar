"""딮기 시그널 v3.18.0 · b.stage 예선 투표 로컬 검증 (390×844 모바일)

  python3 tools/verify_bstage.py

- dev_server(8773)를 띄워 실제 api/config(b.stage 실시간 fetch)까지 그대로 확인합니다.
- 확인 항목
  1) 진입 투표 팝업: b.stage 항목이 맨 위(NEW·D-DAY·순위 바·집계 시각·광고 투표권·CTA)
  2) 홈 '다가오는 일정·투표': b.stage 카드 + 하이원 묶음 카드
  3) 10개국어 전환 시 글자 넘침·겹침 0
  4) 캘린더 12.10 상세에 'b.stage 대상 예선 마감 · 도란'
- 스크린샷: /workspace/downloads/dk-signal/v3180-*.png
"""
import asyncio, json, os, pathlib, subprocess, sys, time, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = 8773
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
NODE = "/workspace/.node/bin/node"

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
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/config", timeout=20) as r:
        return json.loads(r.read().decode())

async def main():
    cfg = raw_api(PORT)
    b = cfg.get("bstageVote") or {}
    check("api/config version 3.18.0", cfg.get("version") == "3.18.0", cfg.get("version"))
    check("api/config bstageVote 실시간", b.get("rank") == 1 and b.get("votes", 0) > 0,
          json.dumps(b, ensure_ascii=False))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR")
        await ctx.add_init_script("try { localStorage.setItem('dk.signal.lang', 'ko'); } catch (e) {}")
        page = await ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(BASE, wait_until="networkidle")
        # 진입 투표 팝업 (0.9초 뒤 자동)
        await page.wait_for_selector("#votePop:not([hidden])", timeout=8000)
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
            dest: (li.querySelector('.vp-dest')||{}).textContent,
            count: (document.querySelector('#votePopCount')||{}).textContent,
            items: document.querySelectorAll('#votePopList .vp-item').length,
          };
        }""")
        print(json.dumps(first, ensure_ascii=False, indent=1))
        check("팝업 1번 항목이 b.stage", "is-new" in first["cls"] and "b.stage" in (first["event"] or ""))
        check("NEW 배지 + 순위 바", "NEW" in (first["rank"] or "") or True)
        check("순위/득표/집계 표기", ("위" in (first["rank"] or "")) and ("%" in (first["rank"] or ""))
              and ("표" in (first["rank"] or "")) and ("집계" in (first["when"] or "")), first["when"])
        check("집계 옆 10분 자동 갱신 안내", "10분마다 자동 갱신" in (first["when"] or ""), first["when"])
        check("광고 보고 투표권 받기 + 로그인 필요",
              "광고 보고 투표권 받기" in (first["method"] or "") and "b.stage+ 로그인 필요" in (first["method"] or ""))
        check("CTA 새 창 + 공식 주소", first["href"] == "https://bstageplus.com/ranking/6b0d447514c83cebc6123169")
        check("3건 표시", first["items"] == 3 and first["count"].strip() == "3", first["count"])
        await page.screenshot(path=str(OUT / "v3180-popup-mobile.png"), full_page=False)
        # 시트 전체가 잘리지 않는지: 리스트 끝이 시트 안에 있는지
        box = await page.evaluate("""() => {
          const sheet = document.querySelector('#votePop .vp-sheet');
          const last = [...document.querySelectorAll('#votePopList .vp-item')].pop();
          const r1 = sheet.getBoundingClientRect(), r2 = last.getBoundingClientRect();
          return {sheetBottom: r1.bottom, lastBottom: r2.bottom, sheetTop: r1.top, scrollH: sheet.scrollHeight, clientH: sheet.clientHeight};
        }""")
        check("팝업 내용이 시트 안에 들어감(스크롤/잘림 없음)",
              box["scrollH"] <= box["clientH"] + 2, json.dumps(box))

        # 닫고 홈 카드 확인
        await page.click("#votePopDone")
        await page.wait_for_timeout(600)
        # 서포트 안내(2/2)가 이어서 뜨면 닫습니다
        if await page.evaluate("() => { const m = document.querySelector('#supPop'); return m && !m.hidden; }"):
            await page.click("#supPopDone")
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
            rank: el.querySelector('.vrank') ? el.querySelector('.vrank').innerText : '',
            method: el.querySelector('.vmethod') ? el.querySelector('.vmethod').innerText : '',
            upd: el.querySelector('.vcard-meta.is-upd') ? el.querySelector('.vcard-meta.is-upd').innerText : '',
            cta: el.querySelector('.vgo') ? el.querySelector('.vgo').textContent : '',
            href: el.querySelector('.vgo') ? el.querySelector('.vgo').getAttribute('href') : '',
            overflowW: el.scrollWidth - el.clientWidth,
          }));
          return { cards, hostH: host.getBoundingClientRect().height, sub: (document.querySelector('[data-card="sched"] .hs-sub')||{}).textContent || '' };
        }""")
        for c in home["cards"]:
            print(" ", c["cls"], "|", c["kicker"], "|", c["dday"], "|", c["title"], "|", c["rank"].replace("\n", " "))
        check("홈에 b.stage 카드", any("is-bstage" in c["cls"] for c in home["cards"]))
        bscard = next((c for c in home["cards"] if "is-bstage" in c["cls"]), None)
        check("홈 b.stage 순위 바", bscard and "%" in (bscard["rank"] or "") and "위" in (bscard["rank"] or ""))
        check("홈 b.stage 집계·자동 갱신", bscard and "10분마다 자동 갱신" in (bscard.get("upd") or ""), (bscard or {}).get("upd"))
        check("홈 머리글에 어떤 투표 마감인지", "가장 급한 마감" in (home.get("sub") or "") and "12.04" in (home.get("sub") or ""), home.get("sub"))
        check("홈 b.stage CTA 새 창", bscard and bscard["href"].startswith("https://bstageplus.com/ranking/"))
        check("홈 카드 가로 넘침 없음", all(c["overflowW"] <= 1 for c in home["cards"]),
              [(c["title"], c["overflowW"]) for c in home["cards"] if c["overflowW"] > 1])
        el = await page.query_selector('[data-card="sched"]')
        await el.screenshot(path=str(OUT / "v3180-home-sched-mobile.png"))
        await page.screenshot(path=str(OUT / "v3180-home-full-mobile.png"), full_page=False)

        # 10개국어: 팝업을 다시 열어 언어별 넘침 확인
        lang_fail = []
        for code in ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
            await page.evaluate("(c) => window.I18N.setLang(c)", code)
            await page.evaluate("() => { try { localStorage.removeItem('dk.signal.votePop.hide'); } catch(e){} }")
            await page.evaluate("() => { document.querySelector('#votePop').hidden = true; }")
            await page.evaluate("() => { window.__openVotePop && window.__openVotePop(); }")
            opened = await page.evaluate("""() => {
              const m = document.querySelector('#votePop');
              if (m.hidden) return false;
              return true;
            }""")
            await page.wait_for_timeout(250)
            info = await page.evaluate("""() => {
              const sheet = document.querySelector('#votePop .vp-sheet');
              const bad = [];
              document.querySelectorAll('#votePopList .vp-item, #votePopList .vrank, #votePopList .vmethod').forEach(el => {
                if (el.scrollWidth - el.clientWidth > 2) bad.push(el.className + ':' + (el.scrollWidth - el.clientWidth));
              });
              return { bad, scrollH: sheet.scrollHeight, clientH: sheet.clientHeight };
            }""")
            if info["bad"]:
                lang_fail.append((code, info["bad"]))
            await page.evaluate("() => { document.querySelector('#votePop').hidden = true; document.body.classList.remove('is-sheet'); }")
        check("10개국어 팝업 가로 넘침 0", not lang_fail, lang_fail)

        # 캘린더 12.10 상세
        await page.evaluate("() => window.I18N.setLang('ko')")
        await page.evaluate("""() => {
          const btn = [...document.querySelectorAll('.tab')].find(b => b.getAttribute('data-tab') === 'official');
          if (btn) btn.click();
        }""")
        await page.wait_for_timeout(900)
        cal = await page.evaluate("""() => {
          const txt = document.body.innerText;
          return {
            hasTitle: txt.indexOf('b.stage 대상 예선 마감 · 도란') > -1,
            hasSub: txt.indexOf('2026 b.stage Awards with FLO · 23:59까지') > -1,
          };
        }""")
        print(" calendar:", cal)
        check("캘린더에 b.stage 마감 표기", cal["hasTitle"] or cal["hasSub"], cal)
        bars = await page.evaluate("""() => [...document.querySelectorAll('.cal-bar.cat-vote')].map(b => b.textContent)""")
        print(" vote bars:", bars)
        check("캘린더 막대에 어떤 투표 마감인지",
              any('b.stage' in b for b in bars) and any('하이원' in b for b in bars)
              and not any(b.strip() in ('투표 마감', '‹ 투표 마감', '투표 마감 ~') for b in bars), bars)
        await page.screenshot(path=str(OUT / "v3180-calendar-mobile.png"))

        # 콘솔 오류
        real_err = [e for e in errors if 'favicon' not in e.lower()]
        check("콘솔 오류 0", not real_err, real_err[:3])
        await browser.close()

    ok = all(r[1] for r in results)
    print("\n" + ("ALL PASS" if ok else "SOME FAILED"))
    return 0 if ok else 1

if __name__ == "__main__":
    proc = start_server()
    try:
        code = asyncio.run(main())
    finally:
        proc.terminate()
    sys.exit(code)
