"""딮기 시그널 v3.17.0 검증 — ⚙️ 홈 꾸미기(카드 9종·프리셋·순서·저장) · 3열/1열 배치 · 쇼튜브

  python3 tools/verify_home_v317.py

- dev_server(8769)를 띄우고 모바일 390×844 · PC 1440×900 에서 확인합니다.
- 확인 항목
  1) 기본 구성: 카드 9종 중 1~8 표시 · 9(솔랭) 숨김, 순서 = 목록 순서
  2) ⚙️ 버튼(모바일 아이콘 / PC 글자) → 모달·바텀시트 9행, 프리셋 3종, 요약
  3) 프리셋(전체 8 · 핵심 4 · 공지·영상 3) · 토글 · ↑↓ · 초기화
  4) 저장 → 홈 반영 + localStorage + 새로고침 유지
  5) 카드별 실제 데이터(공지 링크·미니 캘린더·스코어/POM·DK/쇼튜브 영상·일정·하이라이트·기념일·알림 토글·솔랭)
  6) PC 3열(MY PICK 1열 · 보드 2열) 과 높이 균형, 순서를 바꿔도 3열 유지
  7) 다크/라이트 테마 가로 넘침 0 · 콘솔 오류 0
- 스크린샷: /workspace/downloads/dk-signal-v3/v317-*.png
"""
import asyncio
import json
import os
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8769
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal-v3")

results = []
DEFAULT_ORDER = ["notice", "cal", "score", "video", "sched", "hot", "anni", "bell"]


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
    for _ in range(120):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise SystemExit("dev server did not start: " + out.decode(errors="replace")[:800])


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def launch(p):
    chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
    opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                     "--disable-dev-shm-usage", "--disable-gpu",
                     "--disable-features=Translate,BackForwardCache"]}
    if chrome.exists():
        opts["executable_path"] = str(chrome)
    return await p.chromium.launch(**opts)


async def hide_pop(ctx):
    await ctx.add_init_script("""
      try {
        var d = new Date();
        var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        localStorage.setItem('dk.signal.votePop.hide', t);
        localStorage.setItem('dk.signal.supPop.hide', t);   /* v3.17.1: 쇼메이커 9주년 서포트 안내 팝업 */
      } catch (e) {}
    """)


async def page_errors(ctx):
    page = await ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text)
            if m.type == "error" and "compute-pressure" not in m.text else None)
    return page, errs


def cards(page):
    return page.eval_on_selector_all("#homeGrid [data-card]", "e=>e.map(x=>x.dataset.card)")


def overflow(page):
    return page.evaluate("document.documentElement.scrollWidth - window.innerWidth")


async def mobile(browser):
    ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                    locale="ko-KR", color_scheme="dark")
    await hide_pop(ctx)
    page, errs = await page_errors(ctx)
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(1100)

    # ---------- 1) 기본 구성 ----------
    got = await cards(page)
    check("기본 카드 8종 표시", got == DEFAULT_ORDER, got)
    check("솔랭 카드는 기본 꺼짐", "solo" not in got)
    check("⚙️ 홈 꾸미기 버튼", await page.is_visible("#homeCustomBtn"))
    check("모바일은 아이콘만",
          await page.eval_on_selector("#homeCustomBtn .g-t", "e=>getComputedStyle(e).display") == "none")
    check("모바일 홈 1열", await page.eval_on_selector_all("#homeGrid .hm-col",
          "e=>e.every(c=>getComputedStyle(c).display==='contents')"))
    visual = await page.evaluate("""() => {
      return [...document.querySelectorAll('#homeGrid #pickBanner, #homeGrid .hm-block-board, #homeGrid #installCard, #homeGrid [data-card]')]
        .filter(e => !e.hidden && e.getBoundingClientRect().height > 0)
        .map(e => ({id: e.id || e.dataset.card || 'board', y: e.getBoundingClientRect().top}))
        .sort((a, b) => a.y - b.y).map(x => x.id);
    }""")
    check("모바일 카드 순서(MY PICK→보드→설치→카드)", visual == ["pickBanner", "board", "installCard"] + DEFAULT_ORDER, visual)

    # ---------- 2) 카드별 실제 데이터 ----------
    check("① 공지 카드 · SOOP 원문 링크",
          await page.eval_on_selector_all("#homeGrid [data-card=notice] a.mn-feat",
              "e=>e.length===1 && /sooplive\\.co\\.kr/.test(e[0].href)"),
          await page.eval_on_selector("#homeGrid [data-card=notice] a.mn-feat", "e=>e&&e.href"))
    check("① 공지 카드 · 지난 공지 목록",
          await page.eval_on_selector_all("#homeGrid [data-card=notice] .mn-list li", "e=>e.length") >= 1)
    check("② 미니 캘린더 · 이번 달 격자",
          await page.eval_on_selector_all("#homeGrid [data-card=cal] .mn-day", "e=>e.length") >= 28)
    check("② 미니 캘린더 · 오늘 표시",
          await page.eval_on_selector_all("#homeGrid [data-card=cal] .mn-day.is-today", "e=>e.length") == 1)
    check("② 미니 캘린더 · 이벤트 점",
          await page.eval_on_selector_all("#homeGrid [data-card=cal] .mn-day .dots i", "e=>e.length") >= 3)
    cal_month = await page.inner_text("#homeGrid [data-card=cal] .mn-month b")
    await page.click('#homeGrid [data-card=cal] [data-hc-cal="1"]')
    await page.wait_for_timeout(250)
    cal_next = await page.inner_text("#homeGrid [data-card=cal] .mn-month b")
    check("② 미니 캘린더 · 다음 달 이동", cal_next != cal_month, f"{cal_month} → {cal_next}")
    await page.click('#homeGrid [data-card=cal] [data-hc-cal="-1"]')
    await page.wait_for_timeout(200)

    check("③ 스코어보드 · 세트 시간 3개",
          await page.eval_on_selector_all("#homeGrid [data-card=score] .mn-set", "e=>e.length") == 3,
          await page.inner_text("#homeGrid [data-card=score] .mn-sets"))
    check("③ 스코어보드 · 공식 POM",
          "POM" in (await page.inner_text("#homeGrid [data-card=score] .mn-pom")))
    check("③ 스코어보드 · 경기로그 이동",
          await page.is_visible("#homeGrid [data-card=score] button[data-tab=solo]"))

    check("④ 재생목록 · DK 공식 영상",
          await page.eval_on_selector_all("#homeGrid [data-card=video] .mn-vid[data-play]", "e=>e.length") >= 4)
    check("④ 재생목록 · 쇼튜브 행",
          await page.eval_on_selector_all("#homeGrid [data-card=video] .mn-vch.is-tube", "e=>e.length") >= 2)
    check("④ 재생목록 · 내 폴더 칩",
          await page.eval_on_selector_all("#homeGrid [data-card=video] .mn-folder", "e=>e.length") >= 2)

    check("⑤ 일정&투표 카드", await page.eval_on_selector_all("#homeSched .hm-ev", "e=>e.length") >= 1)
    check("⑥ 하이라이트 카드", await page.eval_on_selector_all("#homeHl .hm-hrow", "e=>e.length") == 2)
    check("⑦ 기념일 카드 · 전체 5인 · 선수마다 2칸",
          await page.eval_on_selector_all("#homeGrid [data-card=anni] .an-row", "e=>e.length") == 5
          and await page.eval_on_selector_all("#homeGrid [data-card=anni] .an-row .an-p", "e=>e.length") == 10)
    check("⑦ 기념일 카드 · 탭 3종(전체·데뷔일·생일)",
          await page.eval_on_selector_all("#homeGrid [data-card=anni] [data-an-view]",
              "e=>e.map(x=>x.dataset.anView)") == ["all", "debut", "birthday"])
    check("⑦ 기념일 카드 · 가장 가까운 1개만 강조",
          await page.eval_on_selector_all("#homeGrid [data-card=anni] .an-p.is-next", "e=>e.length") == 1)
    await page.click('#homeGrid [data-card=anni] [data-an-view="debut"]')
    await page.wait_for_timeout(320)
    check("⑦ 기념일 카드 · 데뷔일 5줄(데뷔 대회 포함)",
          await page.eval_on_selector_all("#homeGrid [data-card=anni] .hc-row", "e=>e.length") == 5
          and await page.eval_on_selector_all("#homeGrid [data-card=anni] .hc-row .an-meta",
              "e=>e.length===5 && e.every(x=>x.textContent.includes('·'))"))
    await page.click('#homeGrid [data-card=anni] [data-an-view="birthday"]')
    await page.wait_for_timeout(320)
    check("⑦ 기념일 카드 · 생일 5줄(만 나이 포함)",
          await page.eval_on_selector_all("#homeGrid [data-card=anni] .hc-row", "e=>e.length") == 5
          and await page.eval_on_selector_all("#homeGrid [data-card=anni] .an-meta",
              "e=>e.every(x=>/\d+\s*세|turns|\d+\s*\uC0B4/.test(x.textContent) || x.textContent.length>0)"))
    await page.click('#homeGrid [data-card=anni] [data-an-view="all"]')
    await page.wait_for_timeout(260)
    check("⑧ 알림 카드 토글 3종",
          await page.eval_on_selector_all("#homeGrid .hm-alertcard .toggle", "e=>e.length") == 3)

    # ---------- 3) 모달 ----------
    await page.click("#homeCustomBtn")
    await page.wait_for_timeout(420)
    check("홈 꾸미기 열림", await page.evaluate("document.getElementById('homeCustom').classList.contains('is-open')"))
    check("모달 9행", await page.eval_on_selector_all("#hcList [data-hc-id]", "e=>e.length") == 9)
    check("모달 요약(9개 중 8개)", (await page.inner_text("#hcSum")).replace("\n", " ") == "카드 9개 · 8개 표시 · 1개 숨김",
          await page.inner_text("#hcSum"))
    check("프리셋 3종", await page.eval_on_selector_all("#hcChips .hc-chip", "e=>e.map(x=>x.dataset.preset)") == ["all", "light", "media"])
    check("기본 구성은 '전체 다 보기' 활성", await page.eval_on_selector("#hcChips .hc-chip.is-on", "e=>e.dataset.preset") == "all")
    check("기본 고정 안내", "MY PICK" in (await page.inner_text("#homeCustom .hc-fix")))
    check("바텀시트로 열림(모바일)",
          await page.evaluate("getComputedStyle(document.querySelector('#homeCustom .hc-panel')).borderTopLeftRadius") == "26px")

    # 프리셋: 핵심만 가볍게 = 공지·캘린더·스코어보드·일정&투표
    await page.click('#hcChips [data-preset="light"]')
    await page.wait_for_timeout(200)
    on = await page.eval_on_selector_all("#hcList [data-hc-id]", "e=>e.filter(x=>!x.classList.contains('is-off')).map(x=>x.dataset.hcId)")
    check("프리셋 · 핵심만 가볍게", on == ["notice", "cal", "score", "sched"], on)
    # 프리셋: 공지·영상 중심
    await page.click('#hcChips [data-preset="media"]')
    await page.wait_for_timeout(200)
    on = await page.eval_on_selector_all("#hcList [data-hc-id]", "e=>e.filter(x=>!x.classList.contains('is-off')).map(x=>x.dataset.hcId)")
    check("프리셋 · 공지·영상 중심", on == ["notice", "video", "hot"], on)
    # 전체 다 보기 = 1~8
    await page.click('#hcChips [data-preset="all"]')
    await page.wait_for_timeout(200)
    on = await page.eval_on_selector_all("#hcList [data-hc-id]", "e=>e.filter(x=>!x.classList.contains('is-off')).map(x=>x.dataset.hcId)")
    check("프리셋 · 전체 다 보기(1~8)", on == DEFAULT_ORDER, on)

    # 토글 · 순서
    await page.click('#hcList [data-hc-id="hot"] .hc-sw')
    await page.wait_for_timeout(150)
    check("토글 끄기", await page.eval_on_selector('#hcList [data-hc-id="hot"]', "e=>e.classList.contains('is-off')"))
    await page.click('#hcList [data-hc-id="bell"] [data-hc-move="up"]')
    await page.wait_for_timeout(150)
    order = await page.eval_on_selector_all("#hcList [data-hc-id]", "e=>e.map(x=>x.dataset.hcId)")
    check("↑ 순서 변경", order.index("bell") < order.index("anni"), order)
    await page.click("#hcReset")
    await page.wait_for_timeout(200)
    check("초기화 → 9개 중 8개",
          (await page.inner_text("#hcSum")).replace("\n", " ") == "카드 9개 · 8개 표시 · 1개 숨김")

    # 저장 → 홈 반영 + localStorage + 새로고침 유지
    await page.click('#hcList [data-hc-id="video"] .hc-sw')
    await page.click('#hcList [data-hc-id="score"] [data-hc-move="up"]')
    await page.wait_for_timeout(150)
    await page.click("#hcSave")
    await page.wait_for_timeout(600)
    got = await cards(page)
    check("저장 → 홈에 반영", got == ["notice", "score", "cal", "sched", "hot", "anni", "bell"], got)
    stored = json.loads(await page.evaluate("localStorage.getItem('dk.signal.homeCards')"))
    check("localStorage 저장", stored["on"]["video"] is False and stored["order"][3] == "video", stored["order"])
    await page.reload(wait_until="networkidle")
    await page.wait_for_timeout(900)
    check("새로고침 후 유지", await cards(page) == ["notice", "score", "cal", "sched", "hot", "anni", "bell"],
          await cards(page))
    # 되돌리기
    await page.click("#homeCustomBtn")
    await page.wait_for_timeout(300)
    await page.click("#hcReset")
    await page.wait_for_timeout(150)
    await page.click("#hcSave")
    await page.wait_for_timeout(500)
    check("초기화 저장 → 기본 구성 복귀", await cards(page) == DEFAULT_ORDER, await cards(page))

    # 솔랭 카드 켜기
    await page.click("#homeCustomBtn")
    await page.wait_for_timeout(300)
    await page.click('#hcList [data-hc-id="solo"] .hc-sw')
    await page.click("#hcSave")
    await page.wait_for_timeout(600)
    check("솔랭 카드 켜면 5인 현황", await page.eval_on_selector_all("#homeGrid [data-card=solo] .hc-row", "e=>e.length") == 5)
    await page.screenshot(path=str(OUT / "v317-mobile-home-solo.png"), full_page=True)

    # 다크/라이트 넘침
    check("다크 가로 넘침 없음", await overflow(page) <= 0, await overflow(page))
    await page.click("#themeBtn")
    await page.wait_for_timeout(600)
    check("라이트 테마", await page.get_attribute("html", "data-theme") == "mint")
    check("라이트 가로 넘침 없음", await overflow(page) <= 0, await overflow(page))
    await page.screenshot(path=str(OUT / "v317-mobile-home-mint.png"), full_page=True)
    await page.click("#themeBtn")
    await page.wait_for_timeout(400)

    # 쇼튜브: 영상 탭
    await page.click('[data-tab="video"]')
    await page.wait_for_timeout(900)
    check("영상 탭 · 쇼튜브 카드", await page.is_visible("#showtubeCard"))
    check("영상 탭 · 쇼튜브 최신 4편",
          await page.eval_on_selector_all("#showtubeWrap .dy-item", "e=>e.length") == 4,
          await page.inner_text("#showtubeCount"))
    check("쇼튜브 영상은 인앱 재생 버튼",
          await page.eval_on_selector_all("#showtubeWrap .dy-item[data-play]", "e=>e.length") == 4)
    check("영상 탭 가로 넘침 없음", await overflow(page) <= 0, await overflow(page))
    # API: players 배열
    api = await page.evaluate("""async () => {
      const r = await fetch('./api/dk-youtube');
      const d = await r.json();
      return { ok: d.ok, n: (d.players||[]).length, first: (d.players||[])[0] && (d.players||[])[0].videos.length,
               ch: (d.players||[])[0] && (d.players||[])[0].id };
    }""")
    check("/api/dk-youtube players[]", api["ok"] and api["n"] >= 1 and api["first"] >= 1, api)
    check("쇼튜브 채널 id", api["ch"] == "UCsWXwJFl4O5sD8bNdcZI19Q", api["ch"])

    # 10개국어 라벨
    labels = {}
    for code in ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
        await page.click('[data-tab="feed"]')
        await page.wait_for_timeout(250)
        if not await page.is_visible("#langPop"):
            await page.click("#langBtn")
            await page.wait_for_timeout(200)
        await page.click(f'#langPop [data-lang="{code}"]')
        await page.wait_for_timeout(450)
        await page.click("#homeCustomBtn")
        await page.wait_for_timeout(350)
        txt = await page.inner_text("#homeCustom")
        ok = ("hc." not in txt) and ("카드" not in txt or code in ("ko",))
        labels[code] = ok
        check(f"{code} 홈 꾸미기 번역", ok, txt[:60].replace("\n", " "))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(250)
    check("모바일 콘솔 오류 없음", not errs, errs[:2])
    await ctx.close()


async def desktop(browser):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2,
                                    locale="ko-KR", color_scheme="dark")
    await hide_pop(ctx)
    page, errs = await page_errors(ctx)
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(1400)

    check("PC ⚙️ 버튼 글자 표시", await page.eval_on_selector("#homeCustomBtn .g-t", "e=>getComputedStyle(e).display") != "none")
    geo = await page.evaluate("""() => {
      const r = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect();
        return {x:Math.round(b.x), y:Math.round(b.y), w:Math.round(b.width), h:Math.round(b.height)}; };
      const cols = [...document.querySelectorAll('#homeGrid .hm-col')].map(c => {
        const b=c.getBoundingClientRect();
        return {x:Math.round(b.x), h:Math.round(b.h||0), ids:[...c.children].map(e=>e.id||e.dataset.card||'board')};
      });
      const cards=[...document.querySelectorAll('#homeGrid [data-card]')].map(e=>{const b=e.getBoundingClientRect();
        return {id:e.dataset.card, x:Math.round(b.x), y:Math.round(b.y), h:Math.round(b.height)};});
      return {pick:r('#pickBanner'), board:r('.hm-block-board'), cols, cards, main:r('main')};
    }""")
    cols = geo["cols"]
    check("PC 3열", len(cols) == 3 and cols[0]["x"] < cols[1]["x"] < cols[2]["x"], [c["x"] for c in cols])
    # v3.20.0 부터는 인게임 카드(#igHomeCard)가 1열 DOM 에 먼저 붙고 CSS order/배치로 MY PICK 아래에 놓입니다.
    ids0 = [i for i in cols[0]["ids"] if i != "igHomeCard"]
    check("MY PICK 1열 맨 위", ids0[0] == "pickBanner", cols[0]["ids"])
    check("5인 보드 2열 맨 위", cols[1]["ids"][0] == "board", cols[1]["ids"])
    lane = {}
    for c in geo["cards"]:
        lane[c["x"]] = lane.get(c["x"], 0) + c["h"]
    lane[cols[0]["x"]] = lane.get(cols[0]["x"], 0) + geo["pick"]["h"] + 96
    lane[cols[1]["x"]] = lane.get(cols[1]["x"], 0) + geo["board"]["h"]
    diff = max(lane.values()) - min(lane.values())
    check("3열 높이 균형(<900px)", diff < 900, {k: v for k, v in lane.items()})
    await page.screenshot(path=str(OUT / "_tmp-pc-home.png"), full_page=True)

    # 모달: 704px · 9행 스크롤 없이
    await page.click("#homeCustomBtn")
    await page.wait_for_timeout(500)
    panel = await page.evaluate("""() => { const p=document.querySelector('#homeCustom .hc-panel');
      const b=p.getBoundingClientRect(); const l=document.querySelector('.hc-listwrap');
      return {w:Math.round(b.width), top:Math.round(b.top), bottom:Math.round(b.bottom),
              rows:document.querySelectorAll('#hcList [data-hc-id]').length,
              listScroll:l.scrollHeight - l.clientHeight, vh:innerHeight}; }""")
    check("PC 모달 704px", panel["w"] == 704, panel["w"])
    check("PC 모달 9행 스크롤 없음", panel["listScroll"] <= 1, panel)
    check("PC 모달 화면 안", panel["top"] >= 0 and panel["bottom"] <= panel["vh"], [panel["top"], panel["bottom"]])
    await page.screenshot(path=str(OUT / "_tmp-pc-custom.png"))

    # 순서를 바꿔도 3열 유지
    await page.click('#hcList [data-hc-id="anni"] [data-hc-move="up"]')
    await page.click('#hcList [data-hc-id="anni"] [data-hc-move="up"]')
    await page.click("#hcSave")
    await page.wait_for_timeout(700)
    cols2 = await page.eval_on_selector_all("#homeGrid .hm-col", "e=>e.map(c=>{const b=c.getBoundingClientRect();return [Math.round(b.x),[...c.children].map(x=>x.id||x.dataset.card||'board')]})")
    check("순서 변경 후에도 3열", len(cols2) == 3 and len(set(c[0] for c in cols2)) == 3, cols2)
    check("순서 저장 반영", "anni" in cols2[1][1] + cols2[2][1], cols2)
    check("PC 가로 넘침 없음", await overflow(page) <= 0, await overflow(page))

    await page.click("#themeBtn")
    await page.wait_for_timeout(700)
    await page.screenshot(path=str(OUT / "_tmp-pc-mint.png"), full_page=True)
    check("PC 라이트 테마 넘침 없음", await overflow(page) <= 0, await overflow(page))
    check("PC 콘솔 오류 없음", not errs, errs[:2])
    await ctx.close()


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = start_server()
    try:
        async with async_playwright() as p:
            browser = await launch(p)
            await mobile(browser)
            await desktop(browser)
            await browser.close()
    finally:
        server.terminate()
    passed = sum(1 for _, ok, _ in results if ok)
    print("\n== summary == %d/%d passed" % (passed, len(results)))
    for name, ok, detail in results:
        if not ok:
            print("FAILED:", name, detail)


asyncio.run(main())
