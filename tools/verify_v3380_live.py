"""딮기 시그널 v3.38.0 라이브 검증 (읽기 전용) — 30초 팬 설문 배너·시트 · 관리자 v2.10 카드

    python3 tools/verify_v3380_live.py

원칙
  · 라이브에는 GET 만 보냅니다. 설문 시트를 열어도 **POST /api/pop 은 가로채 가짜 200 으로 답합니다**
    (실제 Redis 에 열림/테스트 응답이 한 건도 쌓이지 않게).
  · 서비스 워커는 차단해 새 배포 파일을 그대로 받습니다.
확인
  ① /api/config version 3.38.0 · 공개 응답에 surveyStats 없음 · PIN 응답에 surveyStats
  ② 390 라이브 홈: 날짜 줄 아래·MY PICK 위 배너 · 가로 넘침 0 · 콘솔 오류 0
  ③ 390 라이브 바텀시트: 4문항 · 한 화면 · 넘침 0
  ④ 라이브 관리자: PIN 해제 뒤 설문 카드 2장 · '–' 또는 실제 숫자 · 넘침 0
  ⑤ 캡처 3장 → downloads/dk-signal/
"""
import asyncio, json, os, re, sys, time, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
ADMIN = "https://dk-signal-admin.vercel.app"
OUT = "/workspace/downloads/dk-signal"
PIN = "98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45"
PASS, FAIL = [], []
os.makedirs(OUT, exist_ok=True)


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def get_json(url, pin=None):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache"})
    if pin:
        req.add_header("X-Admin-Pin", pin)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read())


async def dismiss(pg):
    idle = 0
    for _ in range(14):
        hit = await pg.evaluate("""() => {
          const sels = ['#supPopHide','#supPopDone','#votePopHide','#votePopDone'];
          for (const sel of sels) {
            const e = document.querySelector(sel);
            const b = e && e.getBoundingClientRect();
            if (e && b && b.width > 0 && !e.closest('[hidden]')) { e.click(); return sel; }
          }
          return '';
        }""")
        if not hit:
            idle += 1
            if idle >= 2:
                break
        else:
            idle = 0
        await pg.wait_for_timeout(450)


async def main():
    cfg = get_json(BASE + "/api/config?_=" + str(int(time.time())))
    ck("① 라이브 version 3.38.0", cfg.get("version") == "3.38.0", cfg.get("version"))
    ck("① 공개 응답에 surveyStats 없음", "surveyStats" not in cfg, "public")
    admin_cfg = get_json(BASE + "/api/config?admin=1&_=" + str(int(time.time())), pin=PIN)
    sv = admin_cfg.get("surveyStats") or {}
    ck("① PIN 응답에 surveyStats (phase/window)",
       admin_cfg.get("admin") is True and sv.get("phase") in ("open", "upcoming", "closed") and
       str((sv.get("window") or {}).get("start", "")).startswith("2026-12-06"),
       {"phase": sv.get("phase"), "opened": sv.get("opened"), "done": sv.get("done")})

    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        errors = []
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", service_workers="block")
        await ctx.add_init_script("try { localStorage.setItem('dk.signal.lang','ko'); } catch (e) {}")
        pg = await ctx.new_page()
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))

        posted = {"n": 0}

        async def on_pop(route):
            if route.request.method == "POST":
                posted["n"] += 1
                await route.fulfill(status=200, content_type="application/json",
                                    body='{"ok":true,"kind":"survey","event":"open","fresh":true,"note":"live-verify-no-write"}')
            else:
                await route.continue_()

        await pg.route(re.compile(r".*api/pop.*"), on_pop)

        await pg.goto(BASE + "/", wait_until="load")
        await pg.wait_for_timeout(3000)
        await dismiss(pg)
        st = await pg.evaluate("""() => {
          const m = document.querySelector('.feed-meta'), bn = document.getElementById('surveyBn'), g = document.getElementById('homeGrid');
          const rb = bn.getBoundingClientRect(), rm = m.getBoundingClientRect(), rg = g.getBoundingClientRect();
          return { hidden: bn.hidden, top: Math.round(rb.top), bottom: Math.round(rb.bottom),
                   meta: Math.round(rm.bottom), grid: Math.round(rg.top),
                   over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                   text: bn.innerText.slice(0, 60) };
        }""")
        ck("② 라이브 배너 보임 · 날짜 줄 아래·MY PICK 위",
           st["hidden"] is False and st["top"] >= st["meta"] - 1 and st["bottom"] <= st["grid"] + 2, st)
        ck("② 라이브 390 가로 넘침 0", st["over"] == 0, st["over"])
        await pg.screenshot(path=OUT + "/v3380-live-390-banner.png")

        await pg.click("#svBnGo")
        await pg.wait_for_timeout(700)
        s2 = await pg.evaluate("""() => {
          const sh = document.querySelector('#svSheet .lg-sheet');
          return { qs: document.querySelectorAll('#svSheet .sv-q').length,
                   h: sh ? sh.scrollHeight : 0, c: sh ? sh.clientHeight : 0,
                   over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        }""")
        ck("③ 라이브 시트 4문항 · 한 화면 · 넘침 0",
           s2["qs"] == 4 and s2["h"] <= s2["c"] + 1 and s2["over"] == 0, s2)
        ck("③ 라이브에서 POST 는 보내지 않음(가짜 응답)", posted["n"] >= 1, posted["n"])
        await pg.screenshot(path=OUT + "/v3380-live-390-sheet.png")
        ck("②③ 라이브 콘솔 오류 0", len(errors) == 0, errors[:3])
        await ctx.close()

        # 라이브 관리자 — PIN 해제 뒤 설문 카드
        ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul", service_workers="block")
        pg2 = await ctx2.new_page()
        errs2 = []
        pg2.on("pageerror", lambda e: errs2.append(str(e)))
        await pg2.goto(ADMIN + "/", wait_until="networkidle")
        await pg2.wait_for_timeout(600)
        for d in "1215":
            await pg2.click('.key[data-key="%s"]' % d)
            await pg2.wait_for_timeout(70)
        await pg2.wait_for_selector("#dash:not([hidden])", timeout=20000)
        await pg2.wait_for_timeout(3000)
        ck("④ 관리자 v2.10 라벨", "v2.10" in (await pg2.inner_text(".tb-text")), (await pg2.inner_text(".tb-text")).replace("\n", " "))
        cards = await pg2.locator(".svcard").count()
        ck("④ 설문 카드 (응답 0건이면 첫 카드만)", cards in (1, 2) and await pg2.is_visible(".svcard"), cards)
        opened = (await pg2.inner_text("#svOpened")).strip()
        done = (await pg2.inner_text("#svDone")).strip()
        rate = (await pg2.inner_text("#svRate")).strip()
        ck("④ 열림/완료/완료율 표시", re.match(r"^(\d+|–)$", opened) is not None and re.match(r"^(\d+|–)$", done) is not None and
           re.match(r"^(\d+|–)$", rate) is not None, [opened, done, rate])
        ck("④ 기간·D-day", "12.20" in (await pg2.inner_text("#svWindow")) and
           re.match(r"^(D-\d+|오늘 마감|마감)$", (await pg2.inner_text("#svDday")).strip()) is not None,
           [await pg2.inner_text("#svWindow"), await pg2.inner_text("#svDday")])
        r2 = await pg2.evaluate("""() => {
          const over = [];
          document.querySelectorAll('.svcard, .svcard *').forEach(el => {
            if (!el || el.offsetParent === null) return;
            if (el.scrollWidth > el.clientWidth + 1) over.push((el.id || el.className) + ':' + el.scrollWidth + '>' + el.clientWidth);
          });
          return { docW: document.documentElement.scrollWidth, winW: window.innerWidth, over: over.slice(0, 5) };
        }""")
        ck("④ 관리자 390 넘침 0", r2["docW"] <= r2["winW"] + 1 and not r2["over"], json.dumps(r2, ensure_ascii=False))
        await pg2.evaluate("() => document.getElementById('svAdmTitle').scrollIntoView({block:'center'})")
        await pg2.wait_for_timeout(500)
        await pg2.screenshot(path=OUT + "/v3380-live-390-admin-survey.png")
        ck("④ 관리자 콘솔 오류 0", len(errs2) == 0, errs2[:2])
        await ctx2.close()
        await b.close()

    print("\n=== %d PASS / %d FAIL ===" % (len(PASS), len(FAIL)))
    if FAIL:
        print("실패:", " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
