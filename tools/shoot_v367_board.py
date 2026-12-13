#!/usr/bin/env python3
"""v3.67.0 📋 팬 자유게시판 — 로컬 화면 검증 + 스크린샷 (390×844 · @2x)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/shoot_v367_board.py

· 로컬 dev_server(메모리 저장소)에 글 몇 개를 심고, 앱을 그대로 띄워 확인합니다.
· 확인: 4칸 서브탭 넘침 0 · 글/댓글/♥/번역/기록 배지 렌더 · 글쓰기 시트 · 10개국어 문구
"""
import asyncio
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.request
import urllib.error

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v367")
NODE = "/workspace/.node/bin/node"
PORT = 8793
BASE = "http://127.0.0.1:%d" % PORT

_n = [0]


def req(path, method="GET", body=None):
    _n[0] += 1
    h = {"Content-Type": "application/json", "X-Forwarded-For": "203.0.113.%d" % (_n[0] % 200 + 20)}
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as res:
            return json.loads(res.read() or "null")
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, path, e.read().decode("utf-8")[:300])
        raise


def seed():
    made = []
    made.append(req("/api/cheer", "POST", {
        "action": "boardPost", "cat": "game",
        "title": "도란 비루스는 진짜 봐야 하는 픽인 듯",
        "text": "라인전에서 CS 격차 벌리는 각이 예술이에요. 이번 주 내내 비루스만 나오는 거 아닌지 모르겠네요 ㅋㅋ 다들 어느 쪽 보셨어요?",
        "nick": "도란만바라봄", "tag": "0426", "titleId": "t015", "badgeText": "환승 금지 구역",
        "lang": "ko", "device": "seed-1"
    })["item"])
    time.sleep(0.2)
    made.append(req("/api/cheer", "POST", {
        "action": "boardPost", "cat": "guide",
        "title": "롤파크 티켓팅 보통 난이도 팁 정리해봤어요",
        "text": "연습 10판 하면서 느낀 건데, 대기열 빠지자마자 관람일 회차에서 바로 새로고침하는 게 제일 중요해요. 취켓팅은 1~1.4초 승부라 손가락 위치를 미리 잡아두세요.",
        "nick": "티켓팅연습중", "tag": "7712", "titleId": "t003", "badgeText": "취소분 스나이퍼",
        "lang": "ko", "device": "seed-2",
        "record": {"game": "ticketing", "mode": "chaos", "sec": 3.4}
    })["item"])
    time.sleep(0.2)
    made.append(req("/api/cheer", "POST", {
        "action": "boardPost", "cat": "talk",
        "title": "굿즈 오픈런 처음 성공했어요 🏆",
        "text": "정각에 맞춰서 새로고침 눌렀더니 진짜 되더라고요. 손 떨려서 결제 버튼 세 번 눌렀습니다.",
        "nick": "딜라이트민트", "tag": "3305", "titleId": "s101", "badgeText": "딮붕이1",
        "lang": "ko", "device": "seed-3",
        "record": {"game": "goods", "mode": "practice", "sec": 3.4, "rank": 12}
    })["item"])
    time.sleep(0.2)
    time.sleep(0.2)
    made.append(req("/api/cheer", "POST", {
        "action": "boardPost", "cat": "solo",
        "title": "Doran's solo queue is insane today",
        "text": "He is smurfing in challenger right now, go watch the stream!",
        "nick": "doranfan", "lang": "en", "device": "seed-6"
    })["item"])
    pid = made[0]["id"]
    req("/api/cheer", "POST", {
        "action": "boardComment", "id": pid,
        "text": "저도 이번 주 내내 비루스만 봤어요 ㅋㅋ CS 차이 보는 재미가 있죠",
        "nick": "카나비팬", "tag": "5518", "lang": "ko", "device": "seed-4"
    })
    req("/api/cheer", "POST", {
        "action": "boardComment", "id": pid,
        "text": "Great tips!! I always fail at the payment step 😭",
        "nick": "kanabi_fan", "tag": "2201", "lang": "en", "device": "seed-5"
    })
    for d in ("dev-l1", "dev-l2", "dev-l3"):
        req("/api/cheer", "POST", {"action": "boardLike", "id": pid, "device": d})
    return made


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_E2E_TRANSLATE": "1"})
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    problems = []
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)
        else:
            print("server did not start")
            return 2
        made = seed()
        seed_pid = made[0]["id"]
        en_pid = made[3]["id"]

        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none",
                                              "--disable-dev-shm-usage", "--disable-gpu"])
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark",
                                      reduced_motion="reduce")
            await ctx.add_init_script("""
              try {
                localStorage.setItem('tk_best', JSON.stringify({total:3.42, seat:{sec:'A',row:1,num:7},
                  date:'2026-12-13T13:41:00Z', mode:'practice', get:'pickup', diff:'chaos'}));
                localStorage.setItem('dk-goods-best-v2', JSON.stringify({
                  practice:{best:{ms:3410, rank:12, pct:0.4, at:1797159600000}, plays:5, ok:3},
                  real:{best:{ms:5120, rank:4, pct:0.1, at:1797159600000}, plays:2, ok:1}
                }));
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
            await page.goto(BASE + "/?tab=cheer&sub=board", wait_until="load")
            await page.wait_for_selector(".bd-post", timeout=15000)
            await page.evaluate("document.fonts.ready")
            await page.wait_for_timeout(900)

            # ---- 넘침 검사 (4칸 서브탭) ----
            mom = await page.evaluate("""() => {
              const bar = document.querySelector('#fcTabs');
              const out = {barScroll: bar.scrollWidth, barClient: bar.clientWidth, tabs: []};
              document.querySelectorAll('#fcTabs .fp').forEach(function (b) {
                const t = b.querySelector('.fp-t');
                out.tabs.push({label: t.textContent, overflow: t.scrollWidth - t.clientWidth,
                               tabOverflow: b.scrollWidth - b.clientWidth});
              });
              return out;
            }""")
            print("pills:", json.dumps(mom, ensure_ascii=False))
            if mom["barScroll"] - mom["barClient"] > 1:
                problems.append("4칸 서브탭이 넘침 (%d > %d)" % (mom["barScroll"], mom["barClient"]))
            for t in mom["tabs"]:
                if t["overflow"] > 1 or t["tabOverflow"] > 1:
                    problems.append("탭 글자 잘림: %s (%s / %s)" % (t["label"], t["overflow"], t["tabOverflow"]))

            # ---- 기록 배지 · 글 목록 ----
            recs = await page.evaluate("() => document.querySelectorAll('.bd-post .bd-rec').length")
            if recs != 2:
                problems.append("기록 배지 카드 수가 2가 아님: %d" % recs)
            await page.screenshot(path=str(OUT / "v367-board-list-ko.png"))
            await page.screenshot(path=str(OUT / "v367-board-list-ko-full.png"), full_page=True)

            # ---- 글 펼치기 (댓글 · 번역) ----
            await page.click('.bd-post[data-bd-id="%s"] .bd-title' % seed_pid)
            await page.wait_for_selector('.bd-post.is-open .bd-cmt', timeout=10000)
            await page.wait_for_timeout(1200)
            cmt = await page.evaluate("""() => {
              const o = document.querySelector('.bd-post.is-open');
              return {cmts: o.querySelectorAll('.bd-cmt').length,
                      hasTr: !!o.querySelector('.bd-cmt-tr'),
                      trText: (o.querySelector('.bd-cmt-tr') || {}).textContent || '',
                      trBox: !!o.querySelector('.bd-trbox'),
                      pin: !!o.querySelector('.bd-pin'),
                      cmtIn: !!o.querySelector('#bdCmtIn')};
            }""")
            print("open:", json.dumps(cmt, ensure_ascii=False))
            if cmt["cmts"] != 2:
                problems.append("펼친 글의 댓글이 2개가 아님: %d" % cmt["cmts"])
            trbox = await page.evaluate(
                "function(id){var o=document.querySelector('.bd-post[data-bd-id=\"'+id+'\"]');"
                "var b=o?o.querySelector('.bd-trbox'):null;return b?b.textContent:''; }",
                en_pid)
            if not trbox:
                problems.append("해외 팬 글의 자동 번역 박스가 없음")
            else:
                print("trbox:", trbox[:70])
            if not cmt["cmtIn"]:
                problems.append("댓글 입력칸이 없음")
            await page.screenshot(path=str(OUT / "v367-board-open-ko.png"))
            await page.screenshot(path=str(OUT / "v367-board-open-ko-full.png"), full_page=True)

            # ---- 댓글 달기 ----
            await page.fill('#bdCmtIn', '저는 3.9초예요 ㅠㅠ 손가락 예열부터 해볼게요!')
            await page.click('[data-bd-cmt-send]')
            await page.wait_for_timeout(900)
            cmt2 = await page.evaluate("() => document.querySelectorAll('.bd-post.is-open .bd-cmt').length")
            if cmt2 != 3:
                problems.append("댓글 등록 뒤 댓글 수가 3이 아님: %d" % cmt2)
            await page.screenshot(path=str(OUT / "v367-board-comment-ko.png"))

            # ---- ♥ 토글 ----
            hb = await page.query_selector('.bd-post.is-open [data-bd-heart]')
            before = await hb.text_content()
            await hb.click()
            await page.wait_for_timeout(600)
            after = await hb.text_content()
            print("heart:", before, "->", after)
            if before.strip() == after.strip():
                problems.append("♥ 숫자가 바뀌지 않음: %s" % after)

            # ---- 글쓰기 시트 + 기록 첨부 ----
            await page.click('#bdWrite')
            await page.wait_for_timeout(500)
            await page.fill('#bdInTitle', '티켓팅 보통 3.4초 찍었습니다')
            await page.fill('#bdInText', '손가락 위치부터 다시 잡으니까 네 번째에 되더라고요 👇 관람일 회차에서 바로 새로고침!')
            await page.click('#bdAttach')
            await page.wait_for_timeout(400)
            recrows = await page.evaluate("() => document.querySelectorAll('.bd-rrec').length")
            if recrows < 3:
                problems.append("기록 첨부 목록이 3개 미만: %d" % recrows)
            await page.screenshot(path=str(OUT / "v367-board-compose-ko.png"))
            await page.click('.bd-rrec')
            await page.wait_for_timeout(300)
            await page.click('#bdSend')
            await page.wait_for_timeout(1500)
            posted = await page.evaluate("""() => {
              const first = document.querySelector('.bd-post');
              return {title: first && first.querySelector('.bd-title').textContent,
                      hasRec: !!(first && first.querySelector('.bd-rec')),
                      rec: first && first.querySelector('.bd-rec') ? first.querySelector('.bd-rec').innerText : ''};
            }""")
            print("posted:", json.dumps(posted, ensure_ascii=False))
            if not posted["hasRec"]:
                problems.append("새 글에 기록 배지가 없음")
            await page.screenshot(path=str(OUT / "v367-board-posted-ko.png"))

            # ---- 영어 화면 ----
            await page.evaluate("window.I18N.setLang('en')")
            await page.wait_for_timeout(1200)
            await page.evaluate("document.querySelector('#fcPaneBoard').scrollIntoView()")
            # UI 문구(게시판 틀)에 한글이 남아 있는지 — 사용자 글은 제외
            hangul = await page.evaluate("""() => {
              const pane = document.querySelector('#fcPaneBoard');
              const clone = pane.cloneNode(true);
              clone.querySelectorAll('.bd-post, .bd-title, .bd-prev, .bd-nick, .bd-ann, .bd-cmt').forEach(function (n) { n.remove(); });
              const t = clone.textContent || '';
              return (t.match(/[\\uAC00-\\uD7A3]/g) || []).join('');
            }""")
            if hangul:
                problems.append("영어 화면 게시판 틀에 한글이 남음: %s" % hangul)
            await page.screenshot(path=str(OUT / "v367-board-list-en.png"))
            mom2 = await page.evaluate("""() => {
              const bar = document.querySelector('#fcTabs');
              const out = {barScroll: bar.scrollWidth, barClient: bar.clientWidth, tabs: []};
              document.querySelectorAll('#fcTabs .fp').forEach(function (b) {
                const t = b.querySelector('.fp-t');
                out.tabs.push({label: t.textContent, overflow: t.scrollWidth - t.clientWidth});
              });
              return out;
            }""")
            print("pills(en):", json.dumps(mom2, ensure_ascii=False))
            if mom2["barScroll"] - mom2["barClient"] > 1:
                problems.append("영어 4칸 서브탭 넘침")
            for t in mom2["tabs"]:
                if t["overflow"] > 1:
                    problems.append("영어 탭 글자 잘림: %s" % t["label"])

            # ---- 태국어·베트남어 화면 (문구 확인용) ----
            for code in ("th", "vi", "ja"):
                await page.evaluate("window.I18N.setLang('%s')" % code)
                await page.wait_for_timeout(700)
                await page.screenshot(path=str(OUT / ("v367-board-list-%s.png" % code)))

            # ---- 화이트 테마 ----
            await page.evaluate("window.I18N.setLang('ko')")
            await page.wait_for_timeout(500)
            await page.evaluate("document.documentElement.setAttribute('data-base','white'); document.documentElement.setAttribute('data-theme','white');")
            await page.wait_for_timeout(600)
            await page.screenshot(path=str(OUT / "v367-board-list-white.png"))

            await b.close()

        print("\n== shoot v367 ==")
        if problems:
            print("PROBLEMS:")
            for x in problems:
                print(" - " + x)
            return 1
        print("OK — 넘침 0 · 기록 배지 2 · 댓글/번역/♥/글쓰기 모두 확인")
        return 0
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
