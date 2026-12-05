"""FAN CHEER v3.32.0 로컬 E2E (390 모바일 · 1280 PC).

로컬 dev_server(node tools/dev_server.js · 메모리 저장소)에 붙어
글 작성 · 메시지북 동의 OFF/ON · 300자 · 공감 · 신고 팝업 · 임시 숨김을 확인하고
downloads/dk-signal/local-v3320-cheer-*.png 로 캡처합니다.

    cd work/dk-radar
    python3 tools/e2e_fan_cheer.py
"""
import asyncio, json, sys, urllib.request, urllib.parse
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


HIDE = """() => {
  const d = new Date();
  const t = d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
  try { sessionStorage.setItem('dk.signal.onboard', '1'); } catch (e) {}
  document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e => { if (e) e.style.display = 'none'; });
}"""


async def api(path, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + "/api/cheer" + path, data=data,
                                 headers={"Content-Type": "application/json", **(headers or {})},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def open_cheer(pg):
    await pg.goto(BASE + "/?tab=records", wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1200)
    await pg.evaluate(HIDE)
    await pg.click('.rec-tabs .rt[data-rec-view="cheer"]')
    await pg.wait_for_timeout(1200)
    await pg.evaluate(HIDE)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        errors = []
        # 429(쿨다운)·502(번역 실패)는 의도한 응답이라 콘솔의 'Failed to load resource' 는 빼고 JS 오류만 봅니다.
        pg.on("console", lambda m: errors.append(m.text) if (m.type == "error" and "Failed to load resource" not in m.text) else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))

        await open_cheer(pg)
        ck("기록실 2단 탭 보임", await pg.is_visible("#recTabs"))
        ck("팬 응원 화면 열림", await pg.is_visible("#recCheer"))
        ck("시즌 기록 숨김", not await pg.is_visible("#recSeason"))
        ck("선수 칩 5명", await pg.locator("#fcPick .mp").count() == 5, await pg.locator("#fcPick .mp").count())
        ck("메시지북 동의 기본 해제", await pg.get_attribute("#fcConsent", "aria-checked") == "false")
        ck("유형 칩 기본 접힘", not await pg.is_visible("#fcBookTypes"))
        ck("본문 300자 제한", await pg.get_attribute("#fcText", "maxlength") == "300")
        ck("닉네임 10자 제한", await pg.get_attribute("#fcNick", "maxlength") == "10")
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-form-390.png", full_page=False)

        # 300자 입력 → 카운터 300/300
        await pg.fill("#fcNick", "티밀리")
        T300 = ("가나다라마바사아자차" * 30)[:149] + "\n" + ("가나다라마바사아자차" * 30)[149:300]  # 149 + 줄바꿈 + 150 = 300자
        await pg.fill("#fcText", T300)
        await pg.wait_for_timeout(200)
        ck("카운터 300 / 300", (await pg.inner_text("#fcCount")).strip() == "300 / 300", await pg.inner_text("#fcCount"))

        # 동의 ON → 유형 칩 펼침, 생일 선택
        await pg.click("#fcConsent")
        await pg.wait_for_timeout(200)
        ck("동의 켜면 유형 칩 펼침", await pg.is_visible("#fcBookTypes"))
        ck("동의 체크 표시", await pg.get_attribute("#fcConsent", "aria-checked") == "true")
        await pg.click('[data-fc-book="birthday"]')
        ck("생일 선택", await pg.get_attribute('[data-fc-book="birthday"]', "aria-checked") == "true")
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-book-390.png", full_page=False)

        # 끄면 유형 초기화 + 접힘 (일반만)
        await pg.click("#fcConsent")
        await pg.wait_for_timeout(150)
        ck("체크 끄면 칩 접힘", not await pg.is_visible("#fcBookTypes"))
        ck("체크 끄면 생일 선택 해제", await pg.get_attribute('[data-fc-book="birthday"]', "aria-checked") == "false")

        # 전송
        await pg.click("#fcSend")
        await pg.wait_for_timeout(1500)
        ck("전송 후 성공 안내", "남겼" in (await pg.inner_text("#fcMsg")), await pg.inner_text("#fcMsg"))
        ck("전송 후 목록 1건", await pg.locator("#fcList li.ci").count() == 1, await pg.locator("#fcList li.ci").count())
        ck("전송 후 본문 비움", (await pg.input_value("#fcText")) == "")
        ck("일반 응원 배지 없음", await pg.locator("#fcList li.ci .ann").count() == 0)
        ck("닉네임 표시", "티밀리" in (await pg.inner_text("#fcList li.ci .ci-who")))

        # 1분 쿨다운
        await pg.fill("#fcText", "두 번째 응원")
        await pg.click("#fcSend")
        await pg.wait_for_timeout(1200)
        ck("쿨다운 안내", "1분에 한 번" in (await pg.inner_text("#fcMsg")), await pg.inner_text("#fcMsg"))

        # 공감 토글
        await pg.click("#fcList li.ci .act.heart")
        await pg.wait_for_timeout(900)
        ck("공감 켜짐", await pg.get_attribute("#fcList li.ci .act.heart", "aria-pressed") == "true")
        await pg.click("#fcList li.ci .act.heart")
        await pg.wait_for_timeout(900)
        ck("공감 꺼짐", await pg.get_attribute("#fcList li.ci .act.heart", "aria-pressed") == "false")

        # 신고 팝업
        await pg.click("#fcList li.ci .act.rep")
        await pg.wait_for_timeout(400)
        ck("신고 팝업 열림", await pg.is_visible("#fcReport .fc-report-panel"))
        ck("백드롭 덮음", await pg.is_visible("#fcReport .fc-report-bd"))
        ck("신고 접수 기본 비활성", await pg.is_disabled("#fcReportSend"))
        await pg.click('[data-fc-reason="other"]')
        await pg.wait_for_timeout(200)
        ck("기타 입력칸 열림", await pg.is_visible("#fcEtc"))
        ck("기타 비면 여전히 비활성", await pg.is_disabled("#fcReportSend"))
        await pg.fill("#fcEtcText", "도배 같아요")
        await pg.wait_for_timeout(200)
        ck("기타 1자 이상이면 활성", not await pg.is_disabled("#fcReportSend"))
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-modal-390.png", full_page=False)
        await pg.click("#fcReportSend")
        await pg.wait_for_timeout(1200)
        ck("신고 접수 후 닫힘", not await pg.is_visible("#fcReport .fc-report-panel"))
        ck("신고 접수 안내", "신고" in (await pg.inner_text("#fcMsg")), await pg.inner_text("#fcMsg"))

        # 기록실 전체 캡처
        await pg.evaluate("() => window.scrollTo(0,0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-390.png", full_page=True)

        # 가로 넘침 · 콘솔 오류
        overflow = await pg.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ck("390 가로 넘침 없음", overflow <= 1, overflow)
        ck("콘솔 오류 없음", len(errors) == 0, errors[:3])

        # PC 1280
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
        pg2 = await ctx2.new_page()
        err2 = []
        pg2.on("pageerror", lambda e: err2.append(str(e)))
        await open_cheer(pg2)
        await pg2.wait_for_timeout(700)
        await pg2.screenshot(path=f"{OUT}/local-v3320-cheer-1280.png", full_page=False)
        ov2 = await pg2.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ck("1280 가로 넘침 없음", ov2 <= 1, ov2)
        ck("PC 콘솔 오류 없음", len(err2) == 0, err2[:3])

        # 임시 숨김: 서로 다른 IP 로 신고 3건 → 목록에서 사라짐 (숫자·각주 노출 없이)
        items = (await api("?player=doran&sort=new&limit=20"))["items"]
        tid = items[0]["id"]
        for i, ip in enumerate(["7.7.7.1", "7.7.7.2", "7.7.7.3"]):
            await api("", {"action": "report", "player": "doran", "id": tid, "reason": "spam", "device": "e2e-dev-%d" % i},
                      {"x-forwarded-for": ip})
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(1000)
        await pg.evaluate(HIDE)
        await pg.click('.rec-tabs .rt[data-rec-view="cheer"]')
        await pg.wait_for_timeout(1200)
        txt = await pg.inner_text("#recCheer")
        ck("신고 3건 글 목록에서 사라짐", await pg.locator("#fcList li.ci").count() == 0, await pg.locator("#fcList li.ci").count())
        ck("신고 '3건' 숫자 비노출", "3건" not in txt and "신고 3" not in txt)
        ck("숨김 건수 각주 비노출", "숨김 처리된 글 1" not in txt and "숨김 글" not in txt)
        ck("안내는 운영자 확인 문구", "운영자가 확인" in txt)
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-hidden-390.png", full_page=False)

        await browser.close()

    print("\n== fan cheer e2e ==")
    print(len(PASS), "passed,", len(FAIL), "failed")
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
