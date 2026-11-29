"""딮기 시그널 v3.15 검증 — 경기로그 솔로랭크 인라인 상세(최근 1판 기본 펼침 · 10명 · 더 보기).

  python3 tools/verify_solo_inline.py

- dev_server 를 DK_SOLO_FIXTURE=1 로 띄워 /api/solo(목록) · ?detail=(10명 상세) ·
  ?player=&start=(더 보기) 를 고정 응답으로 돌려주게 합니다.
- 확인하는 것
  1) 경기로그 → 솔로랭크 진입 시 가장 최근 1판이 기본으로 펼쳐지고 10명(블루5·레드5) 상세가 보임
  2) 머리를 누르면 접기/펼치기(aria-expanded) · 다른 판을 누르면 그 판이 펼쳐짐
  3) DK 배지(★ MY PICK · DK / ★ DK · 이름) · 같은 판 타 팀 프로 배지(vs …) · 밴 5:5 · 딜량 막대 · 아이템
  4) 더 보기(+5판) → 목록이 이어지고, 끝나면 버튼이 사라지고 안내 문구가 남음
  5) 홈 '최근 솔로랭크 전적' 행 → 경기로그 그 판 상세로 이동
  6) 데스크톱(1440×900) 2단: 왼쪽 목록 + 오른쪽 고정 상세
  7) 10개국어 × 360·390·430 + 데스크톱: 번역 키 노출 0 · 가로 넘침 0 · 글자 잘림/겹침 점검
  8) 글자 크기 감사: 읽기 어려운 아주 작은 글자(7px 미만) 0건, 8px 미만 목록 보고
- 스크린샷: /workspace/downloads/dk-signal-v3/solo-inline-*.png
"""
import asyncio
import json
import os
import pathlib
import re
import shutil
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8771
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal-v3")

CODES = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
WIDTHS = [360, 390, 430]
TABS = ["feed", "official", "video", "solo", "records"]
RAW_KEY = re.compile(r"\b(?:tab|install|notify|video|solo|records|official|cal|mine|summary|pick|vote|mt|"
                     r"lang|brand|theme|board|cheer|live|link|links|foot|ingame|mu|hl|event|result|time|"
                     r"roster|banner|day|tier|pos|app|nav)\.[a-zA-Z][a-zA-Z0-9]\b")

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f" :: {detail}" if detail else ""))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node", shutil.which("node")]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env.setdefault("DK_FIXTURE", "none")
    env["DK_SOLO_FIXTURE"] = "1"
    env.setdefault("DK_ALLOW_MEMORY_STORE", "1")
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(160):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            print(f"dev server up on :{PORT} (DK_SOLO_FIXTURE=1)")
            return proc
        except Exception:
            time.sleep(0.2)
    raise RuntimeError("dev server did not start")


async def launch(p):
    chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
    args = ["--force-color-profile=srgb", "--font-render-hinting=none",
                       "--disable-dev-shm-usage", "--disable-gpu",
                       "--renderer-process-limit=1", "--disable-features=Translate,BackForwardCache"]
    kwargs = {"args": args}
    if chrome.exists():
        kwargs["executable_path"] = str(chrome)
    return await p.chromium.launch(**kwargs)


async def hide_vote_pop(ctx):
    await ctx.add_init_script("""
      try {
        var d = new Date();
        var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        localStorage.setItem('dk.signal.votePop.hide', t);
        localStorage.setItem('dk.signal.supPop.hide', t);   /* v3.17.1: 쇼메이커 9주년 서포트 안내 팝업 */
      } catch (e) {}
    """)


async def pick_lang(page, code):
    await page.click("#langBtn")
    await page.wait_for_timeout(160)
    await page.click(f'#langPop [data-lang="{code}"]')
    await page.wait_for_timeout(320)


NOTICES = {"ok": True, "source": "redis", "notices": [
    {"player": "showmaker", "nameKo": "쇼메이커", "soop": "showmakerr", "titleNo": 213808933,
     "titleName": "11월 29일 19시 방송", "posted": "2026-11-29",
     "url": "https://ch.sooplive.co.kr/showmakerr/post/213808933"},
    {"player": "doran", "nameKo": "도란", "soop": "choi15778", "titleNo": 202801017,
     "titleName": "11월 29일 방송공지", "posted": "2026-11-29",
     "url": "https://ch.sooplive.co.kr/choi15778/post/202801017"}
]}


async def route_notices(ctx):
    payload = json.dumps(NOTICES, ensure_ascii=False)
    await ctx.route("**/api/notices*", lambda route: route.fulfill(
        status=200, content_type="application/json; charset=utf-8", body=payload))


AUDIT_JS = r"""
() => {
  const vis = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    return true;
  };
  const label = (el) => (el.getAttribute('class') || el.tagName.toLowerCase()).slice(0, 60);

  /* 1) 아주 작은 글자 */
  const small = [];
  document.querySelectorAll('body *').forEach((el) => {
    if (['SCRIPT', 'STYLE', 'SVG', 'PATH', 'IMG', 'CANVAS', 'IFRAME'].indexOf(el.tagName) > -1) return;
    if (!vis(el)) return;
    let own = '';
    el.childNodes.forEach((n) => { if (n.nodeType === 3) own += n.nodeValue; });
    own = own.trim();
    if (!own) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 8) small.push({ cls: label(el), size: Math.round(size * 10) / 10, text: own.slice(0, 28) });
  });
  small.sort((a, b) => a.size - b.size);

  /* 2) 잘린 글자 (넘쳐서 숨은 글자)
   *    - 화면 낭독 전용(sr-only · clip)과 1px 장식 상자는 제외
   *    - 장식용 ::after 원이 scrollWidth 를 키우는 카드(.pick/.hl-card)는 그림자 영역이라 제외 */
  const clipped = [];
  const SR = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 2 && r.height <= 2) return true;
    if (el.classList && (el.classList.contains('sr-only') || el.classList.contains('is-compact'))) return true;
    const s = getComputedStyle(el);
    if (s.clip && /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(s.clip)) return true;
    return false;
  };
  document.querySelectorAll('body *').forEach((el) => {
    if (['SCRIPT', 'STYLE', 'SVG', 'IMG', 'CANVAS', 'IFRAME', 'INPUT'].indexOf(el.tagName) > -1) return;
    if (!vis(el) || SR(el)) return;
    if (el.classList && (el.classList.contains('pick') || el.classList.contains('hl-card'))) return;
    const s = getComputedStyle(el);
    if (s.overflowX !== 'hidden' && s.overflowX !== 'clip' && s.textOverflow !== 'ellipsis') return;
    if (!(el.innerText || '').trim()) return;
    if (el.scrollWidth > el.clientWidth + 2) {
      clipped.push({ cls: label(el), sw: el.scrollWidth, cw: el.clientWidth,
                     text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30) });
    }
  });

  /* 3) 솔로랭크 상세 안의 칸 겹침 */
  const overlap = [];
  const groups = ['.si-prow', '.si-thead', '.si-bans', '.si-head', '.si-top'];
  groups.forEach((sel) => {
    document.querySelectorAll(sel).forEach((row) => {
      const kids = Array.from(row.children).filter(vis);
      for (let i = 0; i < kids.length; i++) {
        for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 1.5 && oy > 1.5) {
            overlap.push({ row: sel, a: label(kids[i]), b: label(kids[j]), ox: Math.round(ox), oy: Math.round(oy) });
          }
        }
      }
    });
  });

  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    small: small,
    clipped: clipped,
    overlap: overlap,
    rawkey: (document.body.innerText || '').match(/\b(?:tab|install|notify|video|solo|records|official|cal|summary|pick|vote|mt|lang|brand|theme|board|cheer|live|link|foot|ingame|mu|hl|event|result|time|roster|banner|day|tier|pos|app|nav)\.[a-zA-Z][a-zA-Z0-9]\b/g) || []
  };
}
"""

# ellipsis 로 줄여도 되는 곳(이름·날짜 등 한 줄 표기)
# ellipsis 로 줄여도 되는 곳(이름·날짜·한 줄 표기·좁은 캘린더 칸)
CAL_JS = r"""
() => {
  const cells = Array.from(document.querySelectorAll('#calGrid .cal-cell')).map(c => c.getBoundingClientRect().height);
  const bars = Array.from(document.querySelectorAll('#calGrid .cal-bar')).map(b => ({
    t: (b.textContent || '').trim().slice(0, 18),
    v: b.scrollHeight > b.clientHeight + 2,
    h: b.scrollWidth > b.clientWidth + 2
  }));
  const grid = document.querySelector('#calGrid');
  return {
    minCell: cells.length ? Math.round(Math.min.apply(null, cells)) : 0,
    gridWidth: grid ? Math.round(grid.getBoundingClientRect().width) : 0,
    clipped: bars.filter(b => b.v || b.h).map(b => b.t),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    bars: bars.length
  };
}
"""

CLIP_OK = ("si-nm", "si-l2", "si-l1 b", "si-p2 b", "om-mc-op", "board-note", "meta", "vc-sub",
           "cal-bar", "cal-row-title", "gc", "lh-cap", "vc-title", "vc-who", "vc-list", "vc-card",
           "t-tier", "t-name", "t-head", "t-pos", "t-foot",
           # v3.17: 홈 카드의 한 줄 말줄임(공지 목록·영상 제목·폴더 칩)은 의도된 생략입니다
           "mn-t", "mn-vbody b", "mn-p", "fl-nt",
           # v3.17.1: 홈 날짜 줄의 5인 이름은 좁은 화면에서 한 줄 말줄임(의도)
           "roster-line")


async def audit(page):
    return await page.evaluate(AUDIT_JS)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = start_server()
    small_all = {}
    clip_bad = []
    try:
        async with async_playwright() as p:
            browser = await launch(p)

            # ================= 1. 모바일 기능 =================
            ctx = await browser.new_context(viewport={"width": 390, "height": 844},
                                            device_scale_factor=2, locale="ko-KR",
                                            permissions=["notifications"], color_scheme="dark")
            await hide_vote_pop(ctx)
            await route_notices(ctx)
            page = await ctx.new_page()
            logs = []
            page.on("console", lambda m: logs.append((m.type, m.text)))
            page.on("pageerror", lambda e: logs.append(("pageerror", str(e))))
            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(800)

            await page.click('[data-tab="solo"]')
            await page.wait_for_timeout(900)
            check("경기로그 진입 시 솔로랭크 패널", await page.is_visible("#soloPane"))
            items = await page.eval_on_selector_all("#soloList .si-item", "e=>e.length")
            check("최근 전적 카드 5개", items == 5, items)
            opened = await page.eval_on_selector_all("#soloList .si-item.is-open", "e=>e.length")
            check("가장 최근 1판이 기본으로 펼쳐짐", opened == 1, opened)
            check("1번 판 헤더 aria-expanded=true",
                  await page.eval_on_selector("#soloList .si-item.is-open .si-head", "e=>e.getAttribute('aria-expanded')") == "true")
            await page.wait_for_timeout(500)
            body = await page.inner_text("#soloList .si-item.is-open .si-body")
            check("10명 상세: 블루/레드 두 팀", ("블루" in body) and ("레드" in body), body[:60])
            rows = await page.eval_on_selector_all("#soloList .si-item.is-open .si-prow", "e=>e.length")
            check("선수 행 10개", rows == 10, rows)
            bans = await page.eval_on_selector_all("#soloList .si-item.is-open .si-ban", "e=>e.length")
            check("양 팀 밴 10개(5:5)", bans == 10, bans)
            check("밴 5:5 라벨", "BAN 5 : 5" in body, "BAN 5 : 5" in body)
            dmg = await page.eval_on_selector_all("#soloList .si-item.is-open .si-dmg .si-bar i", "e=>e.length")
            check("딜량 막대 10개", dmg == 10, dmg)
            dmgv = await page.eval_on_selector_all("#soloList .si-item.is-open .si-dmg b", "e=>e.map(x=>x.textContent).slice(0,3)")
            check("딜량 수치 표기(k)", all(str(x).endswith("k") or str(x).isdigit() for x in dmgv), dmgv)
            items_img = await page.eval_on_selector_all("#soloList .si-item.is-open .si-items img", "e=>e.length")
            check("아이템·장신구 아이콘(10명 × 최대 7칸)", items_img >= 40, items_img)
            await page.wait_for_timeout(700)
            runes = await page.eval_on_selector_all(
                "#soloList .si-item.is-open .si-rune",
                "e=>e.filter(x=>x.tagName==='IMG' && x.naturalWidth>0).length")
            check("핵심 룬 아이콘 10개 로드", runes == 10, runes)
            check("내 선수 행 하이라이트", await page.eval_on_selector_all("#soloList .si-item.is-open .si-prow.is-me", "e=>e.length") == 1)
            check("★ MY PICK · DK 배지", "MY PICK · DK" in body, "MY PICK · DK" in body)
            check("★ DK · 카나비(듀오) 배지", "DK · 카나비" in body, "DK · 카나비" in body)
            check("같은 판 타 팀 프로 배지", ("vs 제우스" in body) and ("vs 페이커" in body), "vs 제우스" in body)

            await page.screenshot(path=str(OUT / "solo-inline-mobile.png"), full_page=True)

            # 접기 / 펼치기
            first = "#soloList .si-item:nth-child(1) .si-head"
            await page.click(first)
            await page.wait_for_timeout(300)
            check("헤더를 누르면 접힘", await page.eval_on_selector_all("#soloList .si-item.is-open", "e=>e.length") == 0)
            check("접힌 판 aria-expanded=false",
                  await page.eval_on_selector(first, "e=>e.getAttribute('aria-expanded')") == "false")
            await page.click(first)
            await page.wait_for_timeout(300)
            check("다시 누르면 펼쳐짐", await page.eval_on_selector_all("#soloList .si-item.is-open", "e=>e.length") == 1)

            # 다른 판 펼치기
            await page.click("#soloList .si-item:nth-child(3) .si-head")
            await page.wait_for_timeout(500)
            check("다른 판을 누르면 그 판이 펼쳐짐",
                  await page.eval_on_selector("#soloList .si-item:nth-child(3)", "e=>e.classList.contains('is-open')"))
            check("아코디언: 펼친 판은 하나", await page.eval_on_selector_all("#soloList .si-item.is-open", "e=>e.length") == 1)

            # 더 보기
            before = await page.eval_on_selector_all("#soloList .si-item", "e=>e.length")
            await page.click("#soloMoreBtn")
            await page.wait_for_timeout(700)
            after = await page.eval_on_selector_all("#soloList .si-item", "e=>e.length")
            check("더 보기 → +5판 이어 붙임", after == before + 5, f"{before} → {after}")
            await page.click("#soloMoreBtn")
            await page.wait_for_timeout(700)
            check("더 보기 끝: 버튼 숨김", await page.is_hidden("#soloMoreBtn"))
            check("더 보기 끝: 안내 문구", await page.is_visible("#soloMoreEnd"),
                  await page.inner_text("#soloMoreEnd"))

            # 홈에서는 솔로랭크 전적 표를 뺐습니다 (v3.16) — MY PICK 의 D-DAY 한 줄이 캘린더로 이어집니다.
            await page.click('[data-tab="feed"]')
            await page.wait_for_timeout(400)
            check("홈에는 솔로랭크 전적 표가 없음",
                  await page.eval_on_selector_all("#soloTable, #panel-feed .solo-card", "e=>e.length") == 0)
            check("홈 MY PICK D-DAY 한 줄", await page.is_visible(".hm-dday"),
                  await page.inner_text(".hm-dday"))
            await page.click(".hm-dday")
            await page.wait_for_timeout(700)
            check("D-DAY 한 줄 → 캘린더 탭", await page.is_visible("#panel-official"))
            await page.click('[data-tab="solo"]')
            await page.wait_for_timeout(600)

            # ================= 2. 데스크톱 2단 =================
            desk = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR", color_scheme="dark")
            await hide_vote_pop(desk)
            await route_notices(desk)
            dpage = await desk.new_page()
            await dpage.goto(BASE, wait_until="networkidle")
            await dpage.wait_for_timeout(900)
            await dpage.click('[data-tab="solo"]')
            await dpage.wait_for_timeout(1000)
            check("데스크톱: 왼쪽 목록 보임", await dpage.is_visible("#soloList"))
            check("데스크톱: 오른쪽 상세 보임", await dpage.is_visible("#soloDetail"))
            check("데스크톱: 카드 안 상세는 숨김(중복 방지)",
                  await dpage.eval_on_selector_all("#soloList .si-item.is-open .si-body", "e=>e.filter(x=>x.offsetParent).length") == 0)
            dr = await dpage.eval_on_selector_all("#soloDetail .si-prow", "e=>e.length")
            check("데스크톱: 오른쪽에 10명 상세", dr == 10, dr)
            box_l = await dpage.eval_on_selector("#soloList", "e=>e.getBoundingClientRect().x")
            box_r = await dpage.eval_on_selector("#soloDetail", "e=>e.getBoundingClientRect().x")
            check("데스크톱: 2단 좌우 배치", box_r > box_l + 300, f"{box_l} / {box_r}")
            await dpage.screenshot(path=str(OUT / "solo-inline-desktop.png"), full_page=False)
            await desk.close()

            # ================= 3. 10개국어 · 크기별 감사 =================
            for code in CODES:
                for width in WIDTHS:
                    c2 = await browser.new_context(viewport={"width": width, "height": 900},
                                                   locale="ko-KR", color_scheme="dark", device_scale_factor=1)
                    await hide_vote_pop(c2)
                    await route_notices(c2)
                    pg = await c2.new_page()
                    await pg.goto(BASE, wait_until="networkidle")
                    await pg.wait_for_timeout(500)
                    if code != "ko":
                        await pick_lang(pg, code)
                    for tab in TABS:
                        await pg.click(f'[data-tab="{tab}"]')
                        await pg.wait_for_timeout(420 if tab != "solo" else 750)
                        a = await audit(pg)
                        tag = f"{code}/{width}/{tab}"
                        check(f"{tag} 가로 넘침 0", a["overflow"] <= 0, a["overflow"])
                        check(f"{tag} 번역 키 노출 0", len(a["rawkey"]) == 0, a["rawkey"][:4])
                        bad = [c for c in a["clipped"] if not any(k in c["cls"] for k in CLIP_OK)]
                        if bad:
                            clip_bad.append((tag, bad[:3]))
                        for s in a["small"]:
                            key = (s["cls"], s["size"])
                            small_all.setdefault(key, {"text": s["text"], "count": 0, "where": []})
                            small_all[key]["count"] += 1
                            if len(small_all[key]["where"]) < 3:
                                small_all[key]["where"].append(tag)
                        if tab == "solo" and a["overlap"]:
                            check(f"{tag} 솔로랭크 칸 겹침 0", False, a["overlap"][:2])
                    # ---------- 모바일 캘린더 확대·잘림 점검 ----------
                    await pg.click('[data-tab="official"]')
                    await pg.wait_for_timeout(200)
                    await pg.click('[data-official-view="calendar"]')
                    await pg.wait_for_timeout(600)
                    cal = await pg.evaluate(CAL_JS)
                    check(f"{code}/{width}/달력 셀 높이 ≥86px", cal["minCell"] >= 86, cal["minCell"])
                    check(f"{code}/{width}/달력 가로 풀폭", cal["gridWidth"] >= width - 24, cal["gridWidth"])
                    check(f"{code}/{width}/달력 배지 잘림 0", not cal["clipped"], cal["clipped"][:3])
                    check(f"{code}/{width}/달력 가로 넘침 0", cal["overflow"] <= 0, cal["overflow"])
                    if code == "ko" and width == 390:
                        bars_ko = await pg.eval_on_selector_all(
                            "#calGrid .cal-bar", "e=>e.map(x=>(x.innerText||'').replace(/\\s+/g,' ').trim())")
                        check("ko 달력 배지: 시간 있는 공지 → '쇼메이커 19시 방송'", any("쇼메이커 19시 방송" in b for b in bars_ko), bars_ko)
                        # v3.16: 시간 없는 공지는 '도란 방송' (예전 '방송 공지' 표기는 없음)
                        check("ko 달력 배지: 시간 없는 공지 → '도란 방송'", any("도란 방송" in b for b in bars_ko), bars_ko)
                        check("ko 달력 배지에 '방송 공지' 없음", not any("방송 공지" in b for b in bars_ko), bars_ko)
                    if width == 390:
                        withbar = await pg.evaluate("""() => {
                          const b = document.querySelector('#calGrid .cal-bar');
                          if (!b) return '';
                          const cell = b.closest('.cal-cell');
                          return cell ? cell.getAttribute('data-cal-day') : '';
                        }""")
                        if withbar:
                            await pg.click(f'#calGrid .cal-cell[data-cal-day="{withbar}"]')
                            await pg.wait_for_timeout(450)
                            check(f"{code}/{width}/달력 날짜 탭 → 상세 팝업", await pg.is_visible("#calSheet"))
                            sheet = await pg.inner_text("#calSheet")
                            check(f"{code}/{width}/팝업에 일정 제목", len(sheet.strip()) > 6, sheet[:60].replace("\n", " "))
                            check(f"{code}/{width}/팝업 번역 키 0", not RAW_KEY.search(sheet), sheet[:60])
                            await pg.click("#calSheetClose")
                            await pg.wait_for_timeout(200)
                    if code in ("ko", "vi", "th", "es") and width == 390:
                        await pg.screenshot(path=str(OUT / f"solo-inline-{code}-{width}.png"), full_page=True)
                    await c2.close()

            # 데스크톱 × 10개국어
            for code in CODES:
                c3 = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR", color_scheme="dark")
                await hide_vote_pop(c3)
                await route_notices(c3)
                pg = await c3.new_page()
                await pg.goto(BASE, wait_until="networkidle")
                await pg.wait_for_timeout(500)
                if code != "ko":
                    await pick_lang(pg, code)
                for tab in TABS:
                    await pg.click(f'[data-tab="{tab}"]')
                    await pg.wait_for_timeout(600 if tab == "solo" else 400)
                    a = await audit(pg)
                    tag = f"{code}/1440/{tab}"
                    check(f"{tag} 가로 넘침 0", a["overflow"] <= 0, a["overflow"])
                    check(f"{tag} 번역 키 노출 0", len(a["rawkey"]) == 0, a["rawkey"][:4])
                    bad = [c for c in a["clipped"] if not any(k in c["cls"] for k in CLIP_OK)]
                    if bad:
                        clip_bad.append((tag, bad[:3]))
                    if tab == "solo" and a["overlap"]:
                        check(f"{tag} 솔로랭크 칸 겹침 0", False, a["overlap"][:2])
                await pg.click('[data-tab="official"]')
                await pg.wait_for_timeout(200)
                await pg.click('[data-official-view="calendar"]')
                await pg.wait_for_timeout(500)
                dcal = await pg.evaluate(CAL_JS)
                check(f"{code}/1440/달력 배지 잘림 0", not dcal["clipped"], dcal["clipped"][:3])
                check(f"{code}/1440/달력 가로 넘침 0", dcal["overflow"] <= 0, dcal["overflow"])
                if code in ("ko", "vi", "th"):
                    await pg.screenshot(path=str(OUT / f"solo-inline-desktop-{code}.png"), full_page=False)
                await c3.close()

            check("잘린 글자(넘침) 0건", not clip_bad, clip_bad[:3])

            # 글자 크기 요약
            too_small = {k: v for k, v in small_all.items() if k[1] < 7}
            eight = {k: v for k, v in small_all.items() if 7 <= k[1] < 8}
            check("7px 미만 글자 0건", not too_small, sorted(too_small.items())[:5])
            print(f"\n[글자 크기 감사] 8px 미만 {len(eight)}종 / 7px 미만 {len(too_small)}종")
            for (cls, size), v in sorted(eight.items(), key=lambda kv: kv[0][1])[:25]:
                print(f"  {size}px · {cls} · {v['text']!r} · {v['count']}회 · 예: {v['where'][:2]}")

            bad_logs = [l for l in logs if l[0] in ("error", "pageerror")]
            check("콘솔 오류 0", not bad_logs, bad_logs[:3])

            await browser.close()
    finally:
        server.terminate()

    print("\n== summary ==")
    failed = [n for n, ok in results if not ok]
    print(f"{len(results) - len(failed)}/{len(results)} passed")
    pathlib.Path("/workspace/tmp").mkdir(parents=True, exist_ok=True)
    json.dump([{"name": n, "ok": ok} for n, ok in results],
              open("/workspace/tmp/dk-solo-inline.json", "w"), ensure_ascii=False, indent=1)
    if failed:
        print("failed:", failed[:10])
        raise SystemExit(1)


asyncio.run(main())
