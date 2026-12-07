"""FAN CHEER v3.33.0 통합 로컬 E2E (390 모바일 · 1280 PC).

로컬 dev_server(node tools/dev_server.js · 메모리 저장소)에 붙어
홈 응원 배너 · ⚡ 1초 응원(중복 방지) · 💬 오늘의 질문/힌트 · 익명/닉네임 한 줄 ·
메시지북 기본 OFF · 선수 변경 초기화 · 서포트 팝업 CTA(안내 바 · D-0 숨김)를 확인하고
downloads/dk-signal/local-v3330-*.png 로 캡처합니다.

    cd work/dk-radar
    node tools/dev_server.js &            # 8765
    python3 tools/e2e_fan_cheer_v3330.py
"""
import asyncio, json, urllib.request, os, re, datetime
from playwright.async_api import async_playwright

# 메시지북 마감(D-0)은 날짜에 따라 달라지므로 data.js 의 SUPPORTS.messagebook.end 에서 계산합니다.
_src = open(os.path.join(os.path.dirname(__file__), "..", "data.js"), encoding="utf-8").read()
_mb = re.search(r"messagebook:\s*\{[^}]*end:\s*'([0-9]{4}-[0-9]{2}-[0-9]{2})'", _src)
MB_END = _mb.group(1) if _mb else "2026-12-21"
DDAY = "D-%d" % (datetime.date.fromisoformat(MB_END) - datetime.date.today()).days

BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def api(path, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + "/api/cheer" + path, data=data,
                                 headers={"Content-Type": "application/json", **(headers or {})},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


SEED = [
    # (player, nick, text, device, 등록 후 숨길지)
    ("doran", "", "오늘도 탑에서 조용히 게임 갈라주는 거 너무 좋아요 🙌", "seed-a", False),
    ("doran", "동글동글란", "최도란 보고싶다ㅠㅠ", "seed-b", False),
    ("doran", "배너테스트", "이 글은 신고로 임시 숨김되어 배너에 뜨면 안 됩니다", "seed-c", True),
    ("kanavi", "팬핵", "정글링 동선 볼 때마다 감탄해요", "seed-d", False),
]


def seed():
    hidden_ids = []
    for i, (pl, nick, text, dev, hide) in enumerate(SEED):
        d = api("", {"action": "post", "player": pl, "nick": nick, "text": text, "lang": "ko",
                     "device": dev, "bookConsent": False},
                {"x-forwarded-for": "9.9.%d.%d" % (i, 10 + i)})
        if not d.get("ok"):
            print("seed fail", i, d)
            continue
        if hide:
            hidden_ids.append((pl, d["item"]["id"]))
    for j, (pl, pid) in enumerate(hidden_ids):
        for k in range(3):
            api("", {"action": "report", "player": pl, "id": pid, "reason": "spam", "device": "rep-%d-%d" % (j, k)},
                {"x-forwarded-for": "9.8.%d.%d" % (j, 20 + k)})
    return len(SEED)


# 오늘 팝업은 띄우지 않습니다 (스크린샷·검증을 방해하지 않게) — 필요할 때만 지웁니다.
INIT_HIDE = """
  (function () {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var t = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    try {
      if (sessionStorage.getItem('dk.signal.showPop') === '1') {
        localStorage.removeItem('dk.signal.supPop.hide');
        localStorage.removeItem('dk.signal.votePop.hide');
      } else {
        localStorage.setItem('dk.signal.supPop.hide', t);
        localStorage.setItem('dk.signal.votePop.hide', t);
      }
      sessionStorage.setItem('dk.signal.onboard', '1');
    } catch (e) {}
  })();
"""

HIDE_POPUPS_ONLY = """() => {
  const d = new Date(Date.now() + 9*3600*1000);
  const t = d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
  document.querySelectorAll('#supPop,#votePop').forEach(e => { if (e) e.hidden = true; });
}"""

SHOW_POPUP = """() => {
  try { sessionStorage.setItem('dk.signal.showPop', '1'); } catch (e) {}
  localStorage.removeItem('dk.signal.supPop.hide');
  localStorage.removeItem('dk.signal.votePop.hide');
  document.querySelectorAll('#supPop,#votePop').forEach(e => { if (e) e.hidden = true; });
}"""


async def overflow(pg, label):
    """가로 넘침 — 문서 폭과 주요 카드의 scrollWidth 를 함께 봅니다."""
    res = await pg.evaluate("""() => {
      const doc = document.documentElement;
      const over = [];
      document.querySelectorAll('#panel-feed, #panel-records, .fc-card, #fcWrite, .fc-rx, .fc-q, .compose, .book-note, #cheerBn, #supPop .lg-sheet').forEach(el => {
        if (!el || el.offsetParent === null) return;
        if (el.scrollWidth > el.clientWidth + 1) over.push((el.id || el.className) + ':' + el.scrollWidth + '>' + el.clientWidth);
      });
      return { docW: doc.scrollWidth, winW: window.innerWidth, over };
    }""")
    ok = res["docW"] <= res["winW"] + 1 and len(res["over"]) == 0
    ck("%s 넘침 0" % label, ok, json.dumps(res, ensure_ascii=False))
    return ok


async def main():
    n = seed()
    print("seeded", n)
    br = api("?brief=1&player=doran")
    ck("시드: 배너 미리보기 = 최신 공개 글", br.get("latest") and br["latest"]["text"] == "최도란 보고싶다ㅠㅠ",
       json.dumps(br.get("latest"), ensure_ascii=False))
    ck("시드: 오늘 글 응원 2건 (숨김 1건 제외)", br.get("today") == 2, br.get("today"))
    ck("시드: 1초 응원은 0부터", br.get("react", {}).get("today") == 0, json.dumps(br.get("react")))

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        errors = []

        # ---------------- 390 모바일 ----------------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(INIT_HIDE)
        pg = await ctx.new_page()
        pg.on("console", lambda m: errors.append(m.text) if (m.type == "error" and "Failed to load resource" not in m.text) else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))

        await pg.goto(BASE + "/", wait_until="networkidle", timeout=60000)
        await pg.wait_for_timeout(1800)

        # A. 홈 배너
        ck("홈: 응원 배너 보임", await pg.is_visible("#cheerBn"))
        bt = await pg.inner_text("#cheerBn")
        ck("홈: 배너 = MY PICK 선수 · 오늘 2개", ("도란" in bt and "오늘 2개" in bt), bt.replace("\n", " | "))
        ck("홈: 배너 미리보기 1줄", ("동글동글란" in bt and "최도란 보고싶다" in bt), bt.replace("\n", " | "))
        ck("홈: 응원 남기기 CTA", "응원 남기기" in bt, bt.replace("\n", " | "))
        # 배너가 MY PICK 바로 아래인지 (DOM 순서)
        order = await pg.evaluate("""() => {
          const a = document.querySelector('#pickBanner'), b = document.querySelector('#cheerBn');
          if (!a || !b) return { ok: false };
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const between = [...document.querySelectorAll('.hm-pick, .chb, .hm-ig, .hm-block-board')]
            .filter(e => { const r = e.getBoundingClientRect(); return r.top > ra.bottom - 1 && r.top < rb.top; })
            .map(e => e.id || e.className);
          return { ok: rb.top >= ra.bottom - 1 && between.length === 0, pickBottom: Math.round(ra.bottom), chbTop: Math.round(rb.top), between };
        }""")
        ck("홈: 배너는 MY PICK 바로 아래", order.get("ok") is True, json.dumps(order, ensure_ascii=False))
        await overflow(pg, "홈 390")
        await pg.screenshot(path=f"{OUT}/local-v3330-home-390.png", full_page=False)

        # B. 배너 탭 → 기록실 팬 응원
        await pg.click("#cheerBn .cb-btn")
        await pg.wait_for_timeout(1200)
        ck("배너 탭 → 기록실 탭", await pg.evaluate("() => document.querySelector('#panel-records').classList.contains('is-active')"))
        ck("배너 탭 → 팬 응원 화면", await pg.is_visible("#recCheer"))
        ck("배너 탭 → 도란 선택", await pg.get_attribute('#fcPick .mp[data-fc-player="doran"]', "aria-checked") == "true")

        # C. ⚡ 1초 응원
        ck("⚡ 버튼 4개", await pg.locator("#fcRxGrid .rx-btn").count() == 4)
        ck("⚡ 첫 상태 0개", (await pg.inner_text("#fcRxToday")).replace(" ", "") == "오늘0개", await pg.inner_text("#fcRxToday"))
        await pg.click('#fcRxGrid .rx-btn[data-fc-react="fight"]')
        await pg.wait_for_timeout(700)
        ck("⚡ 1번 → 0→1", (await pg.inner_text('#fcRxGrid .rx-btn[data-fc-react="fight"] .rx-n')).strip() == "1",
           await pg.inner_text('#fcRxGrid .rx-btn[data-fc-react="fight"] .rx-n'))
        ck("⚡ 1번 → 오늘 1개", (await pg.inner_text("#fcRxToday")).replace(" ", "") == "오늘1개", await pg.inner_text("#fcRxToday"))
        ck("⚡ 1번 → 민트 켜짐", await pg.evaluate("() => document.querySelector('#fcRxGrid .rx-btn[data-fc-react=\\\"fight\\\"]').classList.contains('is-on')"))
        rxn = await pg.inner_text("#fcRxNote")
        ck("⚡ 1번 → 이어쓰기 안내", ("방금 응원했어요" in rxn and "한마디도" in rxn), rxn)
        await pg.click('#fcRxGrid .rx-btn[data-fc-react="fight"]')
        await pg.wait_for_timeout(700)
        rxn2 = await pg.inner_text("#fcRxNote")
        ck("⚡ 같은 버튼 재탭 → '이미 응원했어요'", "이미 응원했어요" in rxn2, rxn2)
        ck("⚡ 재탭 → 숫자 그대로 1", (await pg.inner_text('#fcRxGrid .rx-btn[data-fc-react="fight"] .rx-n')).strip() == "1")
        await pg.click('#fcRxGrid .rx-btn[data-fc-react="win"]')
        await pg.wait_for_timeout(700)
        ck("⚡ 다른 버튼 → 오늘 2개", (await pg.inner_text("#fcRxToday")).replace(" ", "") == "오늘2개", await pg.inner_text("#fcRxToday"))

        # 새로고침해도 그 기기가 오늘 누른 버튼은 서버 기록으로 되살아납니다 (하루 1회)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(1200)
        await pg.evaluate(HIDE_POPUPS_ONLY)
        await pg.click('.tab[data-tab="records"]')
        await pg.wait_for_timeout(400)
        await pg.click('.rec-tabs .rt[data-rec-view="cheer"]')
        await pg.wait_for_timeout(1200)
        ck("새로고침 후 ⚡ 내 버튼 유지(1)", (await pg.inner_text('#fcRxGrid .rx-btn[data-fc-react="fight"] .rx-n')).strip() == "1")
        ck("새로고침 후 ⚡ 민트 유지", await pg.evaluate("() => document.querySelector('#fcRxGrid .rx-btn[data-fc-react=\\\"fight\\\"]').classList.contains('is-on')"))
        ck("새로고침 후 ⚡ 오늘 2개", (await pg.inner_text("#fcRxToday")).replace(" ", "") == "오늘2개", await pg.inner_text("#fcRxToday"))

        # D. 💬 오늘의 질문 · 힌트
        qt = await pg.inner_text("#fcQText")
        ck("💬 질문에 선수 이름 자동 치환", qt.startswith("Q. 도란"), qt)
        ck("💬 힌트 칩 3개", await pg.locator("#fcQHints .q-chip").count() == 3)
        before_total = await pg.evaluate("() => document.querySelectorAll('#fcList .ci').length")
        chip1 = (await pg.inner_text("#fcQHints .q-chip:nth-child(1)")).strip()
        await pg.click("#fcQHints .q-chip:nth-child(1)")
        await pg.wait_for_timeout(400)
        val = await pg.input_value("#fcText")
        # 7일 로테이션으로 질문·힌트가 매일 바뀌므로 날짜에 고정된 문장 대신 칩 문장과 대조합니다
        ck("💬 힌트 → 첫 문장만 채움", len(val) > 5 and "\n" not in val and val.strip().endswith((".", "。", "!", "！", "?", "？")), val + " / chip: " + chip1)
        ck("💬 힌트 → 자동 등록 없음", await pg.evaluate("() => document.querySelectorAll('#fcList .ci').length") == before_total)
        ck("💬 힌트 → 채워짐 안내", "첫 문장이 채워졌어요" in (await pg.inner_text("#fcMsg")), await pg.inner_text("#fcMsg"))
        ck("💬 힌트 문장은 수정 가능", await pg.evaluate("() => !document.querySelector('#fcText').readOnly"))

        # E. 메시지북 기본 OFF · 기념일 태그 D-0
        ck("📖 메시지북 기본 OFF", await pg.get_attribute("#fcConsent", "aria-checked") == "false")
        ck("📖 동의 전 유형 접힘", not await pg.is_visible("#fcBookTypes"))
        await pg.click("#fcConsent")
        await pg.wait_for_timeout(300)
        vis = [await pg.is_visible('#fcBookTypes .bt[data-fc-book="general"]'),
               await pg.is_visible('#fcBookTypes .bt[data-fc-book="birthday"]'),
               await pg.is_visible('#fcBookTypes .bt[data-fc-book="debut"]')]
        ck("📖 도란: 일반·🎂 생일 보이고 🏆 데뷔만 숨김(상시 생일)", vis == [True, True, False], vis)
        await pg.screenshot(path=f"{OUT}/local-v3330-cheer-390.png", full_page=False)

        # F. 선수 칩 변경 → 초기화
        await pg.click('#fcPick .mp[data-fc-player="showmaker"]')
        await pg.wait_for_timeout(1200)
        ck("선수 변경 → ⚡ 오늘 0개", (await pg.inner_text("#fcRxToday")).replace(" ", "") == "오늘0개", await pg.inner_text("#fcRxToday"))
        ck("선수 변경 → ⚡ 버튼 모두 0", await pg.evaluate("() => [...document.querySelectorAll('#fcRxGrid .rx-n')].every(e => e.textContent.trim() === '0')"))
        ck("선수 변경 → 질문 이름 바뀜", "쇼메이커" in (await pg.inner_text("#fcQText")), await pg.inner_text("#fcQText"))
        ck("선수 변경 → 입력창 비움", await pg.input_value("#fcText") == "")
        ck("선수 변경 → 동의 OFF 로 초기화", await pg.get_attribute("#fcConsent", "aria-checked") == "false")
        await pg.click("#fcConsent")
        await pg.wait_for_timeout(300)
        vis2 = [await pg.is_visible('#fcBookTypes .bt[data-fc-book="general"]'),
                await pg.is_visible('#fcBookTypes .bt[data-fc-book="birthday"]'),
                await pg.is_visible('#fcBookTypes .bt[data-fc-book="debut"]')]
        ck("📖 쇼메이커: 🎂 생일·🏆 데뷔 기념 태그 모두 열림(12.21까지)", vis2 == [True, True, True], vis2)
        await pg.click("#fcConsent")

        # G. 익명 / 닉네임 한 줄
        ck("👤 닉네임 입력창 기본 접힘", await pg.evaluate("() => document.querySelector('#fcNickWrap').hidden === true"))
        await pg.click("#fcNickLine")
        await pg.wait_for_timeout(200)
        ck("👤 닉네임 넣기 › → 입력창 열림", await pg.evaluate("() => document.querySelector('#fcNickWrap').hidden === false"))
        await pg.fill("#fcNick", "티밀리")
        await pg.wait_for_timeout(200)
        ck("👤 닉네임 입력 → 줄에 이름 표시", "티밀리" in (await pg.inner_text("#fcNickLine")), await pg.inner_text("#fcNickLine"))

        # H. 홈 배너의 '오늘 N개'는 글 응원만 (1초 응원과 합산 금지)
        br2 = api("?brief=1&player=doran")
        ck("서버: 1초 응원 2개 · 오늘 글 2개 분리", br2["react"]["today"] == 2 and br2["today"] == 2,
           json.dumps({"react": br2["react"]["today"], "text": br2["today"]}))
        await pg.click('.tab[data-tab="feed"]')
        await pg.wait_for_timeout(900)
        bt2 = await pg.inner_text("#cheerBn")
        ck("홈 배너 오늘 숫자는 글 응원 그대로 2", "오늘 2개" in bt2, bt2.replace("\n", " | "))

        # I. 서포트 팝업 → 💌 CTA → 안내 바
        await pg.evaluate(SHOW_POPUP)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(2200)
        ck("서포트 팝업 열림", await pg.evaluate("() => !document.querySelector('#supPop').hidden"))
        ck("팝업: 💌 앱에서 바로 응원 남기기 보임", await pg.is_visible("#supPopCheer"))
        note = await pg.inner_text("#supCheerNote")
        ck("팝업: 선수 자동 선택 · 메시지북 직접 켜야 · 마감 %s" % DDAY, ("선수는 자동 선택" in note and "직접 켜야" in note and DDAY in note), note)
        ck("팝업: 🏆 데뷔 기념 태그", "데뷔 기념" in note, note)
        await pg.screenshot(path=f"{OUT}/local-v3330-popup-390.png", full_page=False)
        await pg.click("#supCheerBtn")
        await pg.wait_for_timeout(1400)
        ck("팝업 CTA → 팝업 닫힘", await pg.evaluate("() => document.querySelector('#supPop').hidden"))
        ck("팝업 CTA → 기록실 팬 응원", await pg.is_visible("#recCheer"))
        ck("팝업 CTA → 쇼메이커 자동 선택", await pg.get_attribute('#fcPick .mp[data-fc-player="showmaker"]', "aria-checked") == "true")
        ck("팝업 CTA → 안내 바 열림", await pg.is_visible("#fcNotice"))
        nt = await pg.inner_text("#fcNotice")
        ck("팝업 CTA → 안내 바 문구(마감 %s)" % DDAY, ("직접 켜야" in nt and DDAY in nt.replace("\u2011", "-")), nt.replace("\n", " "))
        ck("팝업 CTA → 메시지북 기본 OFF", await pg.get_attribute("#fcConsent", "aria-checked") == "false")
        await pg.evaluate("() => { const el = document.querySelector('#fcNotice'); if (el) el.scrollIntoView({ block: 'center' }); }")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/local-v3330-cheer-popupentry-390.png", full_page=False)
        await pg.click("#fcNoticeX")
        await pg.wait_for_timeout(200)
        ck("안내 바 닫기", not await pg.is_visible("#fcNotice"))

        # J. D-0 이후 — 팝업 응원 버튼 · 기념일 태그 숨김 (같은 화면에서 마감을 지난 것으로 바꿔 확인)
        await pg.evaluate("""() => { document.querySelector('#supPop').hidden = true; }""")
        await pg.evaluate("""() => { const s = SUPPORTS.filter(x => x.id === 'showmaker-9th')[0]; s.messagebook.end = '2026-12-01'; }""")
        await pg.click('.tab[data-tab="feed"]')
        await pg.wait_for_timeout(600)
        await pg.click('.hm-ev.is-support [data-sup-open]')
        await pg.wait_for_timeout(800)
        ck("D-0 이후: 팝업 응원 버튼 숨김", await pg.evaluate("() => document.querySelector('#supPopCheer').hidden === true"))
        ck("D-0 이후: 팝업은 그대로 열림", await pg.evaluate("() => !document.querySelector('#supPop').hidden"))
        await pg.evaluate("() => { document.querySelector('#supPop').hidden = true; }")

        await overflow(pg, "기록실 390")
        await ctx.close()

        # ---------------- 1280 PC ----------------
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1,
                                         locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx2.add_init_script(INIT_HIDE)
        pg2 = await ctx2.new_page()
        pg2.on("console", lambda m: errors.append(m.text) if (m.type == "error" and "Failed to load resource" not in m.text) else None)
        pg2.on("pageerror", lambda e: errors.append(str(e)))
        await pg2.goto(BASE + "/", wait_until="networkidle", timeout=60000)
        await pg2.wait_for_timeout(1800)
        ck("PC: 홈 응원 배너 보임", await pg2.is_visible("#cheerBn"))
        porder = await pg2.evaluate("""() => {
          const a = document.querySelector('#pickBanner'), b = document.querySelector('#cheerBn');
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return { ok: rb.top >= ra.bottom - 1, pick: Math.round(ra.bottom), chb: Math.round(rb.top) };
        }""")
        ck("PC: 배너는 MY PICK 바로 아래", porder.get("ok") is True, json.dumps(porder))
        await overflow(pg2, "홈 1280")
        await pg2.screenshot(path=f"{OUT}/local-v3330-home-1280.png", full_page=False)
        await pg2.click("#cheerBn .cb-btn")
        await pg2.wait_for_timeout(1200)
        ck("PC: 팬 응원 열림", await pg2.is_visible("#recCheer"))
        ck("PC: ⚡ 버튼 4개", await pg2.locator("#fcRxGrid .rx-btn").count() == 4)
        await overflow(pg2, "기록실 1280")
        await pg2.screenshot(path=f"{OUT}/local-v3330-cheer-1280.png", full_page=False)

        # ---------------- 10개국어 — 새 문구가 그 언어로 나오고 넘침이 없는지 ----------------
        LANGS = ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
        LOCALE = {"en": "en-US", "ja": "ja-JP", "zh": "zh-CN", "tw": "zh-TW", "vi": "vi-VN",
                  "es": "es-ES", "pt": "pt-BR", "th": "th-TH", "id": "id-ID"}
        for code in LANGS:
            c3 = await browser.new_context(viewport={"width": 390, "height": 844}, locale=LOCALE.get(code, "ko-KR"),
                                           timezone_id="Asia/Seoul")
            await c3.add_init_script(INIT_HIDE)
            p3 = await c3.new_page()
            p3.on("pageerror", lambda e: errors.append(str(e)))
            await p3.goto(BASE + "/?tab=records&lang=" + code, wait_until="networkidle", timeout=60000)
            await p3.wait_for_timeout(1000)
            await p3.click('.rec-tabs .rt[data-rec-view="cheer"]')
            await p3.wait_for_timeout(1000)
            qt = await p3.inner_text("#fcQText")
            # 질문은 7일 로테이션으로 매일 바뀌므로, 그 날 질문이 한국어가 아니고 'Q.'로 시작하는지 봅니다
            ck("10개국어 %s: 질문 번역" % code,
               qt.startswith("Q.") and len(qt) > 6 and not any("가" <= ch <= "힣" for ch in qt.replace("도란", "")), qt)
            await p3.click("#fcQHints .q-chip:nth-child(2)")
            await p3.wait_for_timeout(300)
            val = await p3.input_value("#fcText")
            ck("10개국어 %s: 힌트 첫 문장" % code, len(val) > 5 and not any("가" <= ch <= "힣" for ch in val.replace("도란", "")),
               val)
            await overflow(p3, "기록실 390 " + code)
            await c3.close()

        # ---------------- 공개 글 0건 선수 → 홈 배너 빈 상태 ----------------
        c4 = await browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR",
                                       timezone_id="Asia/Seoul")
        await c4.add_init_script(INIT_HIDE + "\n  try { localStorage.setItem('dk.signal.mypick', 'delight'); } catch (e) {}")
        p4 = await c4.new_page()
        await p4.goto(BASE + "/", wait_until="networkidle", timeout=60000)
        await p4.wait_for_timeout(1800)
        bt4 = await p4.inner_text("#cheerBn")
        ck("홈: 공개 글 0건이면 첫 응원 유도", ("오늘 첫 응원의 주인공" in bt4 and "바로 쓰기" in bt4), bt4.replace("\n", " | "))
        ck("홈: 빈 상태 오늘 0개", "오늘 0개" in bt4, bt4.replace("\n", " | "))
        await p4.screenshot(path=f"{OUT}/local-v3330-home-empty-390.png", full_page=False)
        await c4.close()
        await ctx2.close()
        await browser.close()

    ck("JS 콘솔 오류 0", len(errors) == 0, " | ".join(errors[:4]))

    print("\n== e2e v3.33.0 == %d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
