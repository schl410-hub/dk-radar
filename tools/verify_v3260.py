"""v3.26.0 검증 — 스매쉬 2주년 서포트 · 서포트마다 따로 뜨는 진입 단독 팝업(1/2 → 2/2)

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu python3 tools/verify_v3260.py

확인하는 것
  1) data.js SUPPORTS — 쇼메이커 9주년 · 스매쉬 2주년 두 건, 확정 일정(모금 2026.12.03~2027.01.03 ·
     메시지북 ~2026.12.31 · 드랍 전달 2027.01.24 예정), 주최자 원본 포스터(webp) 파일이 실제로 있음
  2) 10개국어 i18n 키(sup.kickerSeq·sup.subPop·sup.homeGroup·sup.deliverLabel·sup.deliverTbd·
     sup.posterAltN·sup.openPop)가 모두 있고 빈 값이 아님
  3) 진입: 투표 팝업 → 쇼메이커 9주년 단독 팝업(1/2) → 닫기 → 스매쉬 2주년 단독 팝업(2/2) → 닫기 → 끝
     (탭 UI 없음, index.html 에 sup-tabs 없음)
  4) '오늘 하루 보지 않기'는 서포트별로 저장되고, 그 서포트만 건너뛰고 다음 서포트는 이어서 뜸
  5) 홈 '다가오는 일정 & 투표' 묶음 카드 — 두 줄을 각각 누르면 그 서포트 단독 팝업이 열림
  6) 캘린더 날짜 상세의 서포트 카드 머리를 누르면 상세를 닫고 그 서포트 단독 팝업이 열림
  7) 10개국어로 팝업을 열어 문구·좁은 라벨(72px)이 넘치지 않는지, 콘솔 에러 0
결과물: /workspace/downloads/dk-signal/_v3260-local-*.png
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

PORT = 8791
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env.setdefault("DK_FIXTURE", "none")
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise RuntimeError("server failed: " + out.decode("utf-8", "replace")[:2000])


# ---------------------------------------------------------------- 정적 검사
def static_checks():
    src = (ROOT / "data.js").read_text(encoding="utf-8")
    js = """
    const fs = require('fs'), vm = require('vm');
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('data.js', 'utf8') + '; globalThis.OUT = SUPPORTS;', ctx);
    console.log(JSON.stringify(ctx.OUT));
    """
    out = subprocess.run([node_bin(), "-e", js], cwd=str(ROOT), capture_output=True, text=True)
    if out.returncode != 0:
        check("data.js SUPPORTS 파싱", False, out.stderr)
        return {}
    sup = json.loads(out.stdout)
    by = {s["id"]: s for s in sup}
    check("SUPPORTS 두 건 (쇼메이커 9주년 · 스매쉬 2주년)", len(sup) == 2 and {"showmaker-9th", "smash-2nd"} <= set(by), list(by))
    sm = by.get("smash-2nd", {})
    check("스매쉬 모금 2026.12.03 ~ 2027.01.03",
          sm.get("fund") == {"start": "2026-12-03", "end": "2027-01-03"}, sm.get("fund"))
    check("스매쉬 메시지북 ~ 2026.12.31", (sm.get("messagebook") or {}).get("end") == "2026-12-31"
          and (sm.get("messagebook") or {}).get("start") is None, sm.get("messagebook"))
    check("스매쉬 드랍 전달 2027.01.24 (예정 메모)", (sm.get("deliver") or {}).get("date") == "2027-01-24"
          and "예정" in ((sm.get("deliver") or {}).get("note") or {}).get("ko", ""), sm.get("deliver"))
    check("스매쉬 주최 @positiiivez · 원문 링크", sm.get("host") == "@positiiivez"
          and sm.get("url") == "https://x.com/positiiivez/status/2128159289252741483", [sm.get("host"), sm.get("url")])
    poster = ROOT / str(sm.get("poster", "")).replace("./", "")
    check("스매쉬 포스터 파일 존재 (원본 webp 그대로)", poster.exists() and poster.stat().st_size > 10000,
          [str(poster), poster.stat().st_size if poster.exists() else None])
    check("쇼메이커 9주년 일정 (모금 ~12.28 · 메시지북 ~12.22 · 팬아트·사진 ~12.28 · 드랍 2027.01.19)",
          by.get("showmaker-9th", {}).get("fund", {}).get("end") == "2026-12-28"
          and by.get("showmaker-9th", {}).get("messagebook", {}).get("end") == "2026-12-22"
          and by.get("showmaker-9th", {}).get("fanart", {}).get("end") == "2026-12-28"
          and by.get("showmaker-9th", {}).get("fanart", {}).get("email") == "smk23zip@gmail.com"
          and by.get("showmaker-9th", {}).get("deliver", {}).get("date") == "2027-01-19", by.get("showmaker-9th"))

    # i18n 키 10개국어
    js2 = """
    const fs = require('fs'), vm = require('vm');
    const win = {};
    const ctx = { window: win, console: console,
      document: { documentElement: { setAttribute: function () {} }, addEventListener: function () {},
        querySelector: function () { return null; }, title: '' },
      localStorage: { getItem: function () { return null; }, setItem: function () {} } };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('i18n.js', 'utf8'), ctx);
    const keys = ['sup.kickerSeq','sup.subPop','sup.homeGroup','sup.deliverLabel','sup.deliverTbd','sup.posterAltN','sup.openPop'];
    const out = {};
    const I = win.I18N;
    for (const code of ['ko','en','ja','zh','tw','vi','es','pt','th','id']) {
      I.setLang(code, { silent: true });
      out[code] = {};
      for (const k of keys) out[code][k] = I.t(k, { i: 1, n: 2, host: '@x', fund: '2027.01.03', name: 'N' });
    }
    console.log(JSON.stringify(out));
    """
    out2 = subprocess.run([node_bin(), "-e", js2], cwd=str(ROOT), capture_output=True, text=True)
    if out2.returncode != 0:
        check("i18n sup.* 키 10개국어", False, out2.stderr)
    else:
        d = json.loads(out2.stdout)
        missing = [(c, k) for c in LANGS for k, v in d[c].items() if not v or ("{" in v and k != "sup.posterAltN")]
        check("i18n sup.* 키 10개국어 (빈 값·미치환 없음)", not missing, missing[:6])
        check("영어 kicker 'FAN SUPPORT · NOTICE 1 / 2'", d["en"]["sup.kickerSeq"] == "FAN SUPPORT · NOTICE 1 / 2",
              d["en"]["sup.kickerSeq"])

    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check("탭 UI 없음 (index.html 에 sup-tabs·supTab 없음)", "sup-tabs" not in html and "supTab" not in html)
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    check("좁은 라벨 폭 64px→72px", ".sup-lines span, .sup-rows span {\n  flex: none; width: 72px;" in css)
    cfg = (ROOT / "api" / "config.js").read_text(encoding="utf-8")
    check("/api/config VERSION 3.26.1", "const VERSION = '3.26.1';" in cfg)
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    check("sw.js 캐시 버스트 dk-signal-v41", "dk-signal-v41" in sw)
    return by


# ---------------------------------------------------------------- 브라우저 검사
async def read_popup(page):
    return await page.evaluate("""() => {
      const m = document.getElementById('supPop');
      const q = (s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; };
      return {
        open: !!m && !m.hidden,
        kicker: q('#supPopKicker'),
        title: q('#supPopTitleText'),
        em: q('#supPopTitleEm'),
        sub: q('#supPopSub'),
        poster: (document.getElementById('supPoster') || {}).getAttribute ? document.getElementById('supPoster').getAttribute('src') : '',
        posterLoaded: (() => { const i = document.getElementById('supPoster'); return i ? [i.naturalWidth, i.naturalHeight] : null; })(),
        lines: Array.from(document.querySelectorAll('#supPopLines li')).map(li => li.innerText.replace(/\\s+/g, ' ').trim()),
        go: (document.getElementById('supPopGo') || {}).href || '',
        note: q('.sup-pop .vp-note'),
        tabs: !!document.querySelector('#supPop .sup-tabs'),
      };
    }""")


async def close_vote(page):
    if await page.evaluate("() => { const v = document.getElementById('votePop'); return v && !v.hidden; }"):
        await page.click("#votePopDone")
        return True
    return False


async def wait_popup(page, timeout_s=8):
    for _ in range(timeout_s * 10):
        st = await read_popup(page)
        if st["open"]:
            return st
        await page.wait_for_timeout(100)
    return await read_popup(page)


async def main():
    static_checks()
    server = start_server()
    try:
        async with async_playwright() as p:
            opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none", "--disable-dev-shm-usage"]}
            chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
            if chrome.exists():
                opts["executable_path"] = str(chrome)
            browser = await p.chromium.launch(**opts)
            errors = []

            # ---------- 1) 진입 순차 팝업
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(500)
            # v3.26.1 — 진입은 서포트(1/2 → 2/2) 먼저, 투표 팝업은 마지막
            st1 = await wait_popup(page)
            check("진입 1/2 — 쇼메이커 9주년 단독 팝업", st1["open"] and st1["title"] == "쇼메이커 9주년 서포트", st1)
            check("1/2 kicker 'FAN SUPPORT · 안내 1 / 2'", st1["kicker"] == "FAN SUPPORT · 안내 1 / 2", st1["kicker"])
            check("1/2 포스터 = showmaker jpg", st1["poster"].endswith("showmaker-9th-support.jpg"), st1["poster"])
            check("1/2 탭 UI 없음", st1["tabs"] is False, st1["tabs"])
            check("1/2 네 줄 (모금·메시지북·팬아트·사진·드랍 전달)", len(st1["lines"]) == 4 and "2027.01.19" in st1["lines"][3] and "2026.12.28" in st1["lines"][2], st1["lines"])
            check("1/2 부제에 주최·모금", "쇼랑단 구함" in st1["sub"] and "12.28" in st1["sub"], st1["sub"])
            vote_open_first = await page.evaluate("() => { const v = document.getElementById('votePop'); return !!v && !v.hidden; }")
            check("진입 — 서포트가 뜰 때 투표 팝업은 아직 닫혀 있음", vote_open_first is False, vote_open_first)
            await page.screenshot(path=str(OUT / "_v3260-local-showmaker-popup.png"))

            await page.click("#supPopDone")
            st2 = await wait_popup(page)
            check("닫으면 이어서 2/2 — 스매쉬 2주년 단독 팝업", st2["open"] and st2["title"] == "스매쉬 2주년 서포트", st2)
            check("2/2 kicker 'FAN SUPPORT · 안내 2 / 2'", st2["kicker"] == "FAN SUPPORT · 안내 2 / 2", st2["kicker"])
            check("2/2 주최 (@positiiivez)", st2["em"] == "(@positiiivez)", st2["em"])
            check("2/2 포스터 = smash webp (원본 그대로)", st2["poster"].endswith("smash-2nd-support.webp"), st2["poster"])
            check("2/2 포스터 실제 로드 (810×810)", st2["posterLoaded"] == [810, 810], st2["posterLoaded"])
            check("2/2 모금 2026.12.03 ~ 2027.01.03", any("2026.12.03 ~ 2027.01.03" in l for l in st2["lines"]), st2["lines"])
            check("2/2 메시지북 '~ 2026.12.31'", any("2026.12.31" in l and l.startswith("메시지북") for l in st2["lines"]), st2["lines"])
            check("2/2 드랍 전달 2027.01.24 · 예정", any("2027.01.24" in l and "예정" in l for l in st2["lines"]), st2["lines"])
            check("2/2 원문 X 링크 = positiiivez", "positiiivez/status/2128159289252741483" in st2["go"], st2["go"])
            check("2/2 하단 안내 = 포스터·원문 X", "포스터" in st2["note"] and "X" in st2["note"], st2["note"])
            await page.screenshot(path=str(OUT / "_v3260-local-smash-popup.png"))

            await page.click("#supPopDone")
            await page.wait_for_timeout(900)
            st3 = await read_popup(page)
            check("마지막 서포트를 닫으면 더 뜨지 않음", st3["open"] is False, st3)
            # v3.26.1 — 서포트가 모두 끝나면 투표 팝업이 이어서
            vote_after = await page.evaluate("() => { const v = document.getElementById('votePop'); return !!v && !v.hidden; }")
            check("서포트(2/2)를 닫으면 투표 팝업이 이어서 뜸", vote_after is True, vote_after)
            if vote_after:
                await page.screenshot(path=str(OUT / "_v3261-local-vote-last.png"))
                await page.click("#votePopDone")
                await page.wait_for_timeout(900)
            check("투표 팝업까지 닫으면 진입 안내 끝",
                  (await read_popup(page))["open"] is False
                  and await page.evaluate("() => { const v = document.getElementById('votePop'); return !!v && !v.hidden; }") is False)

            # ---------- 2) 홈 묶음 카드
            home = await page.evaluate("""() => {
              const card = document.querySelector('#homeSched .hm-ev.is-support');
              return {
                exists: !!card,
                multi: !!document.querySelector('#homeSched .hm-ev.is-support.is-multi'),
                rows: Array.from(document.querySelectorAll('#homeSched .sup-row')).map(b => ({
                  id: b.getAttribute('data-sup-open'), text: b.innerText.replace(/\\s+/g, ' ').trim() })),
                n: (document.querySelector('#homeSched .hm-ev.is-support .hv-n') || {}).textContent || '',
              };
            }""")
            check("홈 — 팬 서포트 묶음 카드 (2줄)", home["exists"] and home["multi"] and len(home["rows"]) == 2
                  and home["n"] == "2", home)
            check("홈 — 줄마다 그 서포트 id", [r["id"] for r in home["rows"]] == ["showmaker-9th", "smash-2nd"], home["rows"])
            check("홈 — 해 넘김 표기 ~2027.01.03", any("2027.01.03" in r["text"] for r in home["rows"]), home["rows"])
            await page.evaluate("() => { const c = document.querySelector('#homeSched .hm-ev.is-support'); c && c.scrollIntoView({ block: 'center' }); }")
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / "_v3260-local-home.png"))
            await page.evaluate("() => window.scrollTo(0, 0)")

            await page.click('#homeSched .sup-row[data-sup-open="smash-2nd"]')
            st4 = await wait_popup(page)
            check("홈 스매쉬 줄 → 스매쉬 단독 팝업", st4["open"] and st4["title"] == "스매쉬 2주년 서포트", st4["title"])
            await page.click("#supPopDone")
            await page.wait_for_timeout(700)
            check("홈에서 하나만 열고 닫으면 다른 팝업이 끼어들지 않음", (await read_popup(page))["open"] is False)
            await page.click('#homeSched .sup-row[data-sup-open="showmaker-9th"]')
            st5 = await wait_popup(page)
            check("홈 쇼메이커 줄 → 쇼메이커 단독 팝업", st5["open"] and st5["title"] == "쇼메이커 9주년 서포트", st5["title"])
            await page.click("#supPopDone")
            await page.wait_for_timeout(500)

            # ---------- 3) 캘린더 날짜 상세 → 단독 팝업
            await page.click('[data-tab="official"]')
            await page.wait_for_timeout(700)
            await page.click('[data-official-view="calendar"]')
            await page.wait_for_timeout(700)
            await page.click('[data-cal-day="2026-12-10"]')
            await page.wait_for_timeout(500)
            calids = await page.evaluate("""() => Array.from(document.querySelectorAll('#calSheet .sup-head[data-sup-open]')).map(b => b.getAttribute('data-sup-open'))""")
            check("캘린더 12.10 상세 — 서포트 카드 2건", calids == ["showmaker-9th", "smash-2nd"], calids)
            await page.screenshot(path=str(OUT / "_v3260-local-cal-day.png"))
            await page.click('#calSheet .sup-head[data-sup-open="smash-2nd"]')
            st6 = await wait_popup(page)
            cal_open = await page.evaluate("() => { const c = document.getElementById('calSheet'); return !!c && !c.hidden; }")
            check("캘린더 스매쉬 카드 → 상세 닫고 스매쉬 단독 팝업", st6["open"] and st6["title"] == "스매쉬 2주년 서포트" and not cal_open,
                  [st6["title"], cal_open])
            await page.screenshot(path=str(OUT / "_v3260-local-cal-popup.png"))
            await page.click("#supPopDone")
            await page.wait_for_timeout(400)

            # 캘린더 월 배지 — 두 서포트가 12월에 두 줄(lane)로 나란히
            cal = await page.evaluate("""() => {
              const bars = Array.from(document.querySelectorAll('#calGrid .cal-bar.cat-support'));
              return bars.map(b => ({ text: (b.textContent || '').trim(), area: b.style.gridArea }));
            }""")
            two = [b for b in cal if "스매쉬" in b["text"]]
            check("캘린더 12월 — 서포트 배지 2건이 서로 다른 lane(두 줄)",
                  len(two) >= 1 and len({b["area"].split("/")[0].strip() for b in cal}) >= 2, cal)
            check("캘린더 배지에 '🎁 스매쉬 2주년'", any("🎁 스매쉬 2주년" in b["text"] for b in cal), cal)

            # ---------- 4) '오늘 하루 보지 않기' — 서포트별
            ctx2 = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                             locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            p2 = await ctx2.new_page()
            p2.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            await p2.goto(BASE, wait_until="networkidle")
            await p2.wait_for_timeout(400)
            s1 = await wait_popup(p2)
            check("(새 기기) 1/2 쇼메이커 팝업", s1["open"] and s1["title"] == "쇼메이커 9주년 서포트", s1["title"])
            await p2.click("#supPopHide")
            s2 = await wait_popup(p2)
            check("'오늘 하루 보지 않기' 뒤에도 다음 서포트(2/2)는 이어서", s2["open"] and s2["title"] == "스매쉬 2주년 서포트", s2["title"])
            keys = await p2.evaluate("""() => {
              const out = {};
              for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf('supPop') > -1) out[k] = localStorage.getItem(k); }
              return out;
            }""")
            today = time.strftime("%Y-%m-%d")
            check("숨김 키가 서포트별 (showmaker-9th 만 오늘 날짜)",
                  keys.get("dk.signal.supPop.hide.showmaker-9th") == today
                  and keys.get("dk.signal.supPop.hide.smash-2nd") in (None, ""), keys)
            await p2.click("#supPopDone")
            await p2.wait_for_timeout(900)
            await close_vote(p2)
            await p2.reload(wait_until="networkidle")
            await p2.wait_for_timeout(1200)
            after = await wait_popup(p2, timeout_s=4)
            check("같은 기기 새로고침 — 숨긴 쇼메이커는 건너뛰고 스매쉬만", after["open"] and after["title"] == "스매쉬 2주년 서포트", after["title"])
            await ctx2.close()

            # ---------- 5) 10개국어 · 360px 좁은 라벨
            for code in LANGS:
                c3 = await browser.new_context(viewport={"width": 360, "height": 800}, device_scale_factor=2,
                                               locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
                p3 = await c3.new_page()
                p3.on("pageerror", lambda e: errors.append(f"pageerror[{code}]: " + str(e)))
                p3.on("console", lambda m: errors.append(f"console[{code}]: " + m.text) if m.type == "error" else None)
                await p3.goto(BASE + f"?lang={code}", wait_until="networkidle")
                await p3.wait_for_timeout(400)
                s = await wait_popup(p3)
                ok = s["open"] and s["title"] and s["lines"] and len(s["lines"]) == 3
                # 라벨이 두 줄로 접히지 않는지 (span 높이 ≤ 14px · scrollWidth ≤ clientWidth)
                label = await p3.evaluate("""() => {
                  const rows = Array.from(document.querySelectorAll('#supPopLines li'));
                  return rows.map(r => { const sp = r.querySelector('span'); return [sp.textContent, sp.clientWidth, sp.offsetHeight]; });
                }""")
                wrapped = [l for l in label if l[2] > 16]
                check(f"[{code}] 360px 스매쉬 팝업 정상 · 라벨 한 줄", ok and not wrapped, {"st": s["title"], "label": label})
                if code in ("en", "ko"):
                    await p3.screenshot(path=str(OUT / f"_v3260-local-{code}-360.png"))
                # 넘침(가로 스크롤) 없음
                ovf = await p3.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                check(f"[{code}] 360px 가로 넘침 없음", ovf <= 1, ovf)
                await c3.close()

            # ---------- 6) PC 1440 · 소프트(mint) 테마
            c4 = await browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2,
                                           locale="ko-KR", color_scheme="light", timezone_id="Asia/Seoul")
            p4 = await c4.new_page()
            p4.on("pageerror", lambda e: errors.append("pageerror[pc]: " + str(e)))
            p4.on("console", lambda m: errors.append("console[pc]: " + m.text) if m.type == "error" else None)
            await p4.goto(BASE, wait_until="networkidle")
            await p4.wait_for_timeout(400)
            s7 = await wait_popup(p4)
            ovf_pc = await p4.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check("PC 1440 — 1/2 팝업 · 가로 넘침 없음", s7["open"] and ovf_pc <= 1, [s7["title"], ovf_pc])
            await p4.screenshot(path=str(OUT / "_v3260-local-pc-popup.png"))
            await p4.click("#supPopDone")
            await wait_popup(p4)
            await p4.screenshot(path=str(OUT / "_v3260-local-pc-smash-popup.png"))
            await p4.click("#supPopDone")
            await p4.wait_for_timeout(500)
            await close_vote(p4)
            await p4.evaluate("() => { const c = document.querySelector('#homeSched .hm-ev.is-support'); c && c.scrollIntoView({ block: 'center' }); }")
            await p4.wait_for_timeout(400)
            await p4.screenshot(path=str(OUT / "_v3260-local-pc-home.png"))
            # 소프트(mint) 테마 팝업
            await p4.evaluate("() => { document.documentElement.setAttribute('data-theme', 'mint'); }")
            await p4.click('#homeSched .sup-row[data-sup-open="smash-2nd"]')
            s8 = await wait_popup(p4)
            check("소프트(mint) 테마 — 스매쉬 팝업 열림", s8["open"] and s8["title"] == "스매쉬 2주년 서포트", s8["title"])
            await p4.screenshot(path=str(OUT / "_v3260-local-mint-popup.png"))
            await c4.close()

            check("콘솔·페이지 에러 0", len(errors) == 0, errors[:5])
            await browser.close()
    finally:
        server.terminate()

    print("\n=== 결과:", sum(1 for _, ok in results if ok), "/", len(results), "통과")
    fails = [n for n, ok in results if not ok]
    if fails:
        print("실패:", fails)
    return 0 if not fails else 1


raise SystemExit(asyncio.run(main()))
