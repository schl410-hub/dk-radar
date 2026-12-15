#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.5 ✨ 업데이트 안내 팝업 검증 — 4줄 · 금손 팬 안내 1줄 · 배지 버전 숨김 · 10개국어 · 줄별 이동

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v3675.py

로컬 dev_server(8795)에서 실제 앱(index.html · app.js · i18n.js)을 390×844 로 엽니다.
검사: ① 배지에 버전 숫자 없음 ② '새로 달라진 기능 4가지' ③ 4줄이 잘림·스크롤 없이 다 보임
      ④ 10개국어에서 한국어·깨진 태그 없음 ⑤ 금손 팬 안내 줄 ⑥ 네 줄이 각각 맞는 화면으로 이동
결과: downloads/dk-signal/v3675/update-popup-local-ko.png · -en.png · check-local.json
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
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3675")
NODE = "/workspace/.node/bin/node"
PORT = 8795
BASE = "http://127.0.0.1:%d" % PORT
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:200]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:400]) if detail else ""))


def static_checks():
    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    app = (ROOT / "app.js").read_text(encoding="utf-8")
    i18n = (ROOT / "i18n.js").read_text(encoding="utf-8")
    cfg = (ROOT / "api/config.js").read_text(encoding="utf-8")
    pkg = (ROOT / "package.json").read_text(encoding="utf-8")
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")

    block = idx.split('id="upPop"', 1)[1].split("<!-- v3.64.0", 1)[0]
    rows = re.findall(r'data-up-go="([a-z]+)"', block)
    check("① #upPop 바로가기 4줄 · 이동 순서 replay·board·game·goods", rows == ["replay", "board", "game", "goods"], rows)
    check("① #upPop 배지에 버전 숫자가 없다(WHAT'S NEW 만)",
          "WHAT&#39;S NEW" in block or "WHAT'S NEW" in block, "up-badge")
    check("① #upPop 에 #upPopVer(버전 자리)가 남아 있지 않다", 'id="upPopVer"' not in block)
    check("② 정적 부제가 '새로 달라진 기능 4가지'", "새로 달라진 기능 <b>4</b>가지" in block)
    check("⑤ 금손 팬 안내 줄(.up-fan) 이 X DM 링크다 — <a href=https://x.com/schl0203 target=_blank rel=noopener>",
          'class="up-fan" id="upFanDm" href="https://x.com/schl0203" target="_blank" rel="noopener"' in block
          and '<a class="up-fan"' in block and '<p class="up-fan"' not in block)
    check("⑤ 금손 팬 안내 줄에 <span data-i18n=\"up.fan\"> 가 남아 있다", 'data-i18n="up.fan"' in block)
    check("app.js UP_VER = 3.67.7 (저장 키로만 쓰임)", "var UP_VER = '3.67.7';" in app)
    check("renderUpdateVer 는 화면에 버전을 쓰지 않는다",
          "el.textContent = 'v' + UP_VER" not in app and "removeChild(el)" in app)
    for lang in LANGS:
        pass
    check("i18n.js 에 up.fan 이 10개국어 모두 있음",
          len(re.findall(r"'up\.fan':", i18n)) == 10, len(re.findall(r"'up\.fan':", i18n)))
    fan_strings = re.findall(r"'up\.fan': '([^']*)'", i18n)
    check("up.fan 10개국어 모두 X DM @schl0203 안내 포함",
          len(fan_strings) == 10 and all('@schl0203' in s and 'DM' in s for s in fan_strings),
          [s for s in fan_strings if '@schl0203' not in s or 'DM' not in s])
    check("i18n.js up.sub 이 10개국어 모두 4가지",
          len(re.findall(r"'up\.sub': '[^']*<b>4</b>", i18n)) == 10,
          len(re.findall(r"'up\.sub': '[^']*<b>4</b>", i18n)))
    check("i18n.js up.i4t·up.i4s 10개국어", len(re.findall(r"'up\.i4t':", i18n)) == 10 and
          len(re.findall(r"'up\.i4s':", i18n)) == 10)
    check("버전 올림(config 3.67.7 · package 3.67.7 · sw v138)",
          "const VERSION = '3.67.7';" in cfg and '"version": "3.67.7"' in pkg and
          "const CACHE = 'dk-signal-v138';" in sw)


INIT = """
() => {
  try {
    var d = new Date();
    var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.removeItem('dk.signal.update.seen');
    localStorage.removeItem('dk.signal.entryPop.closed');
  } catch (e) {}
}
"""

MEASURE = """
() => {
  const pop = document.getElementById('upPop');
  const sheet = pop.querySelector('.up-sheet');
  const rows = Array.from(pop.querySelectorAll('.up-row'));
  const badge = pop.querySelector('.up-badge');
  const out = {
    open: !pop.hidden,
    badge: badge ? badge.innerText.replace(/\\s+/g, ' ').trim() : '',
    sub: pop.querySelector('.up-sub').innerText.trim(),
    sheetScroll: sheet.scrollHeight, sheetClient: sheet.clientHeight,
    sheetHeight: Math.round(sheet.getBoundingClientRect().height),
    fan: (pop.querySelector('.up-fan') || {}).innerText || '',
    fanTag: (pop.querySelector('.up-fan') || {}).tagName || '',
    fanHref: (pop.querySelector('.up-fan') || {}).getAttribute ? (pop.querySelector('.up-fan') || {}).getAttribute('href') : '',
    fanTarget: (pop.querySelector('.up-fan') || {}).getAttribute ? (pop.querySelector('.up-fan') || {}).getAttribute('target') : '',
    fanRel: (pop.querySelector('.up-fan') || {}).getAttribute ? (pop.querySelector('.up-fan') || {}).getAttribute('rel') : '',
    rows: rows.map(function (r) {
      const b = r.querySelector('.up-tx b'), s = r.querySelector('.up-tx span');
      return {
        t: b.innerText.trim(), s: s.innerText.trim(), go: r.getAttribute('data-up-go'),
        bOver: b.scrollHeight - b.clientHeight, sOver: s.scrollHeight - s.clientHeight,
        rOver: r.scrollWidth - r.clientWidth
      };
    })
  };
  const foot = pop.querySelector('.up-actions').getBoundingClientRect();
  out.actionsInside = foot.bottom <= sheet.getBoundingClientRect().bottom + 0.5;
  return out;
}
"""


async def up_visible(page):
    return await page.evaluate("() => { const m = document.getElementById('upPop'); return !!m && !m.hidden; }")


async def open_pop(page, lang):
    """진입 팝업 순서(서포트 → 투표 → 업데이트)를 실제 경로로 지나 #upPop 을 띄웁니다.
    서포트 안내는 '오늘 하루 보지 않기'로 하나씩 걷어내며 그 id 의 숨김 키를 쌓습니다."""
    await page.evaluate(INIT)
    await page.evaluate("(l) => { try { localStorage.setItem('dk.signal.lang', l); } catch (e) {} }", lang)
    for _ in range(7):
        await page.reload(wait_until="load")
        await page.wait_for_timeout(2400)
        if await up_visible(page):
            await page.wait_for_timeout(250)
            return True
        handled = False
        for sel, btn in (("#supPop", "#supPopHide"), ("#votePop", "#votePopHide")):
            if await page.evaluate("(s) => { const m = document.querySelector(s); return !!m && !m.hidden; }", sel):
                try:
                    await page.click(btn, timeout=2500)
                except Exception:
                    pass
                await page.wait_for_timeout(700)
                handled = True
                if await up_visible(page):
                    await page.wait_for_timeout(250)
                    return True
                break
        if not handled:
            await page.wait_for_timeout(1500)
            if await up_visible(page):
                await page.wait_for_timeout(250)
                return True
            return False
        # 닫으면서 오늘 진입 팝업 닫힘으로 기록되니 지우고 다시
        await page.evaluate(INIT)
        await page.evaluate("(l) => { try { localStorage.setItem('dk.signal.lang', l); } catch (e) {} }", lang)
    return False


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    static_checks()

    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_E2E_TRANSLATE": "1"})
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
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            page = await ctx.new_page()
            await page.goto(BASE + "/", wait_until="load")
            await page.wait_for_timeout(1200)

            report["langs"] = {}
            for lang in LANGS:
                shown = await open_pop(page, lang)
                if not shown:
                    check("%s 팝업이 뜬다" % lang, False, "upPop hidden")
                    continue
                await page.wait_for_timeout(350)
                m = await page.evaluate(MEASURE)
                report["langs"][lang] = m
                texts = [r["t"] for r in m["rows"]] + [r["s"] for r in m["rows"]] + [m["fan"], m["sub"]]
                korean = [t for t in texts if HANGUL.search(t)] if lang != "ko" else []
                check("%s · 배지에 버전 숫자 없음" % lang, m["badge"].startswith("✨") and not re.search(r"v\d", m["badge"]), m["badge"])
                check("%s · 부제 4가지" % lang, "4" in m["sub"], m["sub"])
                check("%s · 4줄" % lang, len(m["rows"]) == 4, [r["t"] for r in m["rows"]])
                check("%s · 4줄이 잘리지 않음(내부 스크롤 없음)" % lang,
                      m["sheetScroll"] - m["sheetClient"] <= 1 and all(
                          r["bOver"] <= 0 and r["sOver"] <= 0 and r["rOver"] <= 1 for r in m["rows"]) and m["actionsInside"],
                      "sheet %s/%s · %s" % (m["sheetScroll"], m["sheetClient"],
                                            [(r["t"][:12], r["bOver"], r["sOver"], r["rOver"]) for r in m["rows"]]))
                check("%s · 한국어·깨진 태그 없음" % lang, not korean and all("<b>" not in t and "&amp;" not in t for t in texts), korean[:3])
                check("%s · 금손 팬 안내 줄" % lang, len(m["fan"].strip()) > 8, m["fan"])
                check("%s · 금손 팬 줄이 X DM 링크(A · 새 탭)" % lang,
                      m["fanTag"] == "A" and m["fanHref"] == "https://x.com/schl0203"
                      and m["fanTarget"] == "_blank" and "noopener" in (m["fanRel"] or ""),
                      "%s %s %s %s" % (m["fanTag"], m["fanHref"], m["fanTarget"], m["fanRel"]))
                check("%s · 금손 팬 줄에 @schl0203 DM 안내" % lang, "@schl0203" in m["fan"], m["fan"])
                check("%s · 네 줄 모두 문구 있음" % lang, all(r["t"] and r["s"] for r in m["rows"]),
                      [(r["t"][:10], r["s"][:10]) for r in m["rows"]])

            # 스크린샷 (ko · en)
            for lang in ("ko", "en"):
                if await open_pop(page, lang):
                    await page.wait_for_timeout(500)
                    path = OUT / ("update-popup-local-%s.png" % lang)
                    await page.screenshot(path=str(path))
                    print("shot " + str(path))

            # 작은 화면(375×667 · 360×640)에서도 [확인] 버튼이 스크롤 없이 보이는지
            for vw, vh in ((375, 667), (360, 640)):
                await page.set_viewport_size({"width": vw, "height": vh})
                for lang in ("ko", "en", "es", "pt", "vi", "th"):
                    if not await open_pop(page, lang):
                        check("%d×%d %s 팝업이 뜬다" % (vw, vh, lang), False, "upPop hidden")
                        continue
                    await page.wait_for_timeout(300)
                    m = await page.evaluate(MEASURE)
                    check("%d×%d %s · 확인·닫기 버튼이 스크롤 없이 보임" % (vw, vh, lang), m["actionsInside"],
                          "sheet %s/%s" % (m["sheetScroll"], m["sheetClient"]))
                await page.set_viewport_size({"width": 390, "height": 844})

            # 네 줄 이동 — 누르면 팝업이 닫히고 각 화면으로
            for go, probe in (
                ("replay", "() => ({tab: document.querySelector('.tab.is-active') && document.querySelector('.tab.is-active').getAttribute('data-tab'),"
                           " replay: !document.querySelector('#videoPaneReplay').hidden})"),
                ("board", "() => ({tab: document.querySelector('.tab.is-active') && document.querySelector('.tab.is-active').getAttribute('data-tab'),"
                          " board: !document.querySelector('#fcPaneBoard').hidden})"),
                ("game", "() => ({tab: document.querySelector('.tab.is-active') && document.querySelector('.tab.is-active').getAttribute('data-tab'),"
                         " ticket: !document.querySelector('#gpPaneTicket').hidden})"),
                ("goods", "() => ({tab: document.querySelector('.tab.is-active') && document.querySelector('.tab.is-active').getAttribute('data-tab'),"
                         " goods: !document.querySelector('#gdView').hidden})"),
            ):
                if not await open_pop(page, "ko"):
                    check("%s 줄 이동(팝업 다시 열기)" % go, False, "upPop not shown")
                    continue
                await page.wait_for_timeout(350)
                await page.click('#upPop .up-row[data-up-go="%s"]' % go)
                await page.wait_for_timeout(1400)
                st = await page.evaluate(probe)
                closed = await page.evaluate("() => document.getElementById('upPop').hidden")
                want = {"replay": st.get("tab") == "video" and st.get("replay"),
                        "board": st.get("tab") == "cheer" and st.get("board"),
                        "game": st.get("tab") == "game" and st.get("ticket"),
                        "goods": st.get("goods")}[go]
                check("%s 줄 → 팝업 닫힘 + 그 화면으로 이동" % go, bool(closed and want), st)
                await page.goto(BASE + "/", wait_until="load")
                await page.wait_for_timeout(900)

            await b.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    (OUT / "check-local.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n== v3.67.5 check == %d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("failed: " + " | ".join(failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
