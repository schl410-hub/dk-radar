#!/usr/bin/env python3
"""v3.67.0 📋 팬 자유게시판 — 라이브 검증 (dk-signal.vercel.app · 390×844)

  LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/verify_v367_live.py

· 라이브에서 글쓰기(🏆 기록 첨부) → 댓글 → ♥ → 번역 → 4칸 탭 넘침 0 을 확인하고,
· 확인에 쓴 테스트 글은 관리자 PIN 으로 지워 게시판을 깨끗하게 되돌립니다.
"""
import asyncio
import json
import os
import pathlib
import sys
import urllib.request

from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v367")
PIN = "98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45"
problems = []


def api(path, method="GET", body=None, admin=False):
    h = {"Content-Type": "application/json"}
    if admin:
        h["X-Admin-Pin"] = PIN
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=25) as res:
            return json.loads(res.read() or "null")
    except urllib.error.HTTPError as e:
        return {"http": e.code, "body": e.read().decode()[:200]}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark",
                                  service_workers="block")
        await ctx.add_init_script("""
          try {
            localStorage.setItem('dk.signal.lang','ko');
            localStorage.setItem('dk.signal.update.seen','3.67.0');
            localStorage.setItem('tk_best', JSON.stringify({total:3.42, seat:{sec:'A',row:1,num:7},
              date:'2026-12-13T13:41:00Z', mode:'practice', get:'pickup', diff:'chaos'}));
            localStorage.setItem('dk-goods-best-v2', JSON.stringify({
              practice:{best:{ms:3410, rank:12, pct:0.4, at:1797159600000}, plays:5, ok:3}
            }));
            var d = new Date();
            var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
            localStorage.setItem('dk.signal.entryPop.closed', today);
            localStorage.setItem('dk.signal.supPop.hide', today);
            localStorage.setItem('dk.signal.votePop.hide', today);
          } catch (e) {}
        """)
        page = await ctx.new_page()
        await page.goto(BASE + "/?tab=cheer&sub=board", wait_until="load", timeout=60000)
        await page.wait_for_selector('#fcPaneBoard:not([hidden])', timeout=30000)
        await page.evaluate("document.fonts.ready")
        await page.wait_for_timeout(900)
        cfg = api("/api/config")
        print("live version:", cfg.get("version"))
        if cfg.get("version") != "3.67.0":
            problems.append("라이브 버전이 3.67.0 이 아님: %s" % cfg.get("version"))

        m = await page.evaluate("""() => {
          const bar = document.querySelector('#fcTabs');
          return {bar: bar.scrollWidth - bar.clientWidth,
                  tabs: [...document.querySelectorAll('#fcTabs .fp')].map(function (b) {
                    const t = b.querySelector('.fp-t');
                    return t.textContent + ':' + (t.scrollWidth - t.clientWidth);
                  })};
        }""")
        print("pills:", json.dumps(m, ensure_ascii=False))
        if m["bar"] > 1 or any(int(x.split(':')[1]) > 1 for x in m["tabs"]):
            problems.append("라이브 4칸 탭 넘침 %s" % m)

        # --- 글쓰기 (🏆 기록 첨부) ---
        await page.click('#bdWrite')
        await page.wait_for_selector('#bdSheet.is-open', timeout=8000)
        await page.fill('#bdInTitle', 'v3.67.0 자유게시판 오픈 기념 테스트')
        await page.fill('#bdInText', '자유게시판 동작 확인용 글이에요. 확인 뒤 바로 지웁니다. 티켓팅 기록도 붙여 봤어요!')
        await page.click('#bdAttach')
        await page.wait_for_timeout(300)
        await page.click('.bd-rrec')
        await page.wait_for_timeout(200)
        await page.screenshot(path=str(OUT / "live-v367-compose.png"))
        await page.click('#bdSend')
        await page.wait_for_selector('.bd-post .bd-rec', timeout=20000)
        await page.wait_for_timeout(1200)
        lst = api("/api/cheer?board=1&cat=all&limit=5")
        item = (lst.get("items") or [{}])[0]
        if item.get("title") == 'v3.67.0 자유게시판 오픈 기념 테스트' and item.get("record"):
            made.append(item["id"])
            print("posted:", item["id"], item.get("record"))
        else:
            problems.append("라이브 글쓰기 결과가 목록에 없음: %s" % json.dumps(lst, ensure_ascii=False)[:200])
        await page.screenshot(path=str(OUT / "live-v367-list.png"))

        # --- 펼치기 · 댓글 · ♥ ---
        await page.click('.bd-post .bd-title')
        await page.wait_for_selector('.bd-post.is-open #bdCmtIn', timeout=10000)
        await page.fill('#bdCmtIn', '댓글도 잘 달리는지 확인!')
        await page.click('[data-bd-cmt-send]')
        await page.wait_for_timeout(1500)
        await page.click('.bd-post.is-open [data-bd-heart]')
        await page.wait_for_timeout(900)
        st = await page.evaluate("""() => {
          const o = document.querySelector('.bd-post.is-open');
          const hb = o ? o.querySelector('[data-bd-heart]') : null;
          return {cmts: o ? o.querySelectorAll('.bd-cmt').length : 0,
                  heart: hb ? hb.textContent.trim() : '',
                  pressed: hb ? hb.getAttribute('aria-pressed') : ''};
        }""")
        print("open state:", json.dumps(st, ensure_ascii=False))
        if st["cmts"] != 1:
            problems.append("라이브 댓글이 1개가 아님: %s" % st)
        if st["heart"].strip() != '♥ 1':
            problems.append("라이브 ♥ 숫자가 1이 아님: %s" % st["heart"])
        await page.screenshot(path=str(OUT / "live-v367-open.png"))

        # --- 영어 화면 (자동 번역) ---
        await page.evaluate("window.I18N.setLang('en')")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(OUT / "live-v367-open-en.png"))
        await page.evaluate("window.I18N.setLang('ko')")
        await b.close()

    # --- 테스트 글 정리 (관리자 PIN · 하드 삭제) ---
    for pid in made:
        r = api("/api/cheer", "POST", {"action": "boardAdminDelete", "id": pid}, admin=True)
        print("cleanup:", pid, r)
        if not r.get("ok"):
            problems.append("테스트 글 삭제 실패: %s (%s)" % (pid, r))
    left = api("/api/cheer?board=1&cat=all&limit=5")
    print("after cleanup:", json.dumps({"total": left.get("total"), "counts": left.get("counts")}, ensure_ascii=False))
    if (left.get("items") or []):
        problems.append("정리 뒤에도 라이브에 글이 남음: %s" % [x.get("title") for x in left.get("items")])

    print("\n== verify v367 live ==")
    if problems:
        print("PROBLEMS:")
        for x in problems:
            print(" - " + x)
        return 1
    print("OK — 라이브 v3.67.0 · 글/기록/댓글/♥/번역 · 넘침 0 · 테스트 글 정리 완료(총 0건)")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
