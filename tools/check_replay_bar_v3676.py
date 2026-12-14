#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.6 🎬 솔랭 전적 카드 리플레이 바(시안 C-2 민트) 로컬 검증

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_replay_bar_v3676.py

로컬 dev_server(8797)를 띄우고 /api/solo 응답에 테스트용 replay 색인만 얹어(실서버 데이터는 그대로)
390×844 · 360×640 에서 C-2 민트 바가 잘림 없이 뜨는지 확인합니다.

검사
 ① 리플레이가 있는 판에만 .si-replay-bar 가 붙는다(작은 .si-replay-tag 는 사라짐)
 ② 구성 = ▶ 배지 + 문구 + 경기 시간 + › , 카드 폭을 넘지 않고 글자가 잘리지 않는다
 ③ 바를 누르면 인앱 리플레이 시트(#rpSheet)가 열리고, 카드는 펼쳐지지 않는다
 ④ 10개국어: 문구가 번역되고(비한국어에 한글 없음) 넘침 없음
 ⑤ 화이트 테마: 글자색이 짙은 민트로 바뀌어 읽힌다(대비 계산)
 ⑥ 모바일 펼침 본문의 옛 빨간 버튼은 숨고, 데스크톱(1280)에서는 바가 그대로 보인다
결과: downloads/dk-signal/v3676/*.png · check-local.json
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
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3676")
NODE = "/workspace/.node/bin/node"
PORT = 8797
BASE = "http://127.0.0.1:%d" % PORT
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")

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
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    i18n = (ROOT / "i18n.js").read_text(encoding="utf-8")
    check("app.js — siReplayBarHTML 정의", "function siReplayBarHTML(m)" in app)
    check("app.js — 카드 발치(si-head 바깥)에 bar 삽입", "'</button>' +\n      bar +" in app)
    card = app.split("function siItemHTMLCard(m) {", 1)[1].split("function renderSiDetailPanel()", 1)[0]
    check("app.js — 제목 줄의 작은 태그 제거(전적 카드)", "replayTagHTML" not in card)
    check("app.js — 데이터는 data-replay 위임 그대로", "e.target.closest('[data-replay]')" in app)
    check("styles.css — .si-replay-bar 민트 바", ".si-replay-bar {" in css and "rgba(136, 219, 225, .20)" in css)
    check("styles.css — 화이트 테마 오버라이드", 'html[data-base="white"] .si-replay-bar {' in css)
    check("i18n.js — solo.watchReplay 10개국어", len(re.findall(r"'solo\.watchReplay':", i18n)) == 10,
          len(re.findall(r"'solo\.watchReplay':", i18n)))


MEASURE = """
() => {
  const bars = Array.from(document.querySelectorAll('#soloList .si-replay-bar'));
  const items = Array.from(document.querySelectorAll('#soloList .si-item'));
  const cs = (el) => el ? getComputedStyle(el) : null;
  return {
    items: items.length,
    bars: bars.length,
    tags: document.querySelectorAll('#soloList .si-replay-tag').length,
    openBars: Array.from(document.querySelectorAll('#soloList .si-item.is-open .si-replay-bar')).length,
    bodyBtnsShown: Array.from(document.querySelectorAll('#soloList .si-item.has-replay .si-body .si-replay-btn'))
      .filter(b => getComputedStyle(b).display !== 'none').length,
    rows: bars.map(b => {
      const r = b.getBoundingClientRect();
      const t = b.querySelector('.sr-txt');
      const d = b.querySelector('.sr-dur');
      const card = b.closest('.si-item');
      const cr = card.getBoundingClientRect();
      return {
        txt: t ? t.innerText.trim() : '',
        dur: d ? d.innerText.trim() : '',
        h: Math.round(r.height), w: Math.round(r.width),
        cardW: Math.round(cr.width),
        insideX: r.left >= cr.left - 0.5 && r.right <= cr.right + 0.5,
        bottomInside: r.bottom <= cr.bottom + 0.5,
        barOverflow: b.scrollWidth - b.clientWidth,
        txtOverflow: t ? t.scrollWidth - t.clientWidth : 0,
        txtColor: cs(t) ? cs(t).color : '',
        durColor: cs(d) ? cs(d).color : '',
        bg: cs(b).backgroundImage.replace(/\\s+/g, ' ').slice(0, 70),
        playBg: cs(b.querySelector('.sr-play')) ? cs(b.querySelector('.sr-play')).backgroundColor : '',
        borderTop: cs(b).borderTopColor
      };
    })
  };
}
"""


def luminance(rgb):
    def ch(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(rgb1, rgb2):
    l1, l2 = luminance(rgb1), luminance(rgb2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def parse_rgb(s):
    m = re.findall(r"[\d.]+", s)
    return tuple(int(float(x)) for x in m[:3])


INIT_LS = """
(base) => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.removeItem('dk.signal.update.seen');
    localStorage.removeItem('dk.signal.entryPop.closed');
    localStorage.setItem('dk.signal.base', base);
    localStorage.setItem('dk.signal.tab', 'solo');
  } catch (e) {}
}
"""


async def inject_replays(route):
    """실서버(snapshot) 응답에 테스트용 replay 색인만 얹습니다 — 없는 판에는 절대 붙이지 않습니다."""
    resp = await route.fetch()
    try:
        data = await resp.json()
    except Exception:
        await route.fulfill(response=resp)
        return
    if isinstance(data, dict) and data.get("players"):
        replays = data.get("replays") or {}
        for p in data["players"]:
            ms = p.get("matches") or []
            for i, m in enumerate(ms):
                if not m.get("matchId"):
                    m["matchId"] = "KR_TEST_%s_%d" % (p.get("key"), i)
            for i in (0, 2, 3):
                if i < len(ms):
                    replays[ms[i]["matchId"]] = {
                        "videoId": "TESTVID%d" % i,
                        "url": "https://www.youtube.com/watch?v=TESTVID%d" % i,
                        "durationSec": 1661,
                        "uploadedAt": "2026-12-14T12:00:00Z",
                    }
        data["replays"] = replays
    await route.fulfill(status=200, headers={"content-type": "application/json; charset=utf-8"},
                        body=json.dumps(data, ensure_ascii=False))


DISMISS = """
() => {
  [' supPop', 'supPop', 'votePop', 'upPop', 'entryPop'].forEach(function (id) {
    var el = document.getElementById(id.trim());
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
}
"""


async def open_solo(page, lang="ko", base="black"):
    # 첫 진입은 about:blank 라 localStorage 가 막혀 있습니다 — 한 번 열어 두고 설정을 씀니다.
    if page.url.startswith("about:"):
        await page.goto(BASE + "/", wait_until="domcontentloaded")
    await page.evaluate(INIT_LS, base)
    await page.evaluate("(l) => { try { localStorage.setItem('dk.signal.lang', l); } catch (e) {} }", lang)
    await page.goto(BASE + "/?tab=solo", wait_until="load")
    await page.wait_for_selector("#soloList .si-item", timeout=20000)
    # 스냅샷 판은 서버 응답(mergeSolo)이 도착한 뒤에야 matchId 가 붙어 바가 그려집니다.
    try:
        await page.wait_for_selector("#soloList .si-replay-bar", timeout=20000)
    except Exception:
        pass
    await page.wait_for_timeout(500)
    # 진입 팝업(서포트·투표·업데이트)은 0.9초쯤 뒤에 뜨므로 한 번 더 막습니다.
    for _ in range(3):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(220)
    await page.evaluate(DISMISS)
    await page.wait_for_timeout(150)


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

            # ---------- ① 390×844 다크 ----------
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx.route("**/api/solo*", inject_replays)
            page = await ctx.new_page()
            await open_solo(page, "ko", "black")
            m = await page.evaluate(MEASURE)
            report["ko_dark_390"] = m
            check("① 390·다크 — 리플레이 있는 판에만 바(3개)", m["bars"] == 3, m["bars"])
            check("① 작은 .si-replay-tag 는 사라짐", m["tags"] == 0, m["tags"])
            check("① 기본으로 펼쳐진 첫 판에도 바가 보인다", m["openBars"] >= 1, m["openBars"])
            check("⑥ 모바일 펼침 본문의 옛 빨간 버튼은 숨김", m["bodyBtnsShown"] == 0, m["bodyBtnsShown"])
            row = m["rows"][0] if m["rows"] else {}
            check("② 문구 = '솔랭 풀영상 보기'", row.get("txt") == "솔랭 풀영상 보기", row.get("txt"))
            check("② 우측 경기 시간 표시", bool(re.match(r"^\d{2}:\d{2}$", row.get("dur", ""))), row.get("dur"))
            check("② 카드 폭 안에 들어오고 넘침 없음",
                  row.get("insideX") and row.get("bottomInside") and row.get("barOverflow", 1) <= 0
                  and row.get("txtOverflow", 1) <= 0,
                  {k: row.get(k) for k in ("cardW", "w", "barOverflow", "txtOverflow", "insideX")})
            check("② 민트 바탕 · 민트 글자 · ▶ 배지 민트", "136, 219, 225" in row.get("bg", "")
                  and row.get("playBg") == "rgb(136, 219, 225)",
                  [row.get("bg"), row.get("playBg")])
            page.screenshot(path=str(OUT / "local-ko-dark-390.png"))

            # ③ 클릭 → 시트
            await page.evaluate(DISMISS)
            await page.click("#soloList .si-item:not(.is-open) .si-replay-bar")
            await page.wait_for_timeout(500)
            sheet = await page.evaluate("() => { const s = document.getElementById('rpSheet'); return { open: !!s && !s.hidden, title: (document.getElementById('rpSheetTitle')||{}).innerText || '' }; }")
            toggled = await page.evaluate("() => Array.from(document.querySelectorAll('#soloList .si-item.is-open')).length")
            report["sheet"] = sheet
            check("③ 바를 누르면 인앱 리플레이 시트가 열린다", sheet["open"], sheet)
            check("③ 바 클릭이 카드를 펼치지 않는다", toggled <= 1, toggled)
            await page.screenshot(path=str(OUT / "local-ko-sheet.png"))
            await page.evaluate("() => { const x = document.getElementById('rpSheetX'); if (x) x.click(); }")
            await page.wait_for_timeout(300)

            # ④ 10개국어
            report["langs"] = {}
            for lang in LANGS:
                await open_solo(page, lang, "black")
                mm = await page.evaluate(MEASURE)
                r0 = mm["rows"][0] if mm["rows"] else {}
                report["langs"][lang] = {"txt": r0.get("txt", ""), "over": r0.get("txtOverflow"),
                                         "barOver": r0.get("barOverflow"), "bars": mm["bars"]}
                if lang == "ko":
                    check("④ ko 문구", r0.get("txt") == "솔랭 풀영상 보기", r0.get("txt"))
                else:
                    ok = (r0.get("txt") not in ("", "solo.watchReplay")
                          and not HANGUL.search(r0.get("txt", ""))
                          and r0.get("txtOverflow", 1) <= 0)
                    check("④ %s 번역·넘침 없음" % lang, ok, r0.get("txt"))
            await open_solo(page, "en", "black")
            page.screenshot(path=str(OUT / "local-en-dark-390.png"))
            await open_solo(page, "es", "black")
            page.screenshot(path=str(OUT / "local-es-dark-390.png"))

            # ⑤ 화이트 테마
            await open_solo(page, "ko", "white")
            w = await page.evaluate(MEASURE)
            report["ko_white_390"] = w
            wr = w["rows"][0] if w["rows"] else {}
            page.screenshot(path=str(OUT / "local-ko-white-390.png"))
            check("⑤ 화이트 — 바가 그대로 뜨고 넘침 없음",
                  wr.get("insideX") and wr.get("barOverflow", 1) <= 0 and wr.get("txtOverflow", 1) <= 0, wr.get("txtOverflow"))
            txt_rgb = parse_rgb(wr.get("txtColor", "rgb(0,0,0)"))
            # 화이트 카드 바탕(#FFFFFF 근처)과의 대비
            ratio = contrast(txt_rgb, (255, 255, 255))
            report["white_contrast"] = round(ratio, 2)
            check("⑤ 화이트 — 글자 대비 4.5:1 이상", ratio >= 4.5, round(ratio, 2))
            check("⑤ 화이트 — #88DBE1 글자를 그대로 쓰지 않는다", txt_rgb != (136, 219, 225), txt_rgb)

            await ctx.close()

            # ---------- 360×640 ----------
            ctx2 = await b.new_context(viewport={"width": 360, "height": 640}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx2.route("**/api/solo*", inject_replays)
            pg2 = await ctx2.new_page()
            await open_solo(pg2, "ko", "black")
            m2 = await pg2.evaluate(MEASURE)
            report["ko_dark_360"] = {k: m2[k] for k in ("bars", "tags")}
            r2 = m2["rows"][0] if m2["rows"] else {}
            check("② 360 폭 — 넘침 없음", r2.get("barOverflow", 1) <= 0 and r2.get("txtOverflow", 1) <= 0,
                  {"w": r2.get("w"), "txtOver": r2.get("txtOverflow")})
            await pg2.screenshot(path=str(OUT / "local-ko-dark-360.png"))
            await ctx2.close()

            # ---------- 데스크톱 1280 ----------
            ctx3 = await b.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1,
                                       locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx3.route("**/api/solo*", inject_replays)
            pg3 = await ctx3.new_page()
            await open_solo(pg3, "ko", "black")
            await pg3.wait_for_timeout(700)
            m3 = await pg3.evaluate(MEASURE)
            report["ko_dark_1280"] = m3
            check("⑥ 데스크톱 — 판 목록에 바가 보인다", m3["bars"] == 3, m3["bars"])
            r3 = m3["rows"][0] if m3["rows"] else {}
            check("⑥ 데스크톱 — 넘침 없음", r3.get("barOverflow", 1) <= 0 and r3.get("txtOverflow", 1) <= 0, r3.get("txtOverflow"))
            await pg3.screenshot(path=str(OUT / "local-ko-dark-1280.png"))
            await ctx3.close()

            await b.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    (OUT / "check-local.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n%d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("FAILED: " + ", ".join(failed))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
