"""FAN CHEER v3.34.0 로컬 E2E — 오늘의 질문 50문항 · 칸(1~4) 집계 · 홈 배너 질문 줄.

    cd work/dk-radar && node tools/dev_server.js &
    python3 tools/e2e_fan_cheer_v3340.py
"""
import asyncio, json, os, re, urllib.request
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


def seed():
    rows = [
        ("doran", "동글동글란", "오늘도 탑에서 조용히 게임 갈라주는 거 너무 좋아요", 1, "seed-a"),
        ("doran", "", "최도란 보고싶다ㅠㅠ", 2, "seed-b"),
        ("kanavi", "팬핵", "정글링 동선 볼 때마다 감탄해요", 1, "seed-c"),
        ("delight", "딜팬", "서폿으로 팀을 살리는 모습이 좋아요", 3, "seed-d"),
    ]
    for i, (p, nick, text, chip, dev) in enumerate(rows):
        api("", {"action": "post", "player": p, "nick": nick, "text": text, "lang": "ko",
                 "device": dev, "chip": chip, "bookConsent": True, "bookType": "general"},
            {"x-forwarded-for": "9.9.9.%d" % (i + 1)})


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


async def overflow(pg, label):
    res = await pg.evaluate("""() => {
      const over = [];
      document.querySelectorAll('#panel-feed, #panel-records, .fc-card, #fcWrite, .fc-rx, .fc-q, .compose, .book-note, .book-encourage, #cheerBn, .cb-card, .cb-q, .q-chip, .q-etc').forEach(el => {
        if (!el || el.offsetParent === null) return;
        if (el.scrollWidth > el.clientWidth + 1) over.push((el.id || el.className) + ':' + el.scrollWidth + '>' + el.clientWidth);
      });
      return { docW: document.documentElement.scrollWidth, winW: window.innerWidth, over };
    }""")
    ck("%s 넘침 0" % label, res["docW"] <= res["winW"] + 1 and not res["over"], json.dumps(res, ensure_ascii=False))


async def main():
    seed()
    br = api("?brief=1&player=doran")
    ck("서버: 오늘 질문 Q4 · 50문항", br["question"]["no"] == 4 and br["question"]["total"] == 50, br["question"])
    ck("서버: 칸별 수 [1,1,0,0]", br["question"]["counts"] == [1, 1, 0, 0], br["question"]["counts"])
    ck("서버: 오늘 글 2건", br["today"] == 2, br["today"])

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

        # A. 홈 배너 — 오늘의 질문 줄
        bt = (await pg.inner_text("#cheerBn")).replace("\n", " | ")
        ck("홈 배너: 오늘의 질문 Q4/50", "오늘의 질문" in bt and "Q4/50" in bt, bt[:200])
        ck("홈 배너: 질문 문구", "도란에게 바라는 소원이 있다면?" in bt, bt[:220])
        ck("홈 배너: 칩 3개 미리보기", await pg.locator("#cheerBn .cb-chip").count() == 3,
           await pg.inner_text("#cheerBn .cb-qchips"))
        ck("홈 배너: 답변하러 가기", "답변하러 가기" in bt)
        ck("홈 배너: 최신 응원 1줄", "최도란 보고싶다" in bt and "익명" in bt, bt[-160:])
        ck("홈 배너: 메시지북 참여 안내 1줄", "많은 참여 부탁드려요" in bt and "메시지북" in bt, bt[-160:])
        await overflow(pg, "홈 390")
        await pg.screenshot(path=OUT + "/local-v3340-home-390.png", full_page=False)

        # B. 배너 칩 2 → 기록실 그 칸이 켜지고 첫 문장
        await pg.click('#cheerBn .cb-chip[data-cheer-qchip="2"]')
        await pg.wait_for_timeout(1600)
        ck("배너 칩 → 기록실 팬 응원", await pg.is_visible("#recCheer"))
        ck("배너 칩 → 도란 선택", await pg.get_attribute('#fcPick .mp[data-fc-player="doran"]', "aria-checked") == "true")
        ck("배너 칩 2 → 칩 is-on", "is-on" in (await pg.get_attribute('#fcQHints .q-chip[data-fc-hint="2"]', "class") or ""),
           await pg.get_attribute('#fcQHints .q-chip[data-fc-hint="2"]', "class"))
        val = await pg.input_value("#fcText")
        ck("배너 칩 2 → 첫 문장 채움", val == "다치지 않고 건강하게 오래 뛰었으면 해요.", val)

        # C. 기록실 질문 카드
        ck("기록실: Q4/50 표시", (await pg.inner_text("#fcQNo")).replace(" ", "") == "Q4/50", await pg.inner_text("#fcQNo"))
        ck("기록실: 칩 3 + ✏️ 기타", await pg.locator("#fcQHints .q-chip").count() == 3 and await pg.locator("#fcQHints .q-etc").count() == 1)
        counts = [await pg.inner_text('#fcQHints .q-chip[data-fc-hint="%d"] .q-n' % i) for i in (1, 2, 3)]
        ck("기록실: 칸별 수 1·1·0", counts == ["1", "1", "0"], counts)
        ck("기록실: 0 은 흐림 표시", await pg.evaluate("() => document.querySelector('#fcQHints .q-chip[data-fc-hint=\\\"3\\\"] .q-n').classList.contains('is-zero')"))
        ck("기록실: 메시지북 참여 안내", "많은 참여 부탁드려요" in (await pg.inner_text(".book-encourage")),
           await pg.inner_text(".book-encourage"))

        # 칩 1
        await pg.click('#fcQHints .q-chip[data-fc-hint="1"]')
        await pg.wait_for_timeout(300)
        ck("칩 1 → 첫 문장", (await pg.input_value("#fcText")) == "올해는 꼭 우승 트로피를 들었으면 해요.", await pg.input_value("#fcText"))
        ck("칩 1 → is-on", "is-on" in (await pg.get_attribute('#fcQHints .q-chip[data-fc-hint="1"]', "class") or ""))

        # ✏️ 기타 — 첫 문장 없이 포커스만
        await pg.click("#fcQHints .q-etc")
        await pg.wait_for_timeout(300)
        ck("기타 → 첫 문장 그대로", (await pg.input_value("#fcText")) == "올해는 꼭 우승 트로피를 들었으면 해요.", await pg.input_value("#fcText"))
        ck("기타 → 입력창 포커스", await pg.evaluate("document.activeElement.id") == "fcText")
        ck("기타 → is-on", "is-on" in (await pg.get_attribute("#fcQHints .q-etc", "class") or ""))
        await pg.screenshot(path=OUT + "/local-v3340-cheer-390.png", full_page=False)

        # D. 등록 → 기타 칸 +1
        await pg.fill("#fcText", "하고 싶은 말은 하나예요, 고맙습니다.")
        await pg.click("#fcSend")
        await pg.wait_for_timeout(1500)
        etc_n = await pg.inner_text("#fcQHints .q-etc .q-n")
        ck("등록 성공 → 기타 칸 0 → 1", etc_n.strip() == "1", etc_n)
        pgx = api("?player=doran")
        ck("서버 칸 집계 [1,1,0,1]", pgx["question"]["counts"] == [1, 1, 0, 1], pgx["question"]["counts"])

        # E. 0건 선수 — 하단 안내
        await pg.click('#fcPick .mp[data-fc-player="smash"]')
        await pg.wait_for_timeout(1400)
        note = await pg.inner_text("#fcQNote")
        ck("0건 선수: 첫 응원 안내", "첫 응원을 남겨 보세요" in note, note)
        ck("0건 선수: 칩 모두 흐린 0", await pg.evaluate("() => [...document.querySelectorAll('#fcQHints .q-n')].every(e => e.textContent.trim() === '0' && e.classList.contains('is-zero'))"))

        # F. 50문항 i18n — 모든 언어에 Q1~Q50 키가 있고 한국어가 남지 않음
        langs = ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
        miss = await pg.evaluate("""() => {
          const bad = [];
          const prev = window.I18N.lang;
          for (const code of ['en','ja','zh','tw','vi','es','pt','th','id']) {
            window.I18N.setLang(code, { silent: true });
            for (let i = 1; i <= 50; i++) {
              const t = window.I18N.t('fc.q' + i, { name: 'Doran', year: 2026, nextYear: 2027 });
              if (!t || t === ('fc.q' + i) || /[가-힣]/.test(t.replace('Doran',''))) bad.push(code + ':q' + i);
            }
          }
          window.I18N.setLang(prev, { silent: true });
          return bad.slice(0, 8);
        }""")
        ck("10개국어 Q1~Q50 키 · 한국어 잔존 없음", len(miss) == 0, miss)

        await overflow(pg, "기록실 390")
        await ctx.close()

        # ---------------- 1280 PC ----------------
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1,
                                         locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx2.add_init_script(INIT_HIDE)
        pg2 = await ctx2.new_page()
        pg2.on("pageerror", lambda e: errors.append(str(e)))
        await pg2.goto(BASE + "/", wait_until="networkidle", timeout=60000)
        await pg2.wait_for_timeout(1800)
        ck("PC: 홈 배너 Q4/50", "Q4/50" in (await pg2.inner_text("#cheerBn")))
        await overflow(pg2, "홈 1280")
        await pg2.screenshot(path=OUT + "/local-v3340-home-1280.png", full_page=False)
        await pg2.click('#cheerBn .cb-qmain')
        await pg2.wait_for_timeout(1500)
        ck("PC: 기록실 질문 카드", await pg2.is_visible("#fcQHints"))
        await overflow(pg2, "기록실 1280")
        await pg2.screenshot(path=OUT + "/local-v3340-cheer-1280.png", full_page=False)

        # ---------------- 10개국어 화면 ----------------
        LOCALE = {"en": "en-US", "ja": "ja-JP", "zh": "zh-CN", "tw": "zh-TW", "vi": "vi-VN",
                  "es": "es-ES", "pt": "pt-BR", "th": "th-TH", "id": "id-ID"}
        for code in langs:
            c3 = await browser.new_context(viewport={"width": 390, "height": 844}, locale=LOCALE[code],
                                           timezone_id="Asia/Seoul")
            await c3.add_init_script(INIT_HIDE)
            p3 = await c3.new_page()
            p3.on("pageerror", lambda e: errors.append(str(e)))
            await p3.goto(BASE + "/?tab=records&lang=" + code, wait_until="networkidle", timeout=60000)
            await p3.wait_for_timeout(1000)
            await p3.click('.rec-tabs .rt[data-rec-view="cheer"]')
            await p3.wait_for_timeout(1000)
            qt = await p3.inner_text("#fcQText")
            ck("10개국어 %s: 질문 번역" % code,
               qt.startswith("Q.") and len(qt) > 6 and not any("가" <= ch <= "힣" for ch in qt.replace("도란", "")), qt)
            await p3.click('#fcQHints .q-chip[data-fc-hint="2"]')
            await p3.wait_for_timeout(300)
            val = await p3.input_value("#fcText")
            ck("10개국어 %s: 칩 첫 문장" % code, len(val) > 5 and not any("가" <= ch <= "힣" for ch in val.replace("도란", "")), val)
            ck("10개국어 %s: 메시지북 안내" % code, len(await p3.inner_text(".book-encourage")) > 20)
            await overflow(p3, "기록실 390 " + code)
            await c3.close()

        await ctx2.close()
        await browser.close()

    ck("JS 콘솔 오류 0", len(errors) == 0, " | ".join(errors[:4]))
    print("\n== e2e v3.34.0 == %d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
