"""딮기 시그널 v3.35.0 로컬 E2E — 메시지북 안내 1상자 · 질문 칩 원탭 · 홈 바로쓰기 바텀시트 P0 · 내 글 사후 철회.

    cd work/dk-radar && DK_SEED=1 node tools/dev_server.js            # 8765 (메모리 저장소)
    python3 tools/e2e_v3350.py

검증: 홈 칩 원탭(탭 이동·키보드 없음) · 같은 칩 재탭 1회 유지 · 바로쓰기 시트(100dvh·16px·하단 고정) ·
      딤/X/뒤로가기 유실 방지 · 등록 중 비활성·멱등키 · 쿨다운 시 시트 유지·글 보존 · 성공 뒤에만 홈 배너 갱신 ·
      기록실 원탭·✏️ 기타 포커스 · 안내 1상자(체크박스 없음) · 내 글 제외/다시 포함/삭제 · 390 넘침 0 · 콘솔 오류 0
"""
import asyncio, json, os, urllib.request
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
TMP = "/workspace/scratch/v3350"
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def api(path, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + "/api/cheer" + path, data=data,
                                 headers={"Content-Type": "application/json", **(headers or {})},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


def seed():
    items = [
        {"player": "doran", "nick": "팬A", "text": "도란 오늘도 화이팅!", "date": "2026-12-06", "chip": 1,
         "consent": True, "noticeVersion": "v3.35", "dev": "seed-a"},
        {"player": "doran", "nick": "옛팬", "text": "이 글은 v3.35 이전 글이라 메시지북에서 빠져요", "date": "2026-12-06",
         "chip": 2, "consent": True, "noticeVersion": "pre-v3.35", "dev": "seed-b"},
    ]
    req = urllib.request.Request(BASE + "/__seed", data=json.dumps({"items": items}).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    out = json.loads(urllib.request.urlopen(req, timeout=15).read())
    return len(out.get("ids") or [])


INIT_HIDE = """
  (function () {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var t = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    try {
      localStorage.setItem('dk.signal.supPop.hide', t);
      localStorage.setItem('dk.signal.votePop.hide', t);
      sessionStorage.setItem('dk.signal.onboard', '1');
    } catch (e) {}
  })();
"""


async def overflow(pg, label, selectors):
    res = await pg.evaluate("""(sels) => {
      const over = [];
      document.querySelectorAll(sels).forEach(el => {
        if (!el || el.offsetParent === null) return;
        if (el.scrollWidth > el.clientWidth + 1) over.push((el.id || el.className) + ':' + el.scrollWidth + '>' + el.clientWidth);
      });
      return { docW: document.documentElement.scrollWidth, winW: window.innerWidth, over };
    }""", selectors)
    ck("%s 넘침 0" % label, res["docW"] <= res["winW"] + 1 and not res["over"], json.dumps(res, ensure_ascii=False))


async def main():
    n = seed()
    ck("seed 2 cheers", n == 2, n)
    br = api("?brief=1&player=doran")
    ck("server: today 2 · question Q4 · mine []", br["today"] == 2 and br["question"]["no"] == 4 and br["question"]["mine"] == [],
       json.dumps({"today": br["today"], "q": br["question"]["no"], "mine": br["question"]["mine"]}))

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        errors = []

        # ================= 390 모바일 =================
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(INIT_HIDE)
        pg = await ctx.new_page()
        pg.on("console", lambda m: errors.append(m.type + ": " + m.text) if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        await pg.goto(BASE + "/", wait_until="networkidle")
        await pg.wait_for_timeout(1400)

        # --- 홈 배너: 칩 3개 · 원탭 ---
        chips = pg.locator("#cheerBn .cb-chip")
        ck("home banner has 3 question chips", await chips.count() == 3, await chips.count())
        ck("home chip not voted before", await pg.locator("#cheerBn .cb-chip.is-voted").count() == 0)
        base_n = int((await chips.first.inner_text()).strip().split("\n")[-1])
        await chips.first.click()
        await pg.wait_for_timeout(900)
        votes = (await pg.locator("#cheerBn .cb-chip").first.inner_text()).strip()
        ck("home chip tap adds 1 without writing", int(votes.split("\n")[-1]) == base_n + 1, [base_n, votes])
        ck("home chip marked voted", await pg.locator("#cheerBn .cb-chip.is-voted").count() == 1)
        ck("home stays on home tab (no navigation)", await pg.eval_on_selector("nav [aria-selected=true]", "e=>e.textContent.trim()") == "홈")
        ck("no keyboard / no auto text fill", await pg.evaluate("document.activeElement && document.activeElement.id") != "fcText"
           and await pg.input_value("#fcText") == "")
        ck("voted line shows 한마디도 남길래요", await pg.is_visible("#cheerBn .cb-qvoted")
           and "한마디도" in await pg.inner_text("#cheerBn .cb-qvoted"))
        # 같은 칩 다시 → 1 유지
        await chips.first.click()
        await pg.wait_for_timeout(700)
        votes2 = (await pg.locator("#cheerBn .cb-chip").first.inner_text()).strip()
        ck("home chip same day does not count twice", int(votes2.split("\n")[-1]) == base_n + 1, votes2)

        # --- 바로쓰기 바텀시트 ---
        await pg.locator("#cheerBn .cb-write").first.click()
        await pg.wait_for_timeout(600)
        ck("응원 남기기 opens sheet without navigation",
           await pg.is_visible("#fcSheet") and await pg.eval_on_selector("nav [aria-selected=true]", "e=>e.textContent.trim()") == "홈")
        box = await pg.eval_on_selector(".fcs-panel", "e=>{const r=e.getBoundingClientRect();return {top:r.top,h:r.height,vh:innerHeight,dvh:!!window.CSS&&CSS.supports('height','100dvh')}}")
        ck("sheet fits viewport (100dvh aware)", box["top"] >= 0 and box["top"] + box["h"] <= box["vh"] + 1, box)
        ck("textarea >=16px (no iOS zoom)", await pg.eval_on_selector("#fcSheetText", "e=>parseFloat(getComputedStyle(e).fontSize)") >= 16)
        ck("send button fixed at sheet bottom", await pg.eval_on_selector("#fcSheetSend", "e=>{const r=e.getBoundingClientRect();const p=document.querySelector('.fcs-panel').getBoundingClientRect();return r.bottom<=p.bottom+1&&r.bottom>=p.bottom-22&&r.height>=40}"))
        ck("sheet question · player label", "Q." in await pg.inner_text("#fcsQText") and "도란" in await pg.inner_text("#fcsTo"))

        # P0 ② 딤/X 유실 방지
        await pg.fill("#fcSheetText", "시트에서 쓰는 응원입니다")
        await pg.click("#fcSheetX")
        await pg.wait_for_timeout(250)
        ck("dirty guard on X", await pg.is_visible("#fcsDirty") and await pg.is_visible("#fcSheet"))
        await pg.click("#fcsKeep")
        await pg.wait_for_timeout(200)
        ck("계속 작성 keeps sheet and text", await pg.is_visible("#fcSheet") and await pg.input_value("#fcSheetText") == "시트에서 쓰는 응원입니다")
        # 뒤로가기
        await pg.go_back()
        await pg.wait_for_timeout(400)
        ck("dirty guard on back (history)", await pg.is_visible("#fcSheet") and await pg.is_visible("#fcsDirty"))
        await pg.click("#fcsKeep")
        await pg.wait_for_timeout(250)
        # 딤 탭
        await pg.mouse.click(195, 60)
        await pg.wait_for_timeout(250)
        ck("dirty guard on dim tap", await pg.is_visible("#fcsDirty"))

        # 질문 교체(409) — 시트는 닫히지 않고 쓴 글 보존
        async def q409(route):
            await route.fulfill(status=409, content_type="application/json", body=json.dumps({
                "ok": False, "error": "question_changed", "keep": True,
                "question": {"no": 5, "total": 50, "date": "2026-12-06", "counts": [0, 0, 0, 0], "mine": []}
            }))
        await pg.route("**/api/cheer", q409)
        await pg.click("#fcSheetSend")
        await pg.wait_for_timeout(700)
        await pg.unroute("**/api/cheer", q409)
        ck("question change keeps sheet and text", await pg.is_visible("#fcSheet")
           and await pg.input_value("#fcSheetText") == "시트에서 쓰는 응원입니다")
        ck("question change message", "질문이 바뀌었" in await pg.inner_text("#fcsMsg"), await pg.inner_text("#fcsMsg"))
        ck("new question applied", "Q5" in await pg.inner_text("#fcsQText") or "Q. " in await pg.inner_text("#fcsQText"),
           await pg.inner_text("#fcsQText"))

        # P0 ③ 등록 중 비활성 + 멱등키 — POST 응답을 잠시 지연시켜 라벨 확인
        state = {"first": True}
        async def slow(route):
            if state["first"]:
                state["first"] = False
                await asyncio.sleep(1.2)
            await route.continue_()
        await pg.route("**/api/cheer", slow)
        await pg.click("#fcSheetSend")
        await pg.wait_for_timeout(300)
        ck("send disabled + 등록 중...", await pg.is_disabled("#fcSheetSend") and "등록 중" in await pg.inner_text("#fcSheetSend"))
        await pg.wait_for_timeout(1800)
        ck("success closes sheet", not await pg.is_visible("#fcSheet"))
        ck("success toast", await pg.inner_text("#appToast") == "응원을 남겼어요!" or "응원" in await pg.inner_text("#appToast"))
        await pg.wait_for_timeout(1200)
        home_today = await pg.inner_text("#cheerBn")
        ck("home banner refreshed after server success", "오늘 3개" in home_today, home_today.split("\n")[:3])

        # P0 ④ 쿨다운 — 시트 유지·글 보존
        await pg.locator("#cheerBn .cb-write").first.click()
        await pg.wait_for_timeout(500)
        await pg.fill("#fcSheetText", "두 번째 응원은 쿨다운에 걸려요")
        await pg.click("#fcSheetSend")
        await pg.wait_for_timeout(1200)
        ck("cooldown keeps sheet open", await pg.is_visible("#fcSheet"))
        ck("cooldown keeps text", await pg.input_value("#fcSheetText") == "두 번째 응원은 쿨다운에 걸려요")
        ck("cooldown message inside sheet", "1분" in await pg.inner_text("#fcsMsg"), await pg.inner_text("#fcsMsg"))
        await pg.screenshot(path=TMP + "/cooldown.png")

        # 캡처 ① 홈 배너 원탭 + 바로쓰기 팝업 (390 폭 · 1000 높이로 배너까지 함께)
        ctx2 = await browser.new_context(viewport={"width": 390, "height": 1000}, device_scale_factor=2,
                                         locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx2.add_init_script(INIT_HIDE)
        pg2 = await ctx2.new_page()
        await pg2.goto(BASE + "/", wait_until="networkidle")
        await pg2.wait_for_timeout(1200)
        await pg2.locator("#cheerBn").scroll_into_view_if_needed()
        await pg2.wait_for_timeout(400)
        await pg2.locator("#cheerBn .cb-chip").first.click()
        await pg2.wait_for_timeout(800)
        await pg2.locator("#cheerBn").scroll_into_view_if_needed()
        await pg2.locator("#cheerBn .cb-write").first.click()
        await pg2.wait_for_timeout(500)
        await pg2.fill("#fcSheetText", "오늘도 도란 응원합니다!")
        await pg2.wait_for_timeout(200)
        await pg2.screenshot(path=OUT + "/local-v3350-home-popup-390.png")
        ck("capture home-popup saved", os.path.exists(OUT + "/local-v3350-home-popup-390.png"))
        await ctx2.close()

        # --- 기록실 FAN CHEER ---
        await pg.click("#fcSheetX")
        await pg.wait_for_timeout(200)
        if await pg.is_visible("#fcsDirty"):
            await pg.click("#fcsDrop")
            await pg.wait_for_timeout(300)
        await pg.click("nav [data-tab=records]")
        await pg.wait_for_timeout(500)
        await pg.click("[data-rec-view=cheer]")
        await pg.wait_for_timeout(1200)
        ck("records cheer view visible", await pg.is_visible("#recCheer"))

        # 질문 칩 원탭 (기록실)
        before = await pg.inner_text("#fcQHints")
        await pg.locator("#fcQHints .q-chip").nth(1).click()
        await pg.wait_for_timeout(900)
        after = await pg.inner_text("#fcQHints")
        ck("records chip tap respects 1/day (already voted on home)",
           before == after and "참여했어요" in await pg.inner_text("#fcQVoted"), {"before": before.replace("\n", "|"), "after": after.replace("\n", "|")})
        ck("records chip text not auto-filled", await pg.input_value("#fcText") == "")
        ck("records voted line visible", await pg.is_visible("#fcQVoted") and "참여했어요" in await pg.inner_text("#fcQVoted"))

        # ✏️ 기타 → 포커스만, 카운트 없음
        etc_before = (await pg.inner_text("#fcQHints")).split("\n")[-1]
        await pg.locator("#fcQHints .q-etc").click()
        await pg.wait_for_timeout(400)
        etc_after = (await pg.inner_text("#fcQHints")).split("\n")[-1]
        ck("기타 focuses textarea only", await pg.evaluate("document.activeElement && document.activeElement.id") == "fcText")
        ck("기타 adds no count", etc_before == etc_after, [etc_before, etc_after])
        ck("기타 placeholder 직접 적어 주세요",
           await pg.get_attribute("#fcText", "placeholder") == "여기에 직접 적어 주세요",
           await pg.get_attribute("#fcText", "placeholder"))

        # 안내 1상자 — 체크박스·유형 토글 없음
        book = await pg.inner_text("#fcBook")
        ck("messagebook notice box text", "많은 참여" in book and "메시지북" in book and "되돌리기" in book, book[:90])
        ck("no consent checkbox / type toggles", await pg.locator("#fcConsent").count() == 0 and await pg.locator("#fcBookTypes").count() == 0)

        # 내 글 카드 — 제외/다시 포함/삭제
        mine = pg.locator("#fcList .ci.is-mine")
        ck("my post card marked", await mine.count() == 1, await mine.count())
        await pg.locator("#fcList .ci.is-mine [data-fc-mine]").click()
        await pg.wait_for_timeout(900)
        ck("exclude toggles to 다시 포함", "다시 포함" in await pg.inner_text("#fcList .ci.is-mine [data-fc-mine]"),
           await pg.inner_text("#fcList .ci.is-mine [data-fc-mine]"))
        excl = api("?admin=book&player=all&type=all&all=1", headers={"x-admin-pin": "98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45"})
        mine_row = [x for x in excl["items"] if x.get("bookExclude") and x["player"] == "doran"]
        ck("server stores author exclusion", len(mine_row) == 1, json.dumps(excl.get("summary")))
        await pg.locator("#fcList .ci.is-mine [data-fc-mine]").click()
        await pg.wait_for_timeout(800)
        ck("re-include restores", "메시지북 제외" in await pg.inner_text("#fcList .ci.is-mine [data-fc-mine]"))

        # 캡처 ② 기록실 — 질문 칩(원탭) · 안내 1상자 · 내 글 버튼 (390 폭 · 1400 높이)
        await pg.set_viewport_size({"width": 390, "height": 1400})
        await pg.wait_for_timeout(300)
        await pg.locator("#fcQ").scroll_into_view_if_needed()
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + "/local-v3350-cheer-390.png")
        ck("capture cheer saved", os.path.exists(OUT + "/local-v3350-cheer-390.png"))
        await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.wait_for_timeout(300)

        # 새 기기(다른 context)로 기록실 첫 원탭 → +1 확인
        ctxR = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                         locale="ko-KR", timezone_id="Asia/Seoul")
        await ctxR.add_init_script(INIT_HIDE)
        pR = await ctxR.new_page()
        await pR.goto(BASE + "/", wait_until="networkidle")
        await pR.wait_for_timeout(1000)
        await pR.click("nav [data-tab=records]")
        await pR.wait_for_timeout(400)
        await pR.click("[data-rec-view=cheer]")
        await pR.wait_for_timeout(1200)
        nb = (await pR.inner_text("#fcQHints")).split("\n")
        await pR.locator("#fcQHints .q-chip").nth(1).click()
        await pR.wait_for_timeout(1000)
        na = (await pR.inner_text("#fcQHints")).split("\n")
        ck("records chip first tap adds 1 (fresh device)", int(na[3]) == int(nb[3]) + 1, {"before": nb, "after": na})
        ck("records chip keyboard stays closed", await pR.evaluate("document.activeElement && document.activeElement.id") != "fcText")
        await ctxR.close()

        # 삭제 2단 확인
        await pg.locator("#fcList .ci.is-mine [data-fc-mine-ask]").click()
        await pg.wait_for_timeout(300)
        ck("delete asks once more", await pg.is_visible("#fcList .cim-ask"))
        await pg.locator("#fcList .ci.is-mine [data-fc-mine-cancel]").click()
        await pg.wait_for_timeout(200)
        ck("delete cancel keeps post", await pg.locator("#fcList .ci.is-mine").count() == 1)
        await pg.locator("#fcList .ci.is-mine [data-fc-mine-ask]").click()
        await pg.wait_for_timeout(200)
        await pg.locator("#fcList .ci.is-mine [data-fc-mine-del]").click()
        await pg.wait_for_timeout(1000)
        ck("my post deleted", await pg.locator("#fcList .ci.is-mine").count() == 0)

        await overflow(pg, "기록실", "#panel-records, .fc-card, #fcWrite, .fc-q, #fcQHints, .book-note, #fcList")
        await pg.click("nav [data-tab=feed]")
        await pg.wait_for_timeout(600)
        await overflow(pg, "홈", "#panel-feed, #cheerBn, .cb-card, .cb-q, .cb-chip")

        # 모바일 외 폭 — 320 · 1280 넘침
        for w, h, tab in ((320, 720, "feed"), (1280, 900, "records")):
            ctx3 = await browser.new_context(viewport={"width": w, "height": h}, locale="ko-KR", timezone_id="Asia/Seoul")
            await ctx3.add_init_script(INIT_HIDE)
            p3 = await ctx3.new_page()
            await p3.goto(BASE + "/", wait_until="networkidle")
            await p3.wait_for_timeout(1000)
            if tab == "records":
                await p3.click("nav [data-tab=records]")
                await p3.wait_for_timeout(400)
                await p3.click("[data-rec-view=cheer]")
                await p3.wait_for_timeout(900)
                await overflow(p3, "%d 기록실" % w, "#panel-records, .fc-card, #fcWrite, .book-note, #fcList")
            else:
                await overflow(p3, "%d 홈" % w, "#panel-feed, #cheerBn, .cb-card, .cb-qchips")
            await ctx3.close()

        noise = [e for e in errors if "web-share" not in e and "429" not in e and "Too Many Requests" not in e
                 and "409" not in e and "Conflict" not in e]
        ck("콘솔 오류 0", len(noise) == 0, noise[:6])
        await browser.close()

    print("\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        raise SystemExit(1)


asyncio.run(main())
