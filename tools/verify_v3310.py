# -*- coding: utf-8 -*-
"""v3.31.0 오늘 마감(D-DAY) 투표 강조 + 배지 옆 '참여 완료' 체크 검증

    cd work/dk-radar
    export LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu
    python3 tools/verify_v3310.py

정적(파일) 검사 + 실제 화면(로컬 목 서버 · Chromium) 검사.
화면 검사는 시계를 2026-12-04 22:14 KST 로 고정합니다 — 그날 23:59 에 마감하는
하이원 2건이 '오늘 마감'이 되는 시점이라, 마감이 지난 뒤에도 같은 화면을 재현할 수 있습니다.
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import sys
import time

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8817
BASE = f"http://127.0.0.1:{PORT}"

pass_n = 0
fail = []


def check(name, ok, detail=""):
    global pass_n
    if ok:
        pass_n += 1
        print("PASS " + name + ((" :: " + str(detail)) if detail else ""))
    else:
        fail.append(name)
        print("FAIL " + name + ((" :: " + str(detail)) if detail else ""))


# ---------------------------------------------------------------- 정적 검사
appjs = (ROOT / "app.js").read_text(encoding="utf-8")
styles = (ROOT / "styles.css").read_text(encoding="utf-8")
i18n = (ROOT / "i18n.js").read_text(encoding="utf-8")
sw = (ROOT / "sw.js").read_text(encoding="utf-8")

check("storage key dk.signal.voteDone", "'dk.signal.voteDone'" in appjs)
check("dday helpers", all(k in appjs for k in ("function voteIsDday", "function voteLeftHTML",
                                               "function voteMarkHTML", "function voteToggleDone")))
check("toggle is not inside the anchor", "((dday || done) ? voteMarkHTML(v, done) : '')" in appjs)
check("role=checkbox + aria-checked", 'role=\\"checkbox\\"' in appjs or 'role="checkbox"' in appjs)
check("preventDefault on toggle", "e.preventDefault();\n        e.stopPropagation();" in appjs)
check("banner only when pending", "open.filter(function (v) { return voteIsDday(v) && !voteIsDone(v); })" in appjs)
check("minute tick", "}, 60000);" in appjs)
check("css is-dday", ".vote-item.is-dday {" in styles and ".vote-dday-ck {" in styles)
check("tap area 36px", "height: 36px;" in styles)
check("version package 3.31.0", json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"] == "3.31.0")
check("version api 3.31.0", "const VERSION = '3.31.0';" in (ROOT / "api/config.js").read_text(encoding="utf-8"))
check("sw cache v53", "dk-signal-v53" in sw)

KEYS = ["ddayBadge", "ddayLeftHm", "ddayLeftM", "ddaySoon", "doneBadge",
        "markDone", "markUndo", "markDoneAria", "markUndoAria", "banner", "bannerGo"]
miss = [k for k in KEYS if i18n.count(f"'vote.{k}':") != 10]
check("11 dday keys × 10 languages", not miss, miss)

# ---------------------------------------------------------------- 화면 검사
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

# 2026-12-04 22:14 KST — 하이원 2건(23:59 마감)이 '오늘 마감'인 시점
CLOCK = """
(() => {
  const FIXED = Date.parse('2026-12-04T22:14:00+09:00');
  const Real = Date;
  class FakeDate extends Real {
    constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
    static now() { return FIXED; }
  }
  window.Date = FakeDate;
})();
"""

HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{if(e)e.style.display='none';}); }"""

GEO = """() => {
  const host = document.getElementById('votesHost');
  const li = host.querySelector('.vote-item.is-dday') || host.querySelector('.vote-item.is-ddone');
  if (!li) return null;
  const b = e => { const r = e.getBoundingClientRect(); return {l:+r.left.toFixed(1), r:+r.right.toFixed(1), t:+r.top.toFixed(1), b:+r.bottom.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1)}; };
  const badge = li.querySelector('.vote-badge');
  const ck = li.querySelector('.vote-dday-ck');
  const txt = li.querySelector('.vck-txt');
  const ev = li.querySelector('.vote-event');
  const rng = document.createRange(); rng.selectNodeContents(li.querySelector('.vote-name'));
  const nameText = rng.getBoundingClientRect();
  const hit = document.elementFromPoint(ck.getBoundingClientRect().left + 3, ck.getBoundingClientRect().bottom - 2);
  return {
    card: b(li), badge: b(badge), ck: b(ck), box: b(li.querySelector('.vck-box')),
    ckLabel: txt ? txt.textContent : '', ckLabelClip: txt ? txt.scrollWidth > txt.clientWidth + 1 : null,
    eventClip: ev.scrollWidth > ev.clientWidth + 1,
    nameTextRight: +nameText.right.toFixed(1),
    badgeText: badge.textContent,
    hitIsToggle: !!(hit && hit.closest && hit.closest('.vote-dday-ck')),
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth
  };
}"""

STATE = """() => {
  const host = document.getElementById('votesHost');
  const items = [...host.querySelectorAll('.vote-item')];
  const dday = items.filter(li => li.classList.contains('is-dday'));
  const done = items.filter(li => li.classList.contains('is-ddone'));
  const ban = host.querySelector('.vote-dday-banner');
  const ckOf = li => {
    const ck = li.querySelector('.vote-dday-ck');
    return ck ? {checked: ck.getAttribute('aria-checked'), label: ck.querySelector('.vck-txt').textContent} : null;
  };
  const d0 = dday[0] || null, n0 = done[0] || null;
  return {
    dday: dday.length, done: done.length,
    banner: ban ? ban.querySelector('.vdb-txt').textContent : null,
    bannerGo: ban ? ban.querySelector('.vdb-go').textContent : null,
    ddayBadge: d0 ? d0.querySelector('.vote-badge').textContent : null,
    ddayLeft: d0 ? (d0.querySelector('.vote-dday-left') || {textContent: null}).textContent : null,
    doneBadge: n0 ? n0.querySelector('.vote-badge').textContent : null,
    ddayCk: d0 ? ckOf(d0) : null,
    doneCk: n0 ? ckOf(n0) : null,
    checked: d0 ? ckOf(d0).checked : null,
    label: d0 ? ckOf(d0).label : null,
    store: localStorage.getItem('dk.signal.voteDone')
  };
}"""


async def open_votes(page):
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(1200)
    await page.evaluate(HIDE)
    await page.click('.tab[data-tab="official"]')
    await page.wait_for_timeout(700)
    await page.evaluate(HIDE)
    await page.click('[data-official-view="votes"]')
    await page.wait_for_timeout(900)


async def main():
    srv = subprocess.Popen([sys.executable, "tools/mock_server.py", str(PORT)], cwd=str(ROOT),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    errs = []
    try:
        async with async_playwright() as pw:
            b = await pw.chromium.launch()
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=True, has_touch=True)
            await ctx.add_init_script(CLOCK)
            await ctx.add_init_script("try{if(!localStorage.getItem('dk.signal.lang')){localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.base','black');localStorage.setItem('dk.signal.point','signal');}}catch(e){}")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errs.append(str(e)))
            await open_votes(page)

            s = await page.evaluate(STATE)
            check("clock pinned: 2 D-DAY cards", s["dday"] == 2, s)
            check("banner text", s["banner"] == "오늘 마감 투표 2개가 아직 남았어요", s["banner"])
            check("banner CTA", s["bannerGo"] == "지금 참여하기 ↓", s["bannerGo"])
            check("badge 오늘 마감 · 23:59 KST", s["ddayBadge"] == "오늘 마감 · 23:59 KST", s["ddayBadge"])
            check("countdown 1시간 45분 남음", s["ddayLeft"] == "1시간 45분 남음", s["ddayLeft"])
            check("checkbox unchecked + 참여 완료 문구", s["checked"] == "false" and s["label"] == "참여 완료", s)

            g = await page.evaluate(GEO)
            check("toggle sits right of badge", g and g["ck"]["l"] >= g["badge"]["r"], g and (g["badge"]["r"], g["ck"]["l"]))
            check("toggle inside card", g and g["ck"]["r"] <= g["card"]["r"] - 8, g and (g["ck"]["r"], g["card"]["r"]))
            check("toggle tap height ≥ 36", g and g["ck"]["h"] >= 36, g and g["ck"]["h"])
            check("tap at bottom hits toggle", g and g["hitIsToggle"], g and g["hitIsToggle"])
            check("checkbox box 14px", g and 13.5 <= g["box"]["w"] <= 15.5, g and g["box"]["w"])
            check("label not truncated (ko)", g and g["ckLabelClip"] is False, g and g["ckLabel"])
            check("event name not truncated (ko)", g and g["eventClip"] is False, g and g["eventClip"])
            check("title text clear of toggle", g and g["nameTextRight"] < g["ck"]["l"], g and (g["nameTextRight"], g["ck"]["l"]))
            check("no horizontal overflow", g and g["scrollW"] <= g["clientW"], g and (g["scrollW"], g["clientW"]))

            # ---- 참여 완료로 표시
            url_before = page.url
            pages_before = len(ctx.pages)
            await page.click(".vote-item.is-dday .vote-dday-ck")
            await page.wait_for_timeout(500)
            s = await page.evaluate(STATE)
            check("click marks done", s["dday"] == 1 and s["done"] == 1, s)
            check("done badge ✓ 참여 완료", s["doneBadge"] == "✓ 참여 완료", s["doneBadge"])
            check("label switches to 해제", s["doneCk"] == {"checked": "true", "label": "해제"}, s["doneCk"])
            check("banner counts remaining 1", s["banner"] == "오늘 마감 투표 1개가 아직 남았어요", s["banner"])
            check("stored with today's date", s["store"] and json.loads(s["store"]) == {"date": "2026-12-04", "ids": {"hiwon-popularity-2026": 1}}, s["store"])
            check("no navigation on toggle", page.url == url_before and len(ctx.pages) == pages_before, (page.url, url_before))

            # ---- 다시 눌러 해제
            await page.click(".vote-item.is-ddone .vote-dday-ck")
            await page.wait_for_timeout(400)
            s = await page.evaluate(STATE)
            check("click again unmarks", s["dday"] == 2 and s["done"] == 0 and s["checked"] == "false", s)
            check("banner back to 2", s["banner"] == "오늘 마감 투표 2개가 아직 남았어요", s["banner"])

            # ---- 둘 다 표시하면 배너 자동 숨김
            for _ in range(2):
                await page.click(".vote-item.is-dday .vote-dday-ck")
                await page.wait_for_timeout(350)
            s = await page.evaluate(STATE)
            check("all done → banner gone", s["banner"] is None and s["done"] == 2, s)
            check("done card keeps 민트 badge + 해제", s["doneBadge"] == "✓ 참여 완료" and s["doneCk"]["label"] == "해제", (s["doneBadge"], s["doneCk"]))

            # ---- 새로고침해도 유지(같은 기기 저장)
            await open_votes(page)
            s = await page.evaluate(STATE)
            check("marks persist after reload", s["done"] == 2 and s["banner"] is None, s)

            # ---- 날짜가 바뀌면 자동 초기화
            await page.evaluate("""() => localStorage.setItem('dk.signal.voteDone', JSON.stringify({date:'2026-12-03', ids:{'hiwon-popularity-2026':1}}))""")
            await open_votes(page)
            s = await page.evaluate(STATE)
            check("yesterday's marks reset", s["dday"] == 2 and s["done"] == 0, s)

            # ---- 완료 상태 화면(사진용)
            await page.click(".vote-item.is-dday .vote-dday-ck")
            await page.wait_for_timeout(400)
            await page.screenshot(path=str(ROOT / "scratch" / "vote-dday" / "v3310-done-390.png"), full_page=False)
            await page.evaluate("""() => { const b=document.querySelector('.vote-item.is-ddone .vote-dday-ck'); if(b) b.click(); }""")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(ROOT / "scratch" / "vote-dday" / "v3310-active-390.png"), full_page=False)

            # ---- 10개국어: 문구가 잘리거나 배지와 겹치지 않는지
            widths = {}
            for lg in LANGS:
                await page.evaluate("l => localStorage.setItem('dk.signal.lang', l)", lg)
                await open_votes(page)
                st = await page.evaluate(STATE)
                gg = await page.evaluate(GEO)
                widths[lg] = {"label": st["label"], "banner": st["banner"],
                              "badgeR": gg["badge"]["r"], "ckL": gg["ck"]["l"],
                              "clip": gg["ckLabelClip"], "ckW": gg["ck"]["w"]}
                check(f"lang {lg}: label present + no overlap",
                      bool(st["label"]) and gg["ck"]["l"] >= gg["badge"]["r"] and gg["ckLabelClip"] is False,
                      widths[lg])
            print("label widths:", json.dumps({k: (v["label"], v["ckW"]) for k, v in widths.items()}, ensure_ascii=False))

            # ---- 화이트 베이스 / 좁은 폭
            await page.evaluate("""() => { localStorage.setItem('dk.signal.lang','ko'); localStorage.setItem('dk.signal.base','white'); }""")
            await open_votes(page)
            g2 = await page.evaluate(GEO)
            check("white base: no overlap", g2 and g2["ck"]["l"] >= g2["badge"]["r"], g2 and (g2["badge"]["r"], g2["ck"]["l"]))
            await page.screenshot(path=str(ROOT / "scratch" / "vote-dday" / "v3310-white-390.png"))
            await page.evaluate("() => localStorage.setItem('dk.signal.base','black')")

            await page.set_viewport_size({"width": 320, "height": 720})
            await open_votes(page)
            g3 = await page.evaluate(GEO)
            check("320px: no overlap", g3 and g3["ck"]["l"] >= g3["badge"]["r"], g3 and (g3["badge"]["r"], g3["ck"]["l"]))
            check("320px: no horizontal overflow", g3 and g3["scrollW"] <= g3["clientW"], g3 and (g3["scrollW"], g3["clientW"]))

            # ---- 언어 키 10개 동일
            keys = await page.evaluate("() => { const o={}; I18N.LANGS.forEach(l=>{o[l.code]=I18N.keys(l.code).length}); return o; }")
            check("all 10 languages same key count", len(set(keys.values())) == 1, keys)

            check("no page errors", not errs, errs[:3])
            await b.close()
    finally:
        srv.terminate()

    print("\n== verify v3.31.0 ==")
    print(f"{pass_n} passed, {len(fail)} failed")
    if fail:
        print("failed:", ", ".join(fail))
        sys.exit(1)


if __name__ == "__main__":
    (ROOT / "scratch" / "vote-dday").mkdir(parents=True, exist_ok=True)
    asyncio.run(main())
