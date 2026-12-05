"""FAN CHEER v3.32.0 로컬 시드 + 캡처 (390 · 1280 · 화이트 · 일본어).

로컬 dev_server(메모리 저장소)에만 씁니다. 배포 DB 는 건드리지 않습니다.
    python3 tools/shoot_fan_cheer_local.py
"""
import asyncio, json, sys, urllib.request
from playwright.async_api import async_playwright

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
    ("doran", "", "오늘도 탑에서 조용히 게임 갈라주는 거 너무 좋아요 🙌", "ko", False, None, True),
    ("doran", "도토리단", "ドラン、誕生日おめでとう！🎂 今季も応援してます🔥", "ja", True, "birthday", True),
    ("doran", "", "Doran, still the best top laner in the LCK. Bring the trophy home this year 💪", "en", False, None, False),
    ("doran", "티밀리", "데뷔 기념일 축하해요! 첫 무대부터 쭉 응원했어요 🏆", "ko", True, "debut", True),
    ("kanavi", "", "정글링 동선 볼 때마다 감탄해요. 올해도 믿어요!", "ko", False, None, True),
    ("kanavi", "팬핵", "Kanavi, your pathing is art. Fighting this season!", "en", False, None, False),
    ("showmaker", "미드팬", "쇼메이커 생일 축하해요! 🎂 오래오래 좋은 무대 보여 주세요", "ko", True, "birthday", True),
    ("smash", "2주년팬", "스매쉬 2주년 축하! 다음 시즌도 함께 갈게요", "ko", False, None, True),
    ("delight", "", "딜라이트의 이니시에 항상 심장이 쫄깃해요 ㅋㅋ", "ko", False, None, True),
]


def seed():
    n = 0
    for i, (pl, nick, text, lang, cons, btype, heart) in enumerate(SEED):
        n += 1
        d = api("", {"action": "post", "player": pl, "nick": nick, "text": text, "lang": lang,
                     "device": "seed-%d" % i, "bookConsent": cons, "bookType": btype},
                {"x-forwarded-for": "9.9.%d.%d" % (i // 200, i % 200 + 1)})
        if not d.get("ok"):
            print("seed fail", i, d)
            continue
        cid = d["item"]["id"]
        for h in range(3 if heart else 0):
            api("", {"action": "heart", "player": pl, "id": cid, "device": "seed-h-%d-%d" % (i, h)},
                {"x-forwarded-for": "9.8.%d.%d" % (i, h + 1)})
    print("seeded", n)


HIDE = """() => {
  const d = new Date();
  const t = d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.setItem('dk.signal.votePop.hide', t);
  try { sessionStorage.setItem('dk.signal.onboard', '1'); } catch (e) {}
  document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e => { if (e) e.style.display = 'none'; });
}"""


async def open_cheer(pg, theme=None, lang=None):
    await pg.goto(BASE + "/?tab=records", wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1200)
    if theme:
        await pg.evaluate("(th) => { localStorage.setItem('dk.signal.base', th); localStorage.setItem('dk.signal.point','signal'); }", theme)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(800)
    if lang:
        await pg.evaluate("(l) => { localStorage.setItem('dk.signal.lang', l); }", lang)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(1000)
    await pg.evaluate(HIDE)
    await pg.click('.rec-tabs .rt[data-rec-view="cheer"]')
    await pg.wait_for_timeout(1400)
    await pg.evaluate(HIDE)


async def main():
    seed()
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await open_cheer(pg)

        # 신고 팝업 (먼저 — 전체 페이지 캡처로 뷰포트가 커지기 전에)
        await pg.click("#fcList li.ci .act.rep")
        await pg.wait_for_timeout(500)
        await pg.click('[data-fc-reason="other"]')
        await pg.fill("#fcEtcText", "같은 글이 반복해서 올라와요")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-modal-390.png")
        await pg.click('#fcReport .rm-x')
        await pg.wait_for_timeout(300)

        # 작성 영역 (동의 ON · 생일)
        await pg.fill("#fcText", "오늘도 응원할게요! 300자까지 넉넉히 쓸 수 있어서 좋아요")
        await pg.click("#fcConsent")
        await pg.click('[data-fc-book="birthday"]')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-form-390.png")

        # 전체 (최신순) — sticky 헤더가 중간에 겹쳐 찍히지 않게 캡처 동안만 static
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position='static'; }")
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-390.png", full_page=True)
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position=''; }")
        await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.wait_for_timeout(300)

        # 인기순
        await pg.click('[data-fc-sort="hot"]')
        await pg.wait_for_timeout(1200)
        await pg.evaluate("() => window.scrollTo(0, 0)")
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position='static'; }")
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-hot-390.png", full_page=True)
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position=''; }")
        await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.wait_for_timeout(300)

        # 번역 보기 (일본어 글)
        tr = pg.locator("#fcList li.ci .act.tr-btn").first
        if await tr.count():
            await tr.click()
            await pg.wait_for_timeout(2500)
        await pg.evaluate("() => window.scrollTo(0, 0)")
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position='static'; }")
        await pg.screenshot(path=f"{OUT}/local-v3320-cheer-translate-390.png", full_page=True)
        await pg.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position=''; }")
        await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.wait_for_timeout(200)

        # 화이트 베이스
        ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        pg2 = await ctx2.new_page()
        await open_cheer(pg2, theme="white")
        await pg2.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position='static'; }")
        await pg2.screenshot(path=f"{OUT}/local-v3320-cheer-white-390.png", full_page=True)
        ov = await pg2.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ck("화이트 390 가로 넘침 없음", ov <= 1, ov)

        # 일본어 (좁은 라벨)
        ctx3 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   locale="ja-JP", timezone_id="Asia/Seoul")
        pg3 = await ctx3.new_page()
        await open_cheer(pg3, lang="ja")
        await pg3.evaluate("() => { const h=document.querySelector('.appbar'); if (h) h.style.position='static'; }")
        await pg3.screenshot(path=f"{OUT}/local-v3320-cheer-ja-390.png", full_page=True)
        ov3 = await pg3.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ck("일본어 390 가로 넘침 없음", ov3 <= 1, ov3)

        # PC
        ctx4 = await b.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
        pg4 = await ctx4.new_page()
        await open_cheer(pg4)
        await pg4.screenshot(path=f"{OUT}/local-v3320-cheer-1280.png", full_page=False)
        await pg4.screenshot(path=f"{OUT}/local-v3320-cheer-1280-full.png", full_page=True)
        cells = await pg4.evaluate("() => { const w=document.querySelector('#recCheer .write').getBoundingClientRect(); const f=document.querySelector('#recCheer .fc-feed').getBoundingClientRect(); return [Math.round(w.x), Math.round(w.width), Math.round(f.x), Math.round(f.width)]; }")
        ck("PC 2열 배치 (작성 | 목록)", cells[0] < cells[2] and cells[2] > 500, cells)
        ov4 = await pg4.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ck("PC 가로 넘침 없음", ov4 <= 1, ov4)

        # 시즌 기록 회귀
        await pg4.click('.rec-tabs .rt[data-rec-view="season"]')
        await pg4.wait_for_timeout(600)
        ck("시즌 기록 탭 복귀", await pg4.is_visible("#recSeason") and not await pg4.is_visible("#recCheer"))
        ck("시즌 기록 내용 있음", await pg4.locator("#recordsList li").count() > 0)
        await pg4.screenshot(path=f"{OUT}/local-v3320-records-season-1280.png")

        ck("JS 오류 없음", not errs, errs[:3])
        await b.close()

    print("\n== fan cheer local shoot ==")
    print(len(PASS), "passed,", len(FAIL), "failed")
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
