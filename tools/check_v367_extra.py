#!/usr/bin/env python3
"""v3.67.0 — 업데이트 안내 팝업(📋 바로가기) + 신고 흐름 화면 검증 (로컬)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v367_extra.py
"""
import asyncio
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
NODE = "/workspace/.node/bin/node"
PORT = 8795
BASE = "http://127.0.0.1:%d" % PORT
problems = []
_n = [0]


def api(path, method="GET", body=None):
    _n[0] += 1
    h = {"Content-Type": "application/json", "X-Forwarded-For": "198.51.100.%d" % (_n[0] % 200 + 10)}
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    with urllib.request.urlopen(r, timeout=20) as res:
        return json.loads(res.read() or "null")


async def main():
    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_E2E_TRANSLATE": "1"})
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)
        post = api("/api/cheer", "POST", {
            "action": "boardPost", "cat": "talk", "title": "신고 흐름 확인용 글",
            "text": "이 글은 신고 팝업 확인용이에요", "nick": "테스터", "lang": "ko", "device": "rep-seed"
        })["item"]

        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx.add_init_script("""
              try {
                localStorage.setItem('dk.signal.lang','ko');
                localStorage.removeItem('dk.signal.update.seen');
                var d = new Date();
                var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
                localStorage.setItem('dk.signal.supPop.hide', today);
                localStorage.setItem('dk.signal.votePop.hide', today);
              } catch (e) {}
            """)
            page = await ctx.new_page()
            await page.goto(BASE + "/?tab=feed", wait_until="load")
            await page.wait_for_selector('#upPop:not([hidden])', timeout=15000)
            up = await page.evaluate("""() => {
              const m = document.querySelector('#upPop');
              return {ver: (document.querySelector('#upPopVer')||{}).textContent,
                      rows: [...m.querySelectorAll('.up-row')].map(function (r) {
                        return r.getAttribute('data-up-go') + ' | ' + r.innerText.replace(/\\n/g, ' / ').slice(0, 60);
                      })};
            }""")
            print("update popup:", json.dumps(up, ensure_ascii=False, indent=1))
            if up["ver"] != 'v3.67.0':
                problems.append("업데이트 팝업 버전이 v3.67.0 이 아님: %s" % up["ver"])
            if not up["rows"] or up["rows"][0].split(' | ')[0] != 'board':
                problems.append("업데이트 팝업 첫 줄이 자유게시판 바로가기가 아님: %s" % up["rows"])
            await page.screenshot(path=str(OUT_DIR / "v367-update-popup.png"))
            await page.click('.up-row[data-up-go="board"]')
            await page.wait_for_selector('#fcPaneBoard:not([hidden])', timeout=15000)
            print("PASS 업데이트 팝업 → 자유게시판 바로가기")

            # 신고 흐름
            await page.wait_for_selector('.bd-post', timeout=15000)
            await page.click('.bd-post [data-bd-report]')
            await page.wait_for_selector('#fcReport.is-open .fc-report-panel', timeout=8000)
            tgt = await page.evaluate("() => document.querySelector('#fcReportTarget').innerText")
            print("report target:", tgt.replace("\n", " / "))
            if '자유게시판' not in tgt:
                problems.append("신고 팝업 대상에 자유게시판 표시가 없음: %s" % tgt)
            await page.click('#fcReasons [data-fc-reason="spam"]')
            await page.click('#fcReportSend')
            await page.wait_for_timeout(1500)
            msg = await page.evaluate("() => (document.querySelector('#bdMsg')||{}).textContent || ''")
            print("board msg:", msg)
            if '신고' not in msg:
                problems.append("신고 접수 뒤 게시판 안내가 없음: %s" % msg)
            await page.screenshot(path=str(OUT_DIR / "v367-board-reported.png"))

            # 신고 3건 → 자동 숨김은 서버 검증(check_v367_board.py)에서 확인
            await b.close()
        print("\n== check v367 extra ==")
        if problems:
            print("PROBLEMS:")
            for x in problems:
                print(" - " + x)
            return 1
        print("OK — 업데이트 팝업 · 신고 흐름 확인")
        return 0
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


OUT_DIR = pathlib.Path("/workspace/downloads/dk-signal/v367")
OUT_DIR.mkdir(parents=True, exist_ok=True)

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
