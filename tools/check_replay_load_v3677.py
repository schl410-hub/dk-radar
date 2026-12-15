#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.7 📺 저장된 '영상 › 리플레이' 화면으로 앱을 새로 열어도 리플레이 카드가 뜨는지 검증

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_replay_load_v3677.py

수아 님 제보(12-15): state.videoView 가 'replay' 로 저장된 채 앱을 새로 열면
renderVideoPanel() → renderReplayPane() 만 돌고 loadReplays() 가 불리지 않아
REPLAYS.data === null 인 빈 칸으로 남았습니다.

검사
 ① app.js renderVideoPanel 이 'replay' 화면에서 loadReplays(false) 를 부른다(정적)
 ② localStorage videoView=replay 로 새로 열면 → 9장 카드 · 빈 안내 숨김 · 칸 보임
 ③ 곧바로 '영상' 탭을 눌러도 9장 그대로(중복 요청 없음)
 ④ 다른 화면(live)으로 저장된 기기는 예전처럼 리플레이 요청을 보내지 않는다
결과: downloads/dk-signal/v3677/*.png · check-local.json
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.request

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3677")
NODE = "/workspace/.node/bin/node"
PORT = 8798
BASE = "http://127.0.0.1:%d" % PORT
WANT = 9

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:220]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:400]) if detail else ""))


def static_checks():
    app = (ROOT / "app.js").read_text(encoding="utf-8")
    body = app.split("function renderVideoPanel() {", 1)[1].split("\n  }", 1)[0]
    check("① renderVideoPanel 에서 'replay' 화면이면 loadReplays(false) 를 부른다",
          "loadReplays(false)" in body and "videoViewName(state.videoView) === 'replay'" in body)
    check("① REPLAYS.data 가드(이미 받았으면 다시 부르지 않음)", "!REPLAYS.data" in body)
    check("① setVideoView 쪽 호출은 그대로", "if (state.videoView === 'replay') { renderReplayPane(); loadReplays(false); }" in app)


async def inject_replays(route):
    """`?replays=1` 응답은 {ok, replays:{}} 뿐입니다(players 없음).
    그래서 일반 /api/solo 의 경기 목록에서 테스트용 리플레이 색인 9개를 만들어 그 응답으로 돌려줍니다."""
    url = route.request.url
    if "replays=1" not in url:
        resp = await route.fetch()
        await route.fulfill(response=resp)
        return
    resp = await route.fetch(url=BASE + "/api/solo")
    try:
        data = await resp.json()
    except Exception:
        await route.fulfill(status=200, headers={"content-type": "application/json; charset=utf-8"},
                            body=json.dumps({"ok": True, "replays": {}}))
        return
    replays = {}
    n = 0
    for p in (data.get("players") or []):
        for i, m in enumerate((p.get("matches") or [])[:3]):
            if n >= WANT:
                break
            mid = m.get("matchId") or "KR_T_%s_%d" % (p.get("key"), i)
            replays[mid] = {
                "videoId": "TESTVID%d" % n,
                "url": "https://www.youtube.com/watch?v=TESTVID%d" % n,
                "durationSec": 1661,
                "uploadedAt": "2026-12-14T12:%02d:00Z" % n,
                "player": p.get("key"),
            }
            n += 1
    await route.fulfill(status=200, headers={"content-type": "application/json; charset=utf-8"},
                        body=json.dumps({"ok": True, "source": "test", "count": len(replays),
                                         "replays": replays}, ensure_ascii=False))


SEED = """
(opts) => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.setItem('dk.signal.update.seen', '3.67.7');
    localStorage.setItem('dk.signal.entryPop.closed', '1');
    localStorage.setItem('dk.signal.lang', 'ko');
    localStorage.setItem('dk.signal.videoView', opts.view);
  } catch (e) {}
}
"""

MEASURE = """
() => {
  const grid = document.getElementById('rpGrid');
  const pane = document.getElementById('videoPaneReplay');
  const empty = document.getElementById('rpEmpty');
  const cnt = document.getElementById('rpCount');
  return {
    cards: grid ? grid.querySelectorAll('.rp-item').length : -1,
    paneShown: !!pane && !pane.hidden,
    paneHidden: !!pane && pane.hidden,
    emptyHidden: !!empty && empty.hidden,
    count: cnt ? cnt.innerText.trim() : '',
    firstCard: grid && grid.querySelector('.rp-item') ? grid.querySelector('.rp-item').innerText.trim().split('\\n')[0] : '',
    gridHtml: grid ? grid.innerHTML.length : 0
  };
}
"""

DISMISS = """
() => {
  ['supPop', 'votePop', 'upPop', 'entryPop'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
}
"""


async def dismiss(page):
    for _ in range(3):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    static_checks()

    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_ALLOW_MEMORY_STORE": "1"})
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    report = {}
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)

        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])

            # ---------- ② 저장된 화면 = replay 로 새로 열기 ----------
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            calls = {"n": 0}

            async def counted(route):
                if "replays=1" in route.request.url:
                    calls["n"] += 1
                await inject_replays(route)

            await ctx.route("**/api/solo*", counted)
            page = await ctx.new_page()
            await page.goto(BASE + "/", wait_until="load")
            await page.evaluate(SEED, {"view": "replay"})
            await page.reload(wait_until="load")
            await page.wait_for_timeout(1500)
            await dismiss(page)
            try:
                await page.wait_for_function(
                    "() => document.querySelectorAll('#rpGrid .rp-item').length >= %d" % WANT, timeout=20000)
            except Exception:
                pass
            m = await page.evaluate(MEASURE)
            report["cold_open_replay"] = m
            report["replay_requests"] = calls["n"]
            check("② 새로 열었을 때 리플레이 카드 %d장" % WANT, m["cards"] == WANT, m)
            check("② 리플레이 칸이 보인다(저장된 화면 그대로)", m["paneShown"], m)
            check("② 빈 안내(rpEmpty) 숨김", m["emptyHidden"], m)
            check("② 머리말 개수 문구 있음", bool(m["count"]), m["count"])
            check("② replays 색인 요청이 실제로 나갔다", calls["n"] >= 1, calls["n"])
            await page.screenshot(path=str(OUT / "cold-open-replay.png"))

            # ---------- ③ 영상 탭으로 들어와도 그대로 ----------
            await page.click('.tab[data-tab="video"]')
            await page.wait_for_timeout(900)
            await dismiss(page)
            m2 = await page.evaluate(MEASURE)
            report["after_video_tab"] = m2
            report["replay_requests_after"] = calls["n"]
            check("③ 영상 탭 진입 후에도 카드 %d장" % WANT, m2["cards"] == WANT, m2)
            check("③ 중복 요청 없음(총 요청 1회)", calls["n"] == 1, calls["n"])
            await page.screenshot(path=str(OUT / "video-tab-replay.png"))

            # ---------- ④ 다른 화면(live) 저장 기기는 요청하지 않는다 ----------
            ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            calls2 = {"n": 0}

            async def counted2(route):
                if "replays=1" in route.request.url:
                    calls2["n"] += 1
                await inject_replays(route)

            await ctx2.route("**/api/solo*", counted2)
            page2 = await ctx2.new_page()
            await page2.goto(BASE + "/", wait_until="load")
            await page2.evaluate(SEED, {"view": "live"})
            await page2.reload(wait_until="load")
            await page2.wait_for_timeout(2200)
            await dismiss(page2)
            check("④ live 화면 기기는 replays 색인을 부르지 않는다", calls2["n"] == 0, calls2["n"])

            await b.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    (OUT / "check-local.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n== v3.67.7 replay-load check == %d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("failed: " + " | ".join(failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
