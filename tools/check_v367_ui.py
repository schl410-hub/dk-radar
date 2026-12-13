#!/usr/bin/env python3
"""v3.67.0 📋 자유게시판 — 4칸 탭 회귀 · 칸 이동 · 좁은 화면 넘침 검증

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v367_ui.py
"""
import asyncio
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.request

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v367")
NODE = "/workspace/.node/bin/node"
PORT = 8794
BASE = "http://127.0.0.1:%d" % PORT

problems = []


def bad(msg):
    problems.append(msg)
    print("FAIL " + msg)


def good(msg):
    print("PASS " + msg)


async def pills(page):
    return await page.evaluate("""() => {
      const bar = document.querySelector('#fcTabs');
      const out = {barScroll: bar.scrollWidth, barClient: bar.clientWidth, tabs: []};
      document.querySelectorAll('#fcTabs .fp').forEach(function (b) {
        const t = b.querySelector('.fp-t');
        out.tabs.push({label: t.textContent, overflow: t.scrollWidth - t.clientWidth,
                       tab: b.scrollWidth - b.clientWidth});
      });
      return out;
    }""")


async def check_width(page, w, code, tag):
    await page.set_viewport_size({"width": w, "height": 844})
    await page.evaluate("window.I18N.setLang('%s')" % code)
    await page.wait_for_timeout(650)
    m = await pills(page)
    over = [t for t in m["tabs"] if t["overflow"] > 1 or t["tab"] > 1]
    if m["barScroll"] - m["barClient"] > 1 or over:
        bad("%s %dpx 서브탭 넘침 %s" % (code, w, json.dumps(m, ensure_ascii=False)))
    else:
        good("%s %dpx 4칸 서브탭 넘침 0" % (code, w))


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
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
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx.add_init_script("""
              try {
                localStorage.setItem('dk.signal.lang','ko');
                localStorage.setItem('dk.signal.update.seen','3.67.0');
                var d = new Date();
                var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
                localStorage.setItem('dk.signal.entryPop.closed', today);
                localStorage.setItem('dk.signal.supPop.hide', today);
                localStorage.setItem('dk.signal.votePop.hide', today);
              } catch (e) {}
            """)
            page = await ctx.new_page()
            await page.goto(BASE + "/?tab=cheer&sub=cheer", wait_until="load")
            await page.wait_for_selector('#fcPaneCheer:not([hidden])', timeout=15000)
            await page.wait_for_timeout(700)

            st = await page.evaluate("""() => ({
              cover: !document.querySelector('#bkCover').hidden,
              cheer: !document.querySelector('#fcPaneCheer').hidden,
              board: !document.querySelector('#fcPaneBoard').hidden,
              pl: !document.querySelector('#fcPanePlaylist').hidden,
              book: !document.querySelector('#fcPaneBook').hidden
            })""" % ())
            if st["cover"] and st["cheer"] and not st["board"]:
                good("응원·질문 칸: 테마 배너 보임 · 다른 칸 숨김")
            else:
                bad("응원·질문 칸 초기 상태가 다름 %s" % st)

            # 자유게시판으로
            await page.click('[data-fc-view="board"]')
            await page.wait_for_selector('#fcPaneBoard:not([hidden])', timeout=8000)
            await page.wait_for_timeout(600)
            st = await page.evaluate("""() => ({
              cover: !document.querySelector('#bkCover').hidden,
              board: !document.querySelector('#fcPaneBoard').hidden,
              empty: !document.querySelector('#bdEmpty').hidden,
              saved: localStorage.getItem('dk.signal.cheerView')
            })""" % ())
            if not st["cover"] and st["board"]:
                good("자유게시판: 테마 배너 숨김 · 게시판 보임")
            else:
                bad("자유게시판 칸 상태가 다름 %s" % st)
            if st["empty"]:
                good("빈 게시판 안내 문구 보임")
            else:
                bad("빈 게시판 안내가 안 보임")
            if st["saved"] == 'board':
                good("마지막 칸 기억(board)")
            else:
                bad("마지막 칸 기억이 board 가 아님: %s" % st["saved"])

            # 플레이리스트 · 메시지북 (기존 칸 회귀)
            for view, sel in (("playlist", '#fcPanePlaylist'), ("book", '#fcPaneBook'), ("cheer", '#fcPaneCheer')):
                await page.click('[data-fc-view="%s"]' % view)
                await page.wait_for_timeout(900)
                vis = await page.evaluate("(s) => !document.querySelector(s).hidden", sel)
                cover = await page.evaluate("() => !document.querySelector('#bkCover').hidden")
                if vis and cover:
                    good("%s 칸: 보임 + 테마 배너 복귀" % view)
                else:
                    bad("%s 칸 표시가 다름 (vis=%s cover=%s)" % (view, vis, cover))

            # 새로고침하면 마지막 칸(board)로 열리는지
            await page.click('[data-fc-view="board"]')
            await page.wait_for_timeout(500)
            await page.goto(BASE + "/?tab=cheer", wait_until="load")
            await page.wait_for_selector('#fcPaneBoard:not([hidden])', timeout=15000)
            good("새로고침해도 자유게시판 칸 유지")

            # 좁은 화면 · 여러 언어 넘침
            for w in (320, 360, 390):
                for code in ("ko", "en", "th", "vi", "ja", "pt"):
                    await check_width(page, w, code, "tabs")

            # 데스크톱 폭에서 게시판 레이아웃
            await page.set_viewport_size({"width": 1280, "height": 900})
            await page.evaluate("window.I18N.setLang('ko')")
            await page.wait_for_timeout(800)
            await page.screenshot(path=str(OUT / "v367-board-desktop-ko.png"))
            await b.close()
        print("\n== check v367 ui ==")
        if problems:
            print("PROBLEMS:")
            for x in problems:
                print(" - " + x)
            return 1
        print("OK — 4칸 탭·칸 이동·좁은 화면 넘침 0")
        return 0
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
