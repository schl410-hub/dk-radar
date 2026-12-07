# -*- coding: utf-8 -*-
"""v3.45.0 오늘 마감 투표 홈 한 줄 배너 + 진입 투표 팝업 강조 · 질문 번호 배지 · 번역 제목 지구본 1개 검증

    cd work/dk-radar
    export LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu
    python3 tools/verify_v3450.py

정적(파일) 검사 + 실제 화면(로컬 목 서버 · Chromium) 검사.
화면 검사는 시계를 2026-12-07 11:00 KST 로 고정합니다 — 스타즈 투표(12-07 23:59:59)가
'오늘 마감'인 날이라, 마감이 지난 뒤에도 같은 화면을 재현할 수 있습니다.
"""
import asyncio
import json
from datetime import datetime, timezone, timedelta
import os
import pathlib
import re
import subprocess
import sys
import time

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8831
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
html = (ROOT / "index.html").read_text(encoding="utf-8")

check("home banner element", 'id="ddayBn"' in html)
check("banner renderer", "function renderDdayBanner" in appjs)
check("shared dday list", "function voteDdayList" in appjs and "function voteShortWho" in appjs)
check("banner checkbox uses shared store", 'data-vote-done="' + "' + esc(v.id) + '" in appjs or "data-vote-done=\\\"" in appjs)
check("popup item dday classes", "is-dd-done" in appjs and "' is-dd'" in appjs)
check("popup checkbox in title row", 'vp-name-row' in appjs)
check("minute tick covers all three", "function voteMinuteTick" in appjs and "voteMinuteTick();" in appjs)
check("banner added to layout", "$('#ddayBn')" in appjs and "dday.style.order" in appjs)
check("css banner", ".dd-bn {" in styles and ".dd-bn.is-done" in styles)
check("css popup amber inset", "#votePop .vp-item.is-dd {" in styles and "inset 3px 0 0 0 var(--dday)" in styles)
check("css popup done", "#votePop .vp-item.is-dd-done {" in styles)
check("question badge number on", "var FC_QBADGE_NO = true;" in appjs)
check("translate title single globe", "tr-k\">' + esc(T('fc.trLabel'" in appjs)
check("no double globe in tr title", "'🌐 ' + esc(T('fc.trLabel'" not in appjs)
check("version package 3.45.0", json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"] == "3.45.0")
check("version api 3.45.0", "const VERSION = '3.45.0';" in (ROOT / "api/config.js").read_text(encoding="utf-8"))
check("version app 3.45.0", "var FC_APP_VERSION = '3.45.0';" in appjs)
check("sw cache v70", "dk-signal-v70" in sw)

KEYS = ["ddTitle", "ddGo"]
miss = [k for k in KEYS if i18n.count(f"'vote.{k}':") != 10]
check("2 new keys × 10 languages", not miss, miss)

# ---------------------------------------------------------------- 화면 검사
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]


def clock_script(iso):
    return """
(() => {
  const FIXED = Date.parse('%s');
  const Real = Date;
  class FakeDate extends Real {
    constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
    static now() { return FIXED; }
  }
  window.Date = FakeDate;
  try {
    const d = new Date();
    const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    localStorage.setItem('dk.signal.supPop.hide', t);
    localStorage.setItem('dk.signal.votePop.hide', t);
    localStorage.setItem('dk.signal.lang', 'ko');
    localStorage.setItem('dk.signal.base', 'black');
    localStorage.setItem('dk.signal.point', 'signal');
  } catch (e) {}
})();
""" % iso


HIDE = """() => { document.querySelectorAll('#supPop,#onboard').forEach(e=>{if(e)e.style.display='none';}); }"""

STATE = """() => {
  const b = document.getElementById('ddayBn');
  const r = b.getBoundingClientRect();
  const pick = document.getElementById('pickBanner').getBoundingClientRect();
  const chb = document.getElementById('cheerBn');
  const chbR = chb ? chb.getBoundingClientRect() : null;
  const ck = b.querySelector('[data-vote-done]');
  const ckr = ck ? ck.getBoundingClientRect() : null;
  const go = b.querySelector('[data-dd-go]');
  const ev = b.querySelector('.dd-ev');
  const rr = e => { const x = e.getBoundingClientRect(); return [Math.round(x.left*10)/10, Math.round(x.top*10)/10, Math.round(x.width*10)/10, Math.round(x.height*10)/10]; };
  return {
    hidden: b.hidden, cls: b.className,
    box: [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)],
    pickBottom: Math.round(pick.bottom + scrollY),
    chbTop: chbR ? Math.round(chbR.top + scrollY) : null,
    title: b.querySelector('.dd-now') ? b.querySelector('.dd-now').textContent : null,
    chip: b.querySelector('.dd-chip') ? b.querySelector('.dd-chip').textContent : null,
    ev: ev ? ev.textContent : null,
    who: b.querySelector('.dd-who') ? b.querySelector('.dd-who').textContent : null,
    time: b.querySelector('.dd-time') ? b.querySelector('.dd-time').textContent : null,
    go: go ? go.textContent : null,
    ck: ck ? { checked: ck.getAttribute('aria-checked'), label: ck.querySelector('.dd-cktxt').textContent } : null,
    ckBox: ckr ? rr(ck) : null,
    evClip: ev ? ev.scrollWidth > ev.clientWidth + 1 : null,
    ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    store: localStorage.getItem('dk.signal.voteDone'),
    now: String(new Date()),
    popOpen: !document.getElementById('votePop').hidden
  };
}"""

POP = """() => {
  const pop = document.getElementById('votePop');
  const li = document.querySelector('#votePopList .vp-item.is-dd, #votePopList .vp-item.is-dd-done');
  if (!li) return null;
  const r = li.getBoundingClientRect();
  const ck = li.querySelector('.vp-ck');
  const nm = li.querySelector('.vp-name');
  const go = li.querySelector('.vp-go');
  const cs = getComputedStyle(li), cks = getComputedStyle(go);
  const range = document.createRange(); range.selectNodeContents(nm);
  const nr = range.getBoundingClientRect();
  const rr = e => { const x = e.getBoundingClientRect(); return [Math.round(x.left*10)/10, Math.round(x.top*10)/10, Math.round(x.width*10)/10, Math.round(x.height*10)/10]; };
  return {
    open: !pop.hidden, cls: li.className,
    badge: li.querySelector('.vp-dday').textContent,
    when: li.querySelector('.vp-when').textContent,
    hasLeft: !!li.querySelector('.vote-dday-left'),
    ck: ck ? { checked: ck.getAttribute('aria-checked'), label: ck.querySelector('.vp-cktxt').textContent } : null,
    ckLeft: ck ? Math.round(ck.getBoundingClientRect().left*10)/10 : null,
    nameRight: Math.round(nr.right*10)/10,
    ckClip: ck ? ck.querySelector('.vp-cktxt').scrollWidth > ck.querySelector('.vp-cktxt').clientWidth + 1 : null,
    border: cs.borderTopColor, shadow: cs.boxShadow.slice(0, 40),
    goColor: cks.color,
    box: [Math.round(r.left), Math.round(r.width)],
    ov: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
}"""

CHEER_FIX = {
    "ok": True, "player": "doran", "sort": "new", "kind": "all", "offset": 0, "limit": 20,
    "total": 2, "songTotal": 0, "remaining": 0, "today": 2,
    "items": [
        {"id": "c-q4", "nick": "수아", "text": "도란 오늘도 화이팅!", "ts": 1765000000000, "hearts": 3,
         "lang": "ko", "bookType": None, "kind": "cheer", "song": None, "dupSong": False,
         "q": {"date": "2026-12-07", "no": 4, "chip": 1}},
        {"id": "c-en", "nick": "fan", "text": "Great play today!", "ts": 1764990000000, "hearts": 1,
         "lang": "en", "bookType": None, "kind": "cheer", "song": None, "dupSong": False, "q": None}
    ],
    "react": {"today": 0, "byKind": {}, "mine": []},
    "question": {"no": 5, "date": "2026-12-07", "counts": [0, 0, 0, 0], "sum": 0, "votes": [0, 0, 0, 0], "mine": []},
    "anniv": {}
}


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
            await ctx.add_init_script(clock_script("2026-12-07T11:00:00+09:00"))
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errs.append(str(e)))

            async def open_home():
                await page.goto(BASE, wait_until="networkidle")
                await page.wait_for_timeout(900)
                await page.evaluate(HIDE)
                await page.wait_for_timeout(200)

            await open_home()
            s = await page.evaluate(STATE)
            check("banner visible on D-DAY", s["hidden"] is False, s)
            check("banner directly under MY PICK", abs(s["box"][1] - s["pickBottom"]) <= 12, (s["box"][1], s["pickBottom"]))
            check("banner before cheer card", s["chbTop"] is None or s["chbTop"] >= s["box"][1] + s["box"][3], (s["chbTop"], s["box"]))
            check("banner 358 wide", s["box"][2] == 358, s["box"])
            check("banner height ~54-58", 50 <= s["box"][3] <= 70, s["box"][3])
            check("title 오늘 마감 투표", s["title"] == "오늘 마감 투표", s["title"])
            check("countdown chip", s["chip"] and "남음" in s["chip"], s["chip"])
            check("event name", s["ev"] == "명예의 전당 스타즈", s["ev"])
            check("candidates without real names", s["who"] == "카나비 · 딜라이트", s["who"])
            check("deadline 23:59 KST", s["time"] == "23:59 KST", s["time"])
            check("CTA 투표하기", s["go"] == "투표하기", s["go"])
            check("checkbox off + 참여 완료", s["ck"] == {"checked": "false", "label": "참여 완료"}, s["ck"])
            check("no horizontal overflow", s["ov"] <= 0, s["ov"])

            # ---- 참여 완료 (배너) → 앰버 해제 · 민트 체크 · 칩 사라짐
            url_before = page.url
            await page.click("#ddayBn .dd-ck")
            await page.wait_for_timeout(400)
            s = await page.evaluate(STATE)
            check("banner done class", "is-done" in s["cls"], s["cls"])
            check("countdown chip gone", s["chip"] is None, s["chip"])
            check("mint checked", s["ck"] == {"checked": "true", "label": "참여 완료"}, s["ck"])
            check("stored today", s["store"] and json.loads(s["store"]) == {"date": "2026-12-07", "ids": {"esports-hof-stars-2026": 1}}, s["store"])
            check("no navigation on toggle", page.url == url_before, page.url)

            # ---- 진입 투표 팝업 (배너 CTA)
            await page.click("[data-dd-go]")
            await page.wait_for_timeout(500)
            p = await page.evaluate(POP)
            check("popup opens from banner", p and p["open"] and "is-dd-done" in p["cls"], p and p["cls"])
            check("done badge ✓ 참여 완료", p and p["badge"] == "✓ 참여 완료", p and p["badge"])
            check("done hides countdown", p and p["hasLeft"] is False, p and p["when"])
            check("done label 해제", p and p["ck"] and p["ck"]["label"] == "해제", p and p["ck"])
            check("CTA label stays readable", p and p["goColor"] not in ("rgba(0, 0, 0, 0)",), p and p["goColor"])

            # 다시 눌러 해제 → 앰버 강조 복귀
            await page.click("#votePopList .vp-item.is-dd-done .vp-ck")
            await page.wait_for_timeout(400)
            p = await page.evaluate(POP)
            check("undo in popup", p and "is-dd" in p["cls"] and "is-dd-done" not in p["cls"], p and p["cls"])
            check("amber badge 오늘 마감 · 23:59 KST", p and p["badge"] == "오늘 마감 · 23:59 KST", p and p["badge"])
            check("countdown + period", p and p["hasLeft"] and "12.02 ~ 12.07 23:59" in p["when"], p and p["when"])
            check("amber inset bar", p and "rgb(255, 180, 92)" in p["shadow"], p and p["shadow"])
            check("checkbox right of title", p and p["nameRight"] < p["ckLeft"], p and (p["nameRight"], p["ckLeft"]))
            check("label not clipped", p and p["ckClip"] is False, p and p["ck"])
            check("popup no overflow", p and p["ov"] <= 0, p and p["ov"])

            # 팝업에서 완료 → 닫으면 홈 배너도 차분해짐
            await page.click("#votePopList .vp-item.is-dd .vp-ck")
            await page.wait_for_timeout(400)
            await page.click("#votePopDone")
            await page.wait_for_timeout(400)
            s = await page.evaluate(STATE)
            check("popup done syncs home banner", "is-done" in s["cls"] and s["chip"] is None, s)

            # ---- 캘린더 > 투표 탭도 같은 저장값
            await page.click('.tab[data-tab="official"]')
            await page.wait_for_timeout(500)
            await page.click('[data-official-view="votes"]')
            await page.wait_for_timeout(600)
            v = await page.evaluate("""() => { const host=document.getElementById('votesHost'); const d=host.querySelector('.vote-item.is-ddone');
              const ck=d?d.querySelector('.vote-dday-ck'):null; return d?{done:!!d, label:ck?ck.querySelector('.vck-txt').textContent:null, badge:d.querySelector('.vote-badge').textContent}:null; }""")
            check("calendar vote list shares done state", v and v["done"] and v["label"] == "해제", v)
            # 되돌려 두기
            await page.click(".vote-item.is-ddone .vote-dday-ck")
            await page.wait_for_timeout(400)
            await page.click('.tab[data-tab="feed"]')
            await page.wait_for_timeout(500)
            await page.evaluate(HIDE)

            # ---- 10개국어: 홈 배너
            widths = {}
            for lg in LANGS:
                await page.evaluate("l => { localStorage.setItem('dk.signal.lang', l); I18N.setLang(l); }", lg)
                await page.wait_for_timeout(350)
                s2 = await page.evaluate(STATE)
                widths[lg] = {"title": s2["title"], "chip": s2["chip"], "h": s2["box"][3], "ov": s2["ov"]}
                check(f"lang {lg}: banner text + no overflow",
                      bool(s2["title"]) and bool(s2["chip"]) and bool(s2["ck"]) and s2["box"][3] > 40 and s2["ov"] <= 0 and s2["evClip"] is False,
                      widths[lg])
            print("banner per language:", json.dumps(widths, ensure_ascii=False))

            # ---- 10개국어: 팝업 카드
            await page.evaluate("l => { localStorage.setItem('dk.signal.lang', l); I18N.setLang(l); }", "ko")
            await page.wait_for_timeout(300)
            popw = {}
            for lg in LANGS:
                await page.evaluate("l => { localStorage.setItem('dk.signal.lang', l); I18N.setLang(l); }", lg)
                await page.wait_for_timeout(300)
                await page.click("[data-dd-go]")
                await page.wait_for_timeout(450)
                pp = await page.evaluate(POP)
                popw[lg] = {"badge": pp and pp["badge"], "label": pp and pp["ck"] and pp["ck"]["label"], "ov": pp and pp["ov"]}
                check(f"lang {lg}: popup no overlap/clip",
                      bool(pp) and pp["nameRight"] < pp["ckLeft"] and pp["ckClip"] is False and pp["ov"] <= 0,
                      popw[lg])
                await page.click("#votePopDone")
                await page.wait_for_timeout(250)
            print("popup per language:", json.dumps(popw, ensure_ascii=False))

            # ---- 320px
            await page.evaluate("() => { localStorage.setItem('dk.signal.lang','ko'); }")
            await page.set_viewport_size({"width": 320, "height": 700})
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(1100)
            await page.evaluate(HIDE)
            s3 = await page.evaluate(STATE)
            check("320px: banner fits", s3["box"][2] == 288 and s3["ov"] <= 0, s3["box"])
            await page.click("[data-dd-go]")
            await page.wait_for_timeout(450)
            p3 = await page.evaluate(POP)
            check("320px: popup no overlap", p3 and p3["nameRight"] < p3["ckLeft"] and p3["ov"] <= 0, p3 and (p3["nameRight"], p3["ckLeft"]))
            await page.screenshot(path=str(ROOT / "scratch" / "v3450" / "pop-320.png"))
            await page.click("#votePopDone")

            # ---- 화이트 베이스
            await page.set_viewport_size({"width": 390, "height": 844})
            await page.evaluate("() => { localStorage.setItem('dk.signal.base','white'); }")
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(1100)
            await page.evaluate(HIDE)
            s4 = await page.evaluate(STATE)
            check("white: banner visible, no overflow", s4["hidden"] is False and s4["ov"] <= 0, s4["box"])
            await page.click("#ddayBn .dd-ck")
            await page.wait_for_timeout(350)
            wd = await page.evaluate("""() => { const b=document.getElementById('ddayBn'); return {cls:b.className, border:getComputedStyle(b).borderTopColor}; }""")
            check("white done: calm mint border", "is-done" in wd["cls"] and "136, 219, 225" in wd["border"], wd)
            await page.click("#ddayBn .dd-ck")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(ROOT / "scratch" / "v3450" / "home-white.png"))
            await page.evaluate("() => { localStorage.setItem('dk.signal.base','black'); }")

            # ---- 마감 직전 / 마감 뒤
            ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=True, has_touch=True)
            await ctx2.add_init_script(clock_script("2026-12-07T23:59:30+09:00"))
            pg2 = await ctx2.new_page()
            pg2.on("pageerror", lambda e: errs.append(str(e)))
            await pg2.goto(BASE, wait_until="networkidle")
            await pg2.wait_for_timeout(1000)
            await pg2.evaluate(HIDE)
            s5 = await pg2.evaluate(STATE)
            check("23:59:30 → 곧 마감", s5["chip"] and "곧 마감" in s5["chip"], s5["chip"])
            await ctx2.close()

            ctx3 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=True, has_touch=True)
            await ctx3.add_init_script(clock_script("2026-12-08T00:10:00+09:00"))
            pg3 = await ctx3.new_page()
            pg3.on("pageerror", lambda e: errs.append(str(e)))
            await pg3.goto(BASE, wait_until="networkidle")
            await pg3.wait_for_timeout(1000)
            await pg3.evaluate(HIDE)
            s6 = await pg3.evaluate(STATE)
            check("마감 뒤 → 배너 숨김", s6["hidden"] is True, s6)
            await ctx3.close()

            # ---- 1분마다 카운트다운이 실제로 줄어드는지 (가짜 시계로 5분 진행)
            KST = timezone(timedelta(hours=9))
            ctx4 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul", is_mobile=True, has_touch=True)
            pg4 = await ctx4.new_page()
            pg4.on("pageerror", lambda e: errs.append(str(e)))
            await pg4.clock.install(time=datetime(2026, 12, 7, 21, 0, 0, tzinfo=KST))
            await pg4.goto(BASE, wait_until="domcontentloaded")
            await pg4.clock.run_for(2500)
            await pg4.evaluate(HIDE)
            c1 = await pg4.evaluate("() => { const e = document.querySelector('#ddayBn .dd-cd-t'); return e ? e.textContent : null; }")
            await pg4.clock.fast_forward(5 * 60 * 1000)
            c2 = await pg4.evaluate("() => { const e = document.querySelector('#ddayBn .dd-cd-t'); return e ? e.textContent : null; }")
            check("banner countdown ticks every minute", c1 and c2 and c1 != c2, (c1, c2))
            await pg4.click("[data-dd-go]")
            await pg4.clock.run_for(600)
            d1 = await pg4.evaluate("() => { const e = document.querySelector('#votePopList .vp-item.is-dd .vdl-t'); return e ? e.textContent : null; }")
            await pg4.clock.fast_forward(5 * 60 * 1000)
            d2 = await pg4.evaluate("() => { const e = document.querySelector('#votePopList .vp-item.is-dd .vdl-t'); return e ? e.textContent : null; }")
            check("popup countdown ticks every minute", d1 and d2 and d1 != d2, (d1, d2))
            await ctx4.close()

            # ---- 기록실: 💬 오늘의 질문 · Q4 배지 + 번역 제목 🌐 1개
            async def route_cheer(route):
                u = route.request.url
                if "tr=1" in u:
                    await route.fulfill(status=200, content_type="application/json",
                                        body=json.dumps({"ok": True, "text": "오늘 멋진 플레이였어요!", "to": "ko"}))
                else:
                    await route.fulfill(status=200, content_type="application/json",
                                        body=json.dumps(CHEER_FIX, ensure_ascii=False))
            await page.route("**/api/cheer*", route_cheer)
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(1000)
            await page.evaluate(HIDE)
            await page.click('.tab[data-tab="records"]')
            await page.wait_for_timeout(500)
            await page.click('[data-rec-view="cheer"]')
            await page.wait_for_timeout(1800)
            fc = await page.evaluate("""() => {
              const q = document.querySelector('#fcList .ci[data-fc-id="c-q4"] .ann.qb');
              const en = document.querySelector('#fcList .ci[data-fc-id="c-en"]');
              const trk = en ? en.querySelector('.tr-k') : null;
              const trText = trk ? trk.textContent : null;
              return { q: q ? q.textContent : null,
                       qNo: q ? !!q.textContent.match(/Q\\s*4/) : false,
                       trTitle: trText,
                       globes: trText ? (trText.match(/🌐/g) || []).length : 0,
                       items: document.querySelectorAll('#fcList .ci').length };
            }""")
            check("question badge shows Q4", fc["q"] and "Q4" in fc["q"], fc["q"])
            check("translate title exactly one globe", fc["globes"] == 1, fc["trTitle"])

            # ---- 언어 키 수 동일
            keys = await page.evaluate("() => { const o={}; I18N.LANGS.forEach(l=>{o[l.code]=I18N.keys(l.code).length}); return o; }")
            check("all 10 languages same key count", len(set(keys.values())) == 1, keys)

            check("no page errors", not errs, errs[:3])
            await b.close()
    finally:
        srv.terminate()

    print("\n== verify v3.45.0 ==")
    print(f"{pass_n} passed, {len(fail)} failed")
    if fail:
        print("failed:", ", ".join(fail))
        sys.exit(1)


if __name__ == "__main__":
    (ROOT / "scratch" / "v3450").mkdir(parents=True, exist_ok=True)
    asyncio.run(main())
