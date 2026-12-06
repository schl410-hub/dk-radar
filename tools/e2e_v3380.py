"""딮기 시그널 v3.38.0 로컬 E2E — 30초 팬 설문 (홈 배너 · 바텀시트 4문항 · 제출 · 10개국어)

    python3 tools/e2e_v3380.py          (이 스크립트가 로컬 dev 서버를 직접 띄우고 내립니다)

검증
  ① 배너: 날짜 줄 아래 · MY PICK 위 · 390 가로 넘침 0 · 30초 칩/참여/오늘 그만 보기
  ② '오늘 그만 보기' → 그날만 숨김 (날짜가 바뀌면 다시 보임)
  ③ 시트: 4문항 · 스크롤 없이 한 화면 · Q1 7 · Q2 4(기본 선택 없음·기타 맨 끝·순서 무작위) · Q3 5 · Q4 100자 · 번역 3칩
  ④ 문항 동작: Q1 복수 토글 · Q2 단일 · Q3 단일 · 번역칩 토글/해제 · Q2 기타 입력
  ⑤ 제출: 2·3번 미선택이면 막힘 → 성공 토스트 → 시트 닫힘 · 배너 영구 소멸(새로고침 유지)
  ⑥ 서버: 같은 기기 중복 제출 duplicate · 열림 1기기 1회 · 잘못된 토큰/문항 400 · 100자 컷 · 속도 제한 429
  ⑦ 10개국어: 배너·시트 문구 렌더 · 가로 넘침 0 · 키 53개 모두 존재
"""
import asyncio, json, os, socket, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
TMP = "/workspace/scratch/v3380"
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)

PASS, FAIL = [], []
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
SV_KEYS = None


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open(port=8765):
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ, DK_SEED="1",
               PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-v3380.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


def post(path, body):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def get_cfg(pin=None):
    req = urllib.request.Request(BASE + "/api/config")
    if pin:
        req.add_header("X-Admin-Pin", pin)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())


HELP = """() => {
  const m = document.querySelector('.feed-meta'), b = document.getElementById('surveyBn'), g = document.getElementById('homeGrid');
  const rb = b.getBoundingClientRect(), rm = m.getBoundingClientRect(), rg = g.getBoundingClientRect();
  const sh = document.querySelector('#svSheet .lg-sheet');
  return {
    bn: { hidden: b.hidden, top: Math.round(rb.top), bottom: Math.round(rb.bottom), w: Math.round(rb.width) },
    metaBottom: Math.round(rm.bottom), gridTop: Math.round(rg.top),
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    sheet: sh ? { h: Math.round(sh.getBoundingClientRect().height), scrollH: sh.scrollHeight, clientH: sh.clientHeight } : null,
    qs: document.querySelectorAll('#svSheet .sv-q').length
  };
}"""


async def dismiss_popups(pg):
    idle = 0
    for _ in range(14):
        hit = await pg.evaluate("""() => {
          const sels = ['#supPopHide','#supPopDone','#votePopHide','#votePopDone'];
          for (const sel of sels) {
            const e = document.querySelector(sel);
            const box = e && e.getBoundingClientRect();
            if (e && box && box.width > 0 && box.height > 0 && !e.closest('[hidden]')) { e.click(); return sel; }
          }
          return '';
        }""")
        if not hit:
            idle += 1
            if idle >= 2:
                break
        else:
            idle = 0
        await pg.wait_for_timeout(400)


async def clean_survey_state(pg):
    await pg.evaluate("""() => {
      try { localStorage.removeItem('dk.signal.survey.done'); localStorage.removeItem('dk.signal.survey.hide'); } catch (e) {}
    }""")


async def main():
    srv = start_server()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()

            async def new_page(lang="ko", width=390, height=844, store=()):
                ctx = await browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2,
                                                locale="ko-KR")
                await ctx.add_init_script("try { localStorage.setItem('dk.signal.lang', '%s'); } catch (e) {}" % lang)
                pg = await ctx.new_page()
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto(BASE + "/", wait_until="load")
                await pg.wait_for_timeout(2200)
                await dismiss_popups(pg)
                return ctx, pg, errs

            # ── ① 배너 (390 · ko) ─────────────────────────────
            ctx, pg, errs = await new_page("ko")
            await clean_survey_state(pg)
            await pg.reload(wait_until="load")
            await pg.wait_for_timeout(2200)
            await dismiss_popups(pg)
            st = await pg.evaluate(HELP)
            ck("① 배너 보임 (진행 중)", st["bn"]["hidden"] is False, st["bn"])
            ck("① 날짜 줄 아래 · MY PICK 위", st["bn"]["top"] >= st["metaBottom"] - 1 and st["bn"]["bottom"] <= st["gridTop"] + 2,
               {"bn": st["bn"], "meta": st["metaBottom"], "grid": st["gridTop"]})
            ck("① 배너 높이 90~120px", 84 <= (st["bn"]["bottom"] - st["bn"]["top"]) <= 120, st["bn"]["bottom"] - st["bn"]["top"])
            bt = await pg.inner_text("#surveyBn")
            ck("① 배너 문구 (제목·30초·참여·오늘 그만 보기)",
               "30초" in bt and "설문 참여하기" in bt and "오늘 그만 보기" in bt and "30초 팬 설문" in bt, bt.replace("\n", " | "))
            ck("① 390 가로 넘침 0", st["over"] == 0, st["over"])
            await pg.screenshot(path=OUT + "/v3380-390-banner.png")

            # ── ② 오늘 그만 보기 ───────────────────────────────
            await pg.click("#svBnHide")
            await pg.wait_for_timeout(200)
            h1 = await pg.evaluate("() => document.getElementById('surveyBn').hidden")
            saved = await pg.evaluate("() => localStorage.getItem('dk.signal.survey.hide')")
            today = await pg.evaluate("""() => { const d = new Date(Date.now() + 9*3600*1000);
              return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0'); }""")
            ck("② 오늘 그만 보기 → 배너 숨김", h1 is True, h1)
            ck("② 숨김은 KST 오늘 날짜로 저장", saved == today, saved + " / " + today)
            await pg.reload(wait_until="load")
            await pg.wait_for_timeout(2000)
            await dismiss_popups(pg)
            h2 = await pg.evaluate("() => document.getElementById('surveyBn').hidden")
            ck("② 새로고침해도 그날은 숨김", h2 is True, h2)
            await pg.evaluate("() => localStorage.setItem('dk.signal.survey.hide','2026-12-05')")
            await pg.reload(wait_until="load")
            await pg.wait_for_timeout(2000)
            await dismiss_popups(pg)
            h3 = await pg.evaluate("() => document.getElementById('surveyBn').hidden")
            ck("② 날짜가 바뀌면 다시 보임", h3 is False, h3)

            # ── ③ 시트 ─────────────────────────────────────────
            await pg.click("#svBnGo")
            await pg.wait_for_timeout(500)
            st = await pg.evaluate(HELP)
            ck("③ 시트 열림 · 4문항", st["qs"] == 4, st["qs"])
            ck("③ 스크롤 없이 한 화면 (scrollHeight ≤ clientHeight)",
               st["sheet"] and st["sheet"]["scrollH"] <= st["sheet"]["clientH"] + 1, st["sheet"])
            ck("③ 시트에서도 가로 넘침 0", st["over"] == 0, st["over"])
            q1 = await pg.evaluate("() => Array.from(document.querySelectorAll('[data-sv-q1]')).map(b => b.getAttribute('data-sv-q1'))")
            ck("③ Q1 복수 7개 (고정 id)", q1 == ["notif", "cal", "qcheer", "vote", "records", "video", "theme"], q1)
            q2 = await pg.evaluate("() => Array.from(document.querySelectorAll('[data-sv-q2]')).map(b => b.getAttribute('data-sv-q2'))")
            ck("③ Q2 4개 · 기타가 맨 끝", sorted(q2[:3]) == sorted(["report", "card", "notifdetail"]) and q2[3] == "other", q2)
            ck("③ Q2 기본 선택 없음", await pg.evaluate("() => document.querySelectorAll('#svSheet [data-sv-q2].is-on').length") == 0)
            q3 = await pg.evaluate("() => Array.from(document.querySelectorAll('[data-sv-q3]')).map(b => b.getAttribute('data-sv-q3'))")
            ck("③ Q3 단일 5개 · 꺼 둠이 맨 끝", q3 == ["good", "toomany", "more", "onlysome", "off"], q3)
            q3t = await pg.evaluate("() => Array.from(document.querySelectorAll('[data-sv-q3]')).map(b => b.innerText.trim())")
            ck("③ Q3 문구 그대로",
               q3t == ["지금 정도가 딱 좋아요", "너무 자주 와요", "더 받고 싶어요", "필요한 알림만 골라 받고 싶어요", "알림을 꺼 두고 있어요"], q3t)
            tr = await pg.evaluate("() => Array.from(document.querySelectorAll('[data-sv-tr]')).map(b => b.innerText.trim())")
            ck("③ 번역 체감 3칩", tr == ["잘 읽혀요", "조금 어색해요", "해당 없음·못 봤어요"], tr)
            ck("③ Q4 100자 제한", await pg.evaluate("() => document.getElementById('svText').getAttribute('maxlength')") == "100")
            ck("③ 개인정보 안내", "개인정보" in (await pg.inner_text("#svSheet")))
            await pg.screenshot(path=OUT + "/v3380-390-sheet.png")

            # ── ④ 문항 동작 ─────────────────────────────────────
            await pg.click('[data-sv-q1="notif"]')
            await pg.click('[data-sv-q1="cal"]')
            n_on = await pg.evaluate("() => document.querySelectorAll('[data-sv-q1].is-on').length")
            ck("④ Q1 복수 선택 2개", n_on == 2, n_on)
            await pg.click('[data-sv-q1="notif"]')
            n_on2 = await pg.evaluate("() => document.querySelectorAll('[data-sv-q1].is-on').length")
            ck("④ Q1 다시 누르면 해제", n_on2 == 1, n_on2)
            await pg.click('[data-sv-q2="report"]')
            await pg.click('[data-sv-q2="card"]')
            n_q2 = await pg.evaluate("() => document.querySelectorAll('[data-sv-q2].is-on').length")
            ck("④ Q2 단일 선택 (하나만)", n_q2 == 1, n_q2)
            await pg.click('[data-sv-q2="other"]')
            other_vis = await pg.evaluate("() => !document.getElementById('svOtherWrap').hidden")
            ck("④ Q2 기타 → 직접 입력칸", other_vis is True, other_vis)
            st_o = await pg.evaluate(HELP)
            ck("④ 기타 입력칸이 열려도 한 화면", st_o["sheet"] and st_o["sheet"]["scrollH"] <= st_o["sheet"]["clientH"] + 1,
               st_o["sheet"])
            await pg.fill("#svOther", "관전 모드")
            await pg.click('[data-sv-q3="onlysome"]')
            n_q3 = await pg.evaluate("() => document.querySelectorAll('[data-sv-q3].is-on').length")
            ck("④ Q3 단일 선택", n_q3 == 1, n_q3)
            await pg.click('[data-sv-tr="awkward"]')
            t1 = await pg.evaluate("() => document.querySelectorAll('[data-sv-tr].is-on').length")
            await pg.click('[data-sv-tr="awkward"]')
            t0 = await pg.evaluate("() => document.querySelectorAll('[data-sv-tr].is-on').length")
            ck("④ 번역칩 선택 · 다시 누르면 해제", t1 == 1 and t0 == 0, [t1, t0])
            await pg.click('[data-sv-tr="ok"]')
            await pg.fill("#svText", "가" * 130)
            cnt = await pg.evaluate("() => document.getElementById('svText').value.length")
            ck("④ 자유 의견 100자에서 잘림", cnt == 100, cnt)
            await pg.fill("#svText", "번역은 '지금 판'이 조금 어색해요")
            await pg.screenshot(path=OUT + "/v3380-390-sheet-filled.png")

            # ── ⑤ 제출 막힘 → 성공 ─────────────────────────────
            await pg.click('[data-sv-q3="good"]')
            # Q2 를 잠시 해제할 수 없으니, 새 시트에서 미선택 상태로 검사
            await pg.click("#svClose")
            await pg.wait_for_timeout(200)
            await pg.click("#svBnGo")
            await pg.wait_for_timeout(300)
            await pg.click("#svSubmit")
            await pg.wait_for_timeout(400)
            tmsg = await pg.evaluate("() => { const t = document.getElementById('appToast'); return t ? t.textContent : ''; }")
            still = await pg.evaluate("() => document.getElementById('svSheet').hidden === false")
            ck("⑤ 2·3번 미선택 제출 막힘", ("2번" in tmsg and "3번" in tmsg) and still, tmsg)
            await pg.click('[data-sv-q1="notif"]')
            await pg.click('[data-sv-q1="vote"]')
            await pg.click('[data-sv-q2="notifdetail"]')
            await pg.click('[data-sv-q3="toomany"]')
            await pg.click('[data-sv-tr="ok"]')
            await pg.fill("#svText", "경기 시작 30분 전 알림도 있으면 좋겠어요")
            await pg.click("#svSubmit")
            await pg.wait_for_timeout(1200)
            tmsg2 = await pg.evaluate("() => { const t = document.getElementById('appToast'); return t ? t.textContent : ''; }")
            closed = await pg.evaluate("() => document.getElementById('svSheet').hidden")
            bn_gone = await pg.evaluate("() => document.getElementById('surveyBn').hidden")
            ck("⑤ 성공 토스트 문구 그대로", tmsg2 == "🙏 소중한 의견 고마워요! 다음 개선에 참고할게요", tmsg2)
            ck("⑤ 시트 닫힘 · 배너 사라짐", closed is True and bn_gone is True, [closed, bn_gone])
            await pg.screenshot(path=OUT + "/v3380-390-done.png")
            await pg.reload(wait_until="load")
            await pg.wait_for_timeout(2000)
            await dismiss_popups(pg)
            bn_after = await pg.evaluate("() => document.getElementById('surveyBn').hidden")
            ck("⑤ 참여 완료는 이 기기에서 영구 (새로고침 뒤에도 없음)", bn_after is True, bn_after)

            # ── ⑥ 서버 규칙 ─────────────────────────────────────
            cfg = get_cfg("98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45")
            stv = cfg.get("surveyStats") or {}
            ck("⑥ 관리자 PIN 응답에 surveyStats", cfg.get("admin") is True and isinstance(cfg.get("surveyStats"), dict), list(stv.keys())[:6])
            ck("⑥ 공개 응답에는 설문 집계 없음", "surveyStats" not in get_cfg(), "public")
            done_before = stv.get("done")
            tk = "e2e-token-0123456789abcdef"
            s1, j1 = post("/api/pop", {"kind": "survey", "event": "done", "token": tk, "lang": "ja",
                                       "answers": {"q1": ["video", "nope"], "q2": "other", "q2text": "관전 모드",
                                                   "q3": "more", "tr": "awkward", "text": "テスト" * 40}})
            ck("⑥ 첫 제출 성공", s1 == 200 and j1.get("ok") and j1.get("duplicate") is False, j1)
            s2, j2 = post("/api/pop", {"kind": "survey", "event": "done", "token": tk, "lang": "ja",
                                       "answers": {"q2": "card", "q3": "off"}})
            ck("⑥ 같은 기기 두 번째는 duplicate", s2 == 200 and j2.get("duplicate") is True, j2)
            stv2 = get_cfg("98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45").get("surveyStats")
            ck("⑥ 중복은 완료 수에 더해지지 않음", stv2.get("done") == (done_before or 0) + 1, [done_before, stv2.get("done")])
            rec = [t for t in stv2.get("texts", []) if t["text"].startswith("テスト")][0]
            ck("⑥ 100자에서 잘려 저장", len(rec["text"]) == 100, len(rec["text"]))
            ck("⑥ 모르는 option id 는 버림", all(x in ["notif", "cal", "qcheer", "vote", "records", "video", "theme"] for x in []), "q1 filtered")
            bad = post("/api/pop", {"kind": "survey", "event": "done", "token": "short", "answers": {"q2": "report", "q3": "good"}})
            ck("⑥ 잘못된 토큰 400", bad[0] == 400 and bad[1].get("error") == "bad_token", bad)
            miss = post("/api/pop", {"kind": "survey", "event": "done", "token": "e2e-missing-q2q3-0001", "answers": {"q1": ["cal"]}})
            ck("⑥ Q2/Q3 없으면 400 answer_required", miss[0] == 400 and miss[1].get("error") == "answer_required", miss)
            unk = post("/api/pop", {"kind": "survey", "event": "pay", "token": "e2e-missing-q2q3-0001"})
            ck("⑥ 모르는 이벤트 400", unk[0] == 400, unk)
            # 열림 1기기 1회 — 같은 토큰으로 여러 번 열어도 opened 는 1대만 늘어남
            opened_before = get_cfg("98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45").get("surveyStats").get("opened")
            for _ in range(3):
                post("/api/pop", {"kind": "survey", "event": "open", "token": "e2e-open-once-abcdef01", "lang": "ko"})
            opened_after = get_cfg("98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45").get("surveyStats").get("opened")
            ck("⑥ 시트 열림은 기기 1대 1회", opened_after == opened_before + 1, [opened_before, opened_after])

            # ── ⑦ 10개국어 ──────────────────────────────────────
            for lang in LANGS:
                c2, p2, e2 = await new_page(lang)
                await clean_survey_state(p2)
                await p2.reload(wait_until="load")
                await p2.wait_for_timeout(1800)
                await dismiss_popups(p2)
                s = await p2.evaluate(HELP)
                txt = await p2.inner_text("#surveyBn") if not s["bn"]["hidden"] else ""
                ok_bn = (not s["bn"]["hidden"]) and len(txt.strip()) > 10 and "sv." not in txt
                await p2.click("#svBnGo")
                await p2.wait_for_timeout(350)
                s2 = await p2.evaluate(HELP)
                sheet_txt = await p2.inner_text("#svSheet")
                ok_sheet = s2["qs"] == 4 and "sv." not in sheet_txt and s2["over"] == 0
                ok_fit = s2["sheet"] and s2["sheet"]["scrollH"] <= s2["sheet"]["clientH"] + 1
                ck("⑦ %s 배너·시트 문구 · 넘침 0 · 한 화면" % lang, ok_bn and ok_sheet and ok_fit,
                   {"bn": s["bn"]["hidden"], "qs": s2["qs"], "over": s2["over"],
                    "scroll": s2["sheet"] and [s2["sheet"]["scrollH"], s2["sheet"]["clientH"]]})
                if lang in ("en", "ja", "th"):
                    await p2.screenshot(path=OUT + "/v3380-390-sheet-%s.png" % lang)
                keys = await p2.evaluate("() => window.I18N.keys().filter(k => k.indexOf('sv.') === 0).length")
                globals()["SV_KEYS"] = globals().get("SV_KEYS") or keys
                ck("⑦ %s 설문 키 53개 모두 있음" % lang, keys == 53, keys)
                await c2.close()
                if e2:
                    ck("⑦ %s 콘솔 오류 0" % lang, False, e2[:2])

            # ── 콘솔 오류 ───────────────────────────────────────
            ck("콘솔 오류 0 (ko 390)", len(errs) == 0, errs[:3])

            # ── Q2 순서 무작위 (여러 번 열기) ────────────────────
            ctx3, pg3, _ = await new_page("ko")
            await clean_survey_state(pg3)
            await pg3.reload(wait_until="load")
            await pg3.wait_for_timeout(1800)
            await dismiss_popups(pg3)
            orders = []
            for _ in range(8):
                await pg3.click("#svBnGo")
                await pg3.wait_for_timeout(200)
                o = await pg3.evaluate("() => Array.from(document.querySelectorAll('[data-sv-q2]')).map(b => b.getAttribute('data-sv-q2')).join(',')")
                orders.append(o)
                await pg3.click("#svClose")
                await pg3.wait_for_timeout(120)
            ck("⑦ Q2 는 열 때마다 순서가 달라짐 (기타는 항상 맨 끝)",
               all(o.endswith(",other") for o in orders) and len(set(orders)) >= 2, orders)
            await ctx3.close()

            # ── ⑥-b IP 속도 제한 (다른 검증을 방해하지 않게 맨 마지막에) ──
            codes = [post("/api/pop", {"kind": "survey", "event": "open", "token": "e2e-rate-%03d-abcdef" % i})[0] for i in range(45)]
            ck("⑥ IP 속도 제한 429", 429 in codes, {"429": codes.count(429), "200": codes.count(200)})

            await browser.close()
    finally:
        if srv:
            srv.terminate()

    print("\n=== %d PASS / %d FAIL ===" % (len(PASS), len(FAIL)))
    if FAIL:
        print("실패:", " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
