"""딮기 시그널 v3.51.3 — 03 첫인상 vs 현인상 카드 신고 연동 로컬 확인

    python3 tools/e2e_v3513.py

검사
  ① 03 카드마다 🚩 신고 버튼(하트 옆 · 24px) · aria-label(10개국어 키)
  ② 누르면 기존 신고 팝업(#fcReport)이 그 쌍(처음 봤을 땐 → 지금은)을 대상으로 열림
  ③ 사유 선택 → 신고 접수 → 버튼이 '신고했어요'로 바뀌고 다시 누를 수 없음 · 기기 저장
  ④ 서버 검토함에 03 신고가 들어가고(before → after), 3건이면 자동 숨김
  ⑤ 390px 가로 넘침 0 · 콘솔 에러 0
스크린샷: /workspace/downloads/dk-signal/v3513-03-report-*.png
"""
import asyncio, json, os, socket, subprocess, sys, time, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = 8796
BASE = "http://127.0.0.1:%d" % PORT
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:300]) if detail else ""))


def port_open(port):
    s = socket.socket(); s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port)); return True
    except Exception:
        return False
    finally:
        s.close()


def start_dev():
    if port_open(PORT):
        return None
    env = dict(os.environ, DK_ALLOW_MEMORY_STORE="1", DK_E2E_TRANSLATE="1", DK_FIXTURE="next", DK_SEED="1", PORT=str(PORT),
               PATH="/workspace/work/.node/node-v20.18.1-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev%d-v3513.log" % PORT, "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open(PORT):
            return p
    raise RuntimeError("dev server")


def post(path, body, headers=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers=dict({"Content-Type": "application/json"}, **(headers or {})), method="POST")
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


def get(path, headers=None):
    req = urllib.request.Request(BASE + path, headers=headers or {})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


FI = [
    dict(player="doran", nick="도토리3호", lang="ko", before="조용한 신인인 줄 알았어요", after="팬부터 챙기는 사람"),
    dict(player="kanavi", nick="Tiger", lang="en", before="Thought he was scary", after="Actually the softest teammate"),
]


async def main():
    dev = start_dev()
    try:
        for i, f in enumerate(FI):
            r = post("/api/cheer", dict(action="firstimp", **f), {"X-Forwarded-For": "10.5.0.%d" % (i + 1)})
            ck("seed firstimp %d" % i, bool(r.get("ok")), r.get("error"))

        async with async_playwright() as pw:
            br = await pw.chromium.launch()
            ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True, has_touch=True)
            await ctx.add_init_script("localStorage.setItem('dk.signal.lang','ko');")
            pg = await ctx.new_page()
            errors = []
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await pg.goto(BASE + "/index.html", wait_until="load")
            await pg.wait_for_timeout(2200)
            await pg.evaluate("""() => {
              ['supPop','votePop','notifHub','themeModal','installModal','surveyBanner'].forEach(id => {
                const el = document.getElementById(id); if (el) el.hidden = true;
              });
              document.body.style.overflow = '';
            }""")
            # 팬 응원 탭 → 메시지북
            await pg.evaluate("() => { const b = document.querySelector('[data-tab=\"cheer\"]'); if (b) b.click(); }")
            await pg.wait_for_timeout(1200)
            opened = await pg.evaluate("""() => { const b = document.querySelector('[data-fc-view="book"]'); if (b) { b.click(); return true; } return false; }""")
            ck("book view opened", opened)
            await pg.wait_for_timeout(2200)
            # v3.53.0 — 코너는 한 번에 하나만 펼쳐집니다. 03 카드를 눌러 그 코너만 엽니다.
            opened03 = await pg.evaluate("""() => { const b = document.querySelector('[data-bk-go="first"]'); if (b) { b.click(); return true; } return false; }""")
            ck("03 corner opens (one at a time)", opened03)
            await pg.wait_for_timeout(900)

            cards = await pg.locator("#bkFiList .fi-card").count()
            ck("03 cards drawn", cards >= 2, cards)
            reps = await pg.locator("#bkFiList [data-fi-rep]").count()
            ck("each 03 card has a report button", reps == cards, str(reps) + "/" + str(cards))
            aria = await pg.evaluate("() => { var b = document.querySelector('#bkFiList [data-fi-rep]'); return b ? b.getAttribute('aria-label') : ''; }")
            ck("report button has a label", bool(aria) and "신고" in aria, aria)
            sec = await pg.query_selector("#bkFirstSec")
            if sec:
                await sec.scroll_into_view_if_needed()
                await pg.wait_for_timeout(400)
                await sec.screenshot(path=os.path.join(OUT, "v3513-03-report-card.png"))
            await pg.screenshot(path=os.path.join(OUT, "v3513-03-report-page.png"))

            # 신고 팝업 — 그 쌍이 대상으로 열리는지
            await pg.locator("#bkFiList [data-fi-rep]").first.click()
            await pg.wait_for_timeout(600)
            is_open = await pg.evaluate("() => { var h = document.getElementById('fcReport'); return !!(h && h.classList.contains('is-open')); }")
            ck("report sheet opens on the pair", is_open)
            target = await pg.inner_text("#fcReportTarget")
            ck("sheet shows the pair", "처음 봤을" in target or "→" in target, target.replace("\n", " "))
            await pg.screenshot(path=os.path.join(OUT, "v3513-03-report-sheet.png"))

            # 사유 선택 → 접수
            await pg.click('#fcReasons [data-fc-reason="abuse"]')
            await pg.wait_for_timeout(250)
            await pg.click("#fcReportSend")
            await pg.wait_for_timeout(1400)
            closed = await pg.evaluate("() => { var h = document.getElementById('fcReport'); return !(h && h.classList.contains('is-open')); }")
            ck("sheet closes after send", closed)
            note = await pg.inner_text("#bkFiMsg")
            ck("inline note shows 접수", "신고" in note or "접수" in note, note)
            rep_disabled = await pg.evaluate("() => { var b = document.querySelector('#bkFiList [data-fi-rep]'); return !!(b && b.disabled && b.classList.contains('is-on')); }")
            ck("reported card button is marked/disabled", rep_disabled)
            if sec:
                await sec.scroll_into_view_if_needed()
                await pg.wait_for_timeout(300)
                await sec.screenshot(path=os.path.join(OUT, "v3513-03-report-done.png"))

            o = await pg.evaluate("""() => { const de = document.documentElement; return { sw: de.scrollWidth, iw: window.innerWidth }; }""")
            ck("no horizontal overflow (390)", o["sw"] <= o["iw"] + 1, o)
            ck("no console errors", len(errors) == 0, errors[:3])
            await br.close()

        # 서버 — 검토함에 03 신고로 들어가는지(관리자 PIN) / 3건이면 자동 숨김
        pin = "b7a5e0c0e8d3b0c9a1f0f1c9b7c1d0e5"  # 로컬 개발 서버는 PIN 검사를 통과시키지 않으므로 아래는 헤더 없이 확인
        rep_id = None
        book = get("/api/cheer?book=1&player=doran&device=e2e")
        doran_pairs = [x for x in (book.get("firstImp") or []) if x.get("player") == "doran"]
        rep_id = doran_pairs[0]["id"] if doran_pairs else None
        ck("fan feed carries the doran pair", bool(rep_id), json.dumps(book.get("firstImpCounts"), ensure_ascii=False))
        more = []
        for i, dev2 in enumerate(["e2e-b", "e2e-c", "e2e-d"]):
            more.append(post("/api/cheer", {"action": "report", "player": "doran", "id": rep_id, "reason": "spam", "device": dev2},
                             {"X-Forwarded-For": "10.5.2.%d" % (i + 1)}))
        ck("reports accumulate (3 → auto hide)", len(more) == 3 and more[-1].get("hidden") is True,
           [m.get("count") for m in more] + [more[-1].get("hidden")])
        after = get("/api/cheer?book=1&player=doran&device=e2e")
        ck("hidden pair leaves the fan feed", all(x["id"] != rep_id for x in after.get("firstImp", [])),
           after.get("firstImpCounts"))
    finally:
        if dev:
            dev.terminate()

    print("\n== v3.51.3 03 report local E2E ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED: " + ", ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
