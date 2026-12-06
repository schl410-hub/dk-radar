"""v3.35.0 라이브 검증 (읽기 전용!) — 문구 '누르면 바로 참여돼요' · 홈 바로쓰기 시트 · 관리자 v2.8 메시지북.

    cd work/dk-radar && python3 tools/verify_v3350_live.py

프로덕션 Redis 에 쓰는 요청은 보내지 않습니다 (칩 원탭·글 등록 안 함 · 시트만 열고 닫음).
"""
import asyncio, json, os
from playwright.async_api import async_playwright

APP = "https://dk-signal.vercel.app"
ADMIN = "https://dk-signal-admin.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


HIDE = """() => {
  const d = new Date(Date.now() + 9*3600*1000);
  const t = d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2);
  try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t);
        sessionStorage.setItem('dk.signal.onboard','1'); } catch(e) {}
  document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e => { if (e) e.style.display='none'; });
}"""


async def main():
    res = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # ---------- 앱 (390) ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(APP, wait_until="networkidle", timeout=90000)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(1200)
        await pg.evaluate(HIDE)

        # 홈: MY PICK 아래 오늘의 질문 배너
        await pg.wait_for_selector("#cheerBn:not([hidden])", timeout=30000)
        await pg.wait_for_selector("#cheerBn .cb-qno", timeout=30000)
        await pg.wait_for_timeout(1500)
        bn = await pg.evaluate("""() => {
          const el = document.getElementById('cheerBn');
          const qno = el.querySelector('.cb-qno');
          const chips = [...el.querySelectorAll('.cb-chip')].map(c => c.textContent.trim().replace(/\\s+/g,' '));
          const r = el.getBoundingClientRect();
          window.scrollTo(0, Math.max(0, r.top + scrollY - 120));
          return { qno: qno ? qno.textContent.trim() : null, chips, h: Math.round(r.height),
                   over: el.scrollWidth > el.clientWidth + 1 };
        }""")
        res["banner"] = bn
        ck("홈 배너 오늘의 질문 줄", bool(bn["qno"] and "Q" in bn["qno"]), bn["qno"])
        ck("홈 배너 칩 3개 미리보기", len(bn["chips"]) >= 3, bn["chips"])
        await pg.wait_for_timeout(600)

        # 바로쓰기 시트 열기 (쓰기 없음 — 열림 상태만)
        await pg.click("#cheerBn [data-cheer-sheet]")
        await pg.wait_for_selector("#fcSheet[aria-hidden='false']", timeout=15000)
        await pg.wait_for_timeout(900)
        sh = await pg.evaluate("""() => {
          const root = document.getElementById('fcSheet');
          const panel = root.querySelector('.fcs-panel');
          const pr = panel.getBoundingClientRect();
          const ta = document.getElementById('fcSheetText');
          const send = document.getElementById('fcSheetSend');
          const sr = send.getBoundingClientRect();
          return {
            open: root.getAttribute('aria-hidden') === 'false',
            q: (document.getElementById('fcsQText')||{}).textContent || '',
            chips: [...root.querySelectorAll('.fcs-chip')].length,
            panelH: Math.round(pr.height), panelBottom: Math.round(pr.bottom), vh: window.innerHeight,
            fs: ta ? getComputedStyle(ta).fontSize : null,
            sendBottom: Math.round(sr.bottom), sendVisible: sr.bottom <= window.innerHeight + 1 && sr.height > 0
          };
        }""")
        res["sheet"] = sh
        ck("바로쓰기 시트 열림", sh["open"])
        ck("시트 질문 + 칩 4개(기타 포함)", bool(sh["q"].startswith("Q.")) and sh["chips"] == 4, {"q": sh["q"][:40], "chips": sh["chips"]})
        ck("시트 100dvh · 하단 버튼 화면 안", sh["panelBottom"] <= sh["vh"] + 1 and sh["sendVisible"], {k: sh[k] for k in ("panelH","panelBottom","vh","sendBottom")})
        ck("입력창 16px (iOS 확대 방지)", sh["fs"] == "16px", sh["fs"])
        await pg.screenshot(path=f"{OUT}/live-v3350-home-popup-390.png")
        await pg.click("#fcSheetX")
        await pg.wait_for_timeout(600)
        closed = await pg.evaluate("() => document.getElementById('fcSheet').getAttribute('aria-hidden')")
        ck("시트 X 닫힘 (글 없음 → 확인 없이)", closed == "true", closed)

        # 기록실 > 팬 응원: 질문 카드 하단 문구
        await pg.click('[data-tab="records"]')
        await pg.wait_for_timeout(800)
        await pg.click('[data-rec-view="cheer"]')
        await pg.wait_for_timeout(1800)
        await pg.wait_for_selector("#fcQNote", timeout=20000)
        await pg.wait_for_timeout(1200)
        note = await pg.evaluate("""() => {
          const el = document.getElementById('fcQNote');
          const chips = [...document.querySelectorAll('#fcQHints .q-chip')].map(c => c.textContent.trim().replace(/\\s+/g,' '));
          const r = el.getBoundingClientRect();
          window.scrollTo(0, Math.max(0, r.top + scrollY - 320));
          return { note: el.textContent.trim(), chips };
        }""")
        res["cheer"] = note
        ck("기록실 질문 카드 문구 = 누르면 바로 참여돼요", "누르면 바로 참여돼요" in note["note"], note["note"])
        ck("옛 문구 '첫 문장' 없음", "첫 문장" not in note["note"])
        ck("기록실 칩 3개", len(note["chips"]) == 3, note["chips"])
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{OUT}/live-v3350-cheer-390.png")

        # 넘침 · 콘솔
        ov = await pg.evaluate("() => ({ docW: document.documentElement.scrollWidth, winW: window.innerWidth })")
        ck("390 넘침 0", ov["docW"] <= ov["winW"] + 1, ov)
        res["console_errors"] = errs
        ck("앱 콘솔·페이지 오류 0", len(errs) == 0, errs[:3])
        await ctx.close()

        # ---------- 관리자 (1280) ----------
        ctx = await b.new_context(viewport={"width": 1280, "height": 1100}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        aerr = []
        pg.on("console", lambda m: aerr.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: aerr.append(str(e)[:200]))
        await pg.goto(ADMIN, wait_until="networkidle", timeout=90000)
        for k in ["1", "2", "1", "5"]:
            await pg.click(f'.key[data-key="{k}"]')
            await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(2600)
        ver = await pg.evaluate("() => (document.querySelector('.top small, .brand small') || {}).textContent || document.title")
        await pg.click("#tab-cheer")
        await pg.wait_for_timeout(3000)
        book = await pg.evaluate("""() => {
          const el = document.getElementById('bookTitle');
          if (!el) return null;
          const card = el.closest('section') || el;
          window.scrollTo(0, Math.max(0, card.getBoundingClientRect().top + scrollY - 96));
          const cnt = document.getElementById('bookCount');
          const rows = [...document.querySelectorAll('#bookPreview .mb-row, #bookPreview .bp-row, #bookPreview li')].length;
          const hist = (document.getElementById('bookHistory')||{}).textContent || '';
          return { title: el.textContent.trim(), count: (cnt||{}).textContent || '', rows, hist: hist.trim().slice(0,120),
                   tag: (document.getElementById('bookTag')||{}).textContent || '' };
        }""")
        res["admin"] = {"ver": ver, "book": book}
        ck("관리자 v2.8 표기", "v2.8" in (ver or "") or "v2.8" in await pg.title(), {"ver": ver, "title": await pg.title()})
        ck("메시지북 내보내기 화면", bool(book) and "응원 메시지" in book["title"], book)
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f"{OUT}/live-admin-v28-book.png")
        ck("관리자 콘솔 오류 0", len(aerr) == 0, aerr[:3])
        await ctx.close()
        await b.close()

    print(json.dumps(res, ensure_ascii=False, indent=1)[:2000])
    print("\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED:", FAIL)


asyncio.run(main())
