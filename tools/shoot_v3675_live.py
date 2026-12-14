#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.5 라이브 확인 + X 공지용 캡처 4장 (390×844 @2x)

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_v3675_live.py

결과: downloads/dk-signal/v3675/
  update-popup-ko.png · update-popup-en.png   ← 라이브 진입 팝업(4줄 + 금손 팬 안내)
  x-1-replay.png   영상 › 리플레이 (실제 등록된 5인 솔랭 리플레이)
  x-2-board.png    팬 응원 › 자유게시판
  x-3-ranking.png  굿즈 오픈런 › 랭킹 (게임 › 랭킹 분리)
  x-4-secret.png   주간 한정 시크릿 티켓 — 라이브는 화요일이라 주간 화면이 숨겨져 있어
                   같은 코드를 로컬에서 '월 19:45(예고)' 시계로 띄워 찍습니다(DK_SIM=1).
  report-live.json
"""
import json
import os
import subprocess
import time
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")
from playwright.sync_api import sync_playwright  # noqa: E402

LIVE = "https://dk-signal.vercel.app/"
OUT = "/workspace/downloads/dk-signal/v3675"
ROOT = "/workspace/work/dk-radar"
NODE = "/workspace/.node/bin/node"
PORT = 8798
LOCAL = "http://127.0.0.1:%d" % PORT
PREVIEW_MS = 1797849900000   # 2026-12-21(월) 19:45 KST — 주간 한정 예고 창
OPEN_MS = 1797851100000      # 2026-12-21(월) 20:05 KST — 주간 한정 오픈 창

report = {"url": LIVE, "checks": []}


def check(name, ok, detail=""):
    report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:300]) if detail else ""))


def dismiss_entry(pg):
    """서포트 → 투표 안내를 '오늘 하루 보지 않기'로 걷어내고 업데이트 안내를 띄웁니다."""
    for _ in range(7):
        if pg.evaluate("() => { const m = document.getElementById('upPop'); return !!m && !m.hidden; }"):
            return True
        moved = False
        for sel, btn in (("#supPop", "#supPopHide"), ("#votePop", "#votePopHide")):
            if pg.evaluate("(s) => { const m = document.querySelector(s); return !!m && !m.hidden; }", sel):
                try:
                    pg.click(btn, timeout=2500)
                except Exception:
                    pass
                pg.wait_for_timeout(800)
                moved = True
                break
        if not moved:
            pg.wait_for_timeout(1500)
            if pg.evaluate("() => { const m = document.getElementById('upPop'); return !!m && !m.hidden; }"):
                return True
        pg.evaluate("""() => { try {
            localStorage.removeItem('dk.signal.entryPop.closed');
            localStorage.removeItem('dk.signal.update.seen');
            localStorage.setItem('dk.signal.update.hideUntil', '0');
        } catch (e) {} }""")
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_timeout(4200)
    return pg.evaluate("() => { const m = document.getElementById('upPop'); return !!m && !m.hidden; }")


MEASURE = """
() => {
  const pop = document.getElementById('upPop');
  const sheet = pop.querySelector('.up-sheet');
  return {
    badge: pop.querySelector('.up-badge').innerText.replace(/\\s+/g, ' ').trim(),
    sub: pop.querySelector('.up-sub').innerText.trim(),
    rows: Array.from(pop.querySelectorAll('.up-row')).map(r => ({
      go: r.getAttribute('data-up-go'),
      t: r.querySelector('.up-tx b').innerText.trim(),
      s: r.querySelector('.up-tx span').innerText.trim(),
      bOver: r.querySelector('.up-tx b').scrollHeight - r.querySelector('.up-tx b').clientHeight,
      sOver: r.querySelector('.up-tx span').scrollHeight - r.querySelector('.up-tx span').clientHeight
    })),
    fan: (pop.querySelector('.up-fan') || {}).innerText || '',
    scroll: sheet.scrollHeight, client: sheet.clientHeight,
    height: Math.round(sheet.getBoundingClientRect().height)
  };
}
"""


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--font-render-hinting=none", "--force-color-profile=srgb"])

        def fresh(lang="ko"):
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      color_scheme="dark", locale="ko-KR", timezone_id="Asia/Seoul")
            pg = ctx.new_page()
            pg.goto(LIVE, wait_until="domcontentloaded", timeout=60000)
            pg.wait_for_timeout(2500)
            pg.evaluate("(l) => { try { localStorage.clear(); localStorage.setItem('dk.signal.lang', l); } catch (e) {} }", lang)
            pg.reload(wait_until="domcontentloaded")
            pg.wait_for_timeout(5000)
            return ctx, pg

        # ---------- 1) 진입 팝업 (ko · en) ----------
        for lang, name in (("ko", "update-popup-ko.png"), ("en", "update-popup-en.png")):
            ctx, pg = fresh(lang)
            shown = dismiss_entry(pg)
            check("라이브 v3.67.5 업데이트 안내 팝업이 뜬다 (%s)" % lang, shown)
            if shown:
                pg.wait_for_timeout(500)
                m = pg.evaluate(MEASURE)
                report.setdefault("popup", {})[lang] = m
                check("%s 배지에 버전 숫자가 없다" % lang, m["badge"].startswith("✨") and "v3." not in m["badge"], m["badge"])
                check("%s 4줄 · 내부 스크롤 없음" % lang, len(m["rows"]) == 4 and m["scroll"] - m["client"] <= 1 and
                      all(r["bOver"] <= 0 and r["sOver"] <= 0 for r in m["rows"]),
                      "%s/%s · %s" % (m["scroll"], m["client"], [r["t"][:14] for r in m["rows"]]))
                check("%s 금손 팬 안내 줄" % lang, len(m["fan"].strip()) > 8, m["fan"])
                pg.screenshot(path=os.path.join(OUT, name))
                print("shot " + name)

            # ---------- 2) X 캡처 — 팝업을 닫고 각 화면 ----------
            if lang == "ko":
                pg.click("#upPopOk")
                pg.wait_for_timeout(900)

                # ① 영상 › 리플레이
                pg.click('#navTabs [data-tab="video"]') if pg.query_selector('#navTabs [data-tab="video"]') \
                    else pg.click('[data-tab="video"]')
                pg.wait_for_timeout(900)
                pg.click('[data-video-view="replay"]')
                pg.wait_for_timeout(900)
                try:
                    pg.wait_for_selector("#rpGrid .rp-item, #rpGrid a, #rpGrid button", timeout=20000)
                except Exception:
                    pass
                pg.wait_for_timeout(1500)
                n = pg.evaluate("() => document.querySelectorAll('#rpGrid .rp-item, #rpGrid a, #rpGrid button').length")
                check("리플레이 목록에 실제 항목이 보인다", n > 0, n)
                pg.evaluate("() => window.scrollTo(0, 0)")
                pg.wait_for_timeout(400)
                pg.screenshot(path=os.path.join(OUT, "x-1-replay.png"))
                print("shot x-1-replay.png")

                # ② 팬 응원 › 자유게시판 — 라이브에 아직 글이 0개라, 오픈의 얼굴인 '글쓰기' 화면으로
                pg.click('[data-tab="cheer"]')
                pg.wait_for_timeout(900)
                try:
                    pg.click('[data-fc-view="board"]', timeout=6000)
                except Exception:
                    pass
                pg.wait_for_timeout(2200)
                board_ok = pg.evaluate("() => { const p = document.getElementById('fcPaneBoard'); return !!p && !p.hidden; }")
                check("자유게시판 칸이 열린다", board_ok)
                # 라이브 게시판은 아직 글 0개 — 빈 보드 컷도 함께 남겨 둡니다(선택용)
                pg.evaluate("() => window.scrollTo(0, 0)")
                pg.wait_for_timeout(400)
                pg.screenshot(path=os.path.join(OUT, "x-2b-board-empty.png"))
                try:
                    pg.click('#bdWrite', timeout=6000)
                except Exception as e:
                    check("글쓰기 시트 열기", False, e)
                pg.wait_for_timeout(1400)
                sheet_open = pg.evaluate("() => { const s = document.getElementById('bdSheet'); return !!s && s.getAttribute('aria-hidden') !== 'true'; }")
                check("글쓰기 시트가 보인다", sheet_open)
                pg.screenshot(path=os.path.join(OUT, "x-2-board.png"))
                print("shot x-2-board.png")
            ctx.close()

        # ---------- 3) ③ 굿즈 오픈런 › 랭킹 ----------
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  color_scheme="dark", locale="ko-KR", timezone_id="Asia/Seoul")
        pg = ctx.new_page()
        pg.goto(LIVE + "games/goods.html?embed=1&theme=dark&lang=ko", wait_until="domcontentloaded", timeout=60000)
        pg.wait_for_timeout(5000)
        try:
            pg.click('[data-gview="rank"]', timeout=8000)
        except Exception as e:
            check("굿즈 랭킹 탭으로 이동", False, e)
        pg.wait_for_timeout(3000)
        rank = pg.evaluate("() => { const p = document.getElementById('rankPane'); return p ? {hidden: p.hidden, n: p.querySelectorAll('.gr-row, li').length, txt: p.innerText.slice(0, 160)} : null; }")
        check("굿즈 오픈런 랭킹 화면이 보인다", bool(rank and not rank["hidden"]), rank)
        pg.screenshot(path=os.path.join(OUT, "x-3-ranking.png"))
        print("shot x-3-ranking.png")
        ctx.close()

        # ---------- 4) ④ 주간 한정 시크릿 티켓 (로컬 · 월 19:45 예고 시계) ----------
        env = dict(os.environ)
        env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_SIM": "1"})
        srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=ROOT, env=env,
                               stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
        try:
            for _ in range(80):
                try:
                    urllib.request.urlopen(LOCAL + "/api/config", timeout=2).read()
                    break
                except Exception:
                    time.sleep(0.25)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      color_scheme="dark", locale="ko-KR", timezone_id="Asia/Seoul")
            pg = ctx.new_page()
            pg.goto(LOCAL + "/games/goods.html?embed=1&theme=dark&lang=ko&wn=%d" % OPEN_MS,
                    wait_until="domcontentloaded", timeout=60000)
            pg.wait_for_timeout(5000)
            try:
                # 오픈 창에서는 카드의 '지금 도전' → 대기열 → 보안숫자 화면으로 들어갑니다
                pg.click('#wkc [data-w3="open"]', timeout=6000)
            except Exception as e:
                check("주간 한정 카드 열기", False, e)
            pg.wait_for_timeout(6500)
            st = pg.evaluate("() => { const s = document.getElementById('scr-week'); return s ? {hidden: s.hidden, txt: s.innerText.replace(/\\n+/g, ' | ').slice(0, 200)} : null; }")
            check("주간 한정 시크릿 티켓 화면이 보인다", bool(st and not st["hidden"]), st)
            pg.screenshot(path=os.path.join(OUT, "x-4-secret.png"))
            print("shot x-4-secret.png")
            ctx.close()
        finally:
            srv.terminate()
            try:
                srv.wait(timeout=5)
            except Exception:
                srv.kill()

        browser.close()

    with open(os.path.join(OUT, "report-live.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    bad = [c["name"] for c in report["checks"] if not c["ok"]]
    print("\n== live shots == %d passed, %d failed" % (len(report["checks"]) - len(bad), len(bad)))
    if bad:
        print("failed: " + " | ".join(bad))


if __name__ == "__main__":
    main()
