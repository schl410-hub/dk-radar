"""딮기 시그널 v3.36.0 로컬 E2E — 홈 오늘의 질문 강조 박스 3단 · 선택 전 안내 · 매일 0시 · FAN CHEER 번역 줄.

    cd work/dk-radar && DK_SEED=1 DK_E2E_TRANSLATE=1 node tools/dev_server.js    # 8765 (메모리 저장소)
    python3 tools/e2e_v3360.py

검증: ① 미참여 안내(11px) ② 칩 선택 직후 강조 박스(14px 제목·12px 설명·민트 버튼·💌 줄 숨김)
      ③ 새로고침(재방문) 얇은 한 줄 ④ 글 등록 완료(기기 기록) → 새로고침에도 유지
      · Qn/50 옆 '· 매일 0시' · 번역 줄(🌐 번역 · 기계번역) 실제 렌더 · 같은 언어면 줄 없음
      · 390 / 1280 넘침 0 · 콘솔 오류 0 · 10개국어 신규 9키
"""
import asyncio, json, os, re, urllib.request
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
TMP = "/workspace/scratch/v3360"
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
PASS, FAIL = [], []

NEW_KEYS = ["fc.qFreq", "fc.qHint", "fc.qpTitle", "fc.qpDesc", "fc.qpGo", "fc.qDone", "fc.qDoneAll", "fc.trLabel", "fc.trAuto"]
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]


def count_of(text):
    m = re.search(r"(\d+)\s*$", str(text).replace("\n", " "))
    return int(m.group(1)) if m else None


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def api(path, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + "/api/cheer" + path, data=data,
                                 headers={"Content-Type": "application/json", **(headers or {})},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def seed():
    items = [
        {"player": "doran", "nick": "", "lang": "en", "date": "2026-12-06", "time": "12:00:00", "chip": 1,
         "text": "Doran, I just hope you take care of yourself and keep smiling in every game.",
         "consent": True, "noticeVersion": "v3.35", "dev": "seed-en-1"},
    ]
    req = urllib.request.Request(BASE + "/__seed", data=json.dumps({"items": items}).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    out = json.loads(urllib.request.urlopen(req, timeout=20).read())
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


async def overflow(pg, label):
    res = await pg.evaluate("""() => {
      const el = document.getElementById('cheerBn');
      const card = el && el.querySelector('.cb-card');
      const over = [];
      document.querySelectorAll('#cheerBn, #cheerBn .cb-card, #cheerBn .cb-q, #cheerBn .cb-qp, #cheerBn .cb-tl').forEach(e => {
        if (!e || e.offsetParent === null) return;
        if (e.scrollWidth > e.clientWidth + 1) over.push((e.className || e.id) + ':' + e.scrollWidth + '>' + e.clientWidth);
      });
      return { docW: document.documentElement.scrollWidth, winW: window.innerWidth,
               cardH: card ? Math.round(card.getBoundingClientRect().height) : null, over };
    }""")
    ck("%s 넘침 0" % label, res["docW"] <= res["winW"] + 1 and not res["over"], json.dumps(res, ensure_ascii=False))
    return res


async def shot(pg, name):
    await pg.evaluate("() => { const e = document.getElementById('cheerBn'); if (e) { e.scrollIntoView({block:'center'}); } }")
    await pg.wait_for_timeout(450)
    await pg.screenshot(path=os.path.join(OUT, name))


async def banner(pg):
    return await pg.evaluate("""() => {
      const el = document.getElementById('cheerBn');
      if (!el) return null;
      const q = s => el.querySelector(s);
      const cs = s => { const n = q(s); return n ? getComputedStyle(n) : null; };
      const t = s => { const n = q(s); return n ? n.textContent.replace(/\\s+/g, ' ').trim() : null; };
      const book = q('.cb-book');
      return {
        hidden: el.hidden,
        qno: t('.cb-qno'), qfreq: t('.cb-qfreq'),
        hint: t('.cb-qhint'), hintFs: cs('.cb-qhint') ? cs('.cb-qhint').fontSize : null,
        box: !!q('.cb-qp'), boxT: t('.qp-t'), boxTFs: cs('.qp-t') ? cs('.qp-t').fontSize : null,
        boxD: t('.qp-d'), boxDFs: cs('.qp-d') ? cs('.qp-d').fontSize : null,
        boxGo: t('.qp-go'), boxGoBg: cs('.qp-go') ? cs('.qp-go').backgroundImage.slice(0, 40) : null,
        boxName: q('.qp-t b') ? q('.qp-t b').textContent.trim() : null,
        done: !!q('.cb-qdone'), doneT: t('.cb-qdone'),
        doneFs: cs('.cb-qdone') ? cs('.cb-qdone').fontSize : null,
        doneAll: !!q('.cb-qdone.is-done'), doneGo: !!q('.qd-go'),
        bookVisible: !!(book && book.offsetParent !== null), bookText: t('.cb-book'),
        tl: !!q('.cb-tl'), tlK: t('.cb-tl .tl-k'), tlS: t('.cb-tl .tl-s'), tlT: t('.cb-tl .tl-t'),
        tlAfterBody: (() => { const a = [...el.querySelectorAll('.cb-body, .cb-tl, .cb-book')].map(n => n.className.split(' ')[0]); return a; })(),
        chips: [...el.querySelectorAll('.cb-chip')].map(c => c.textContent.replace(/\\s+/g, ' ').trim()),
        voted: el.querySelectorAll('.cb-chip.is-voted').length,
        dedup: !!el.querySelector('.cb-card.chb-dedup'),
        top: !!q('.cb-top'), body: t('.cb-body')
      };
    }""")


async def main():
    n = seed()
    ck("seed 1 english cheer", n == 1, n)

    br = api("?brief=1&player=doran&lang=ko")
    ck("server: latest.lang = en", br["latest"]["lang"] == "en", br["latest"])
    ck("server: brief(lang=ko) carries latest.tr", isinstance(br["latest"].get("tr"), str) and br["latest"]["tr"].startswith("[E2E ko]"), br["latest"].get("tr"))
    same = api("?brief=1&player=doran&lang=en")
    ck("server: same language → no tr", same["latest"].get("tr") is None, same["latest"])
    toform = api("?brief=1&player=doran&to=ko")
    ck("server: to= accepted as request language", isinstance(toform["latest"].get("tr"), str), toform["latest"].get("tr"))
    q4 = br["question"]
    ck("server: today question Q4 · mine []", q4["no"] == 4 and q4["mine"] == [], json.dumps(q4["mine"]))

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        errors = []

        # ================= 390 모바일 =================
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(INIT_HIDE)
        pg = await ctx.new_page()
        pg.on("console", lambda m: errors.append(m.type + ": " + m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:200]))
        await pg.goto(BASE + "/", wait_until="networkidle")
        await pg.wait_for_selector("#cheerBn .cb-card", timeout=30000)
        await pg.wait_for_timeout(1200)

        # ---- ① 미참여
        b = await banner(pg)
        ck("① 매일 0시 라벨", b["qfreq"] == "매일 0시", b["qfreq"])
        ck("① 선택 전 안내 문구", b["hint"] and "칩을 하나 누르면 바로 참여돼요" in b["hint"] and "한마디도 남길 수 있어요" in b["hint"], b["hint"])
        ck("① 안내 11px", b["hintFs"] == "11px", b["hintFs"])
        ck("① 강조 박스·완료 줄 없음", not b["box"] and not b["done"], {"box": b["box"], "done": b["done"]})
        ck("① 💌 메시지북 줄 보임", b["bookVisible"], b["bookText"])
        ck("번역 줄 렌더(🌐 번역 · 기계번역)", b["tl"] and b["tlK"] == "🌐 번역" and b["tlS"] == "기계번역" and "[E2E ko]" in (b["tlT"] or ""), {k: b.get(k) for k in ("tlK", "tlS", "tlT")})
        ck("번역 줄은 원문 아래·💌 줄 위", b["tlAfterBody"] == ["cb-body", "cb-tl", "cb-book"], b["tlAfterBody"])
        await overflow(pg, "① 390")
        await shot(pg, "e2e-v3360-390-idle.png")

        # ---- ② 칩 선택 직후
        chip2 = pg.locator("#cheerBn .cb-chip").nth(1)
        before = count_of(await chip2.inner_text())
        await chip2.click()
        await pg.wait_for_timeout(1100)
        b2 = await banner(pg)
        ck("② 강조 박스 표시", b2["box"], b2["boxT"])
        ck("② 14px 제목·선수명 강조", b2["boxTFs"] == "14px" and b2["boxName"] == "도란" and "참여 완료" in (b2["boxT"] or "") and "한마디도 남겨주세요" in (b2["boxT"] or ""), b2["boxT"])
        ck("② 12px 한 줄 설명", b2["boxDFs"] == "12px" and "메시지북" in (b2["boxD"] or ""), b2["boxD"])
        ck("② 민트 '한마디 남기기 ›' 버튼", b2["boxGo"] == "한마디 남기기 ›" and b2["boxGoBg"] not in (None, "none"), b2["boxGo"])
        ck("② 아래 💌 줄 숨김(안내 1곳)", b2["dedup"] and not b2["bookVisible"], {"dedup": b2["dedup"], "book": b2["bookVisible"]})
        ck("② 칩 참여 표시", b2["voted"] == 1 and before + 1 == count_of(b2["chips"][1]), {"voted": b2["voted"], "before": before, "chips": b2["chips"]})
        ck("② FAN CHEER 줄 유지", b2["top"] and b2["body"], b2["body"])
        await overflow(pg, "② 390")
        await shot(pg, "e2e-v3360-390-selected.png")

        # ---- ③ 새로고침(재방문) 얇은 한 줄
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_selector("#cheerBn .cb-card", timeout=30000)
        await pg.wait_for_timeout(1200)
        b3 = await banner(pg)
        ck("③ 얇은 한 줄(10.5px) · 칩 이름 포함", b3["done"] and not b3["box"] and b3["doneFs"] == "10.5px" and "참여 완료" in (b3["doneT"] or "") and "한마디 남기기 ›" in (b3["doneT"] or ""), {"done": b3["doneT"], "fs": b3["doneFs"]})
        ck("③ 💌 줄 복귀", b3["bookVisible"] and not b3["dedup"], b3["bookVisible"])
        ck("③ 번역 줄 유지", b3["tl"] and "[E2E ko]" in (b3["tlT"] or ""), b3["tlT"])
        await overflow(pg, "③ 390")
        await shot(pg, "e2e-v3360-390-revisit.png")

        # ---- ④ 글 등록 완료
        await pg.click("#cheerBn .qd-go")
        await pg.wait_for_timeout(600)
        ck("③ 한마디 남기기 → 바로쓰기 시트", await pg.is_visible("#fcSheet") and await pg.eval_on_selector("nav [aria-selected=true]", "e=>e.textContent.trim()") == "홈")
        await pg.fill("#fcSheetText", "오늘 경기 응원할게요! 건강하게 오래 봐요 💚")
        await pg.wait_for_timeout(200)
        await pg.click("#fcSheetSend")
        await pg.wait_for_timeout(2200)
        ck("④ 시트 닫힘", not await pg.evaluate("() => document.getElementById('fcSheet').classList.contains('is-open')"))
        b4 = await banner(pg)
        ck("④ '✓ 참여·한마디 완료' (링크 없음)", b4["doneAll"] and not b4["doneGo"] and "참여·한마디 완료" in (b4["doneT"] or ""), b4["doneT"])
        ck("④ 💌 줄 복귀·강조 박스 없음", b4["bookVisible"] and not b4["box"] and not b4["dedup"], {"book": b4["bookVisible"], "box": b4["box"]})
        ck("④ 최신 응원이 방금 쓴 글", "오늘 경기 응원할게요" in (b4["body"] or ""), b4["body"])
        ck("④ 같은 칩 숫자 두 번 오르지 않음", count_of(b4["chips"][1]) == before + 1, {"before": before, "chips": b4["chips"]})
        ck("④ 같은 언어(ko)라 번역 줄 없음", not b4["tl"], b4["tlT"])
        await overflow(pg, "④ 390")
        await shot(pg, "e2e-v3360-390-written.png")

        # ---- ④ 새로고침에도 유지 + 10개국어 키
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_selector("#cheerBn .cb-card", timeout=30000)
        await pg.wait_for_timeout(1000)
        b5 = await banner(pg)
        ck("④ 새로고침에도 완료 유지(기기 기록)", b5["doneAll"] and "참여·한마디 완료" in (b5["doneT"] or ""), b5["doneT"])

        i18n = await pg.evaluate("""(args) => {
          const out = {};
          args.langs.forEach(l => {
            window.I18N.setLang(l);
            const missing = args.keys.filter(k => window.I18N.keys(l).indexOf(k) < 0);
            const raw = args.keys.filter(k => { const s = String(window.I18N.t(k, {name:'X', chip:'Y'})); return s === k || s.indexOf('fc.') === 0; });
            out[l] = { missing, raw };
          });
          window.I18N.setLang('ko');
          return out;
        }""", {"langs": LANGS, "keys": NEW_KEYS})
        bad = {l: v for l, v in i18n.items() if v["missing"] or v["raw"]}
        ck("10개국어 신규 9키 모두 있음", not bad, json.dumps(bad, ensure_ascii=False)[:400])
        await pg.wait_for_timeout(900)
        b6 = await banner(pg)
        ck("언어 왕복 뒤에도 ko 문구 유지", b6["doneAll"] and b6["qfreq"] == "매일 0시", {"done": b6["doneT"], "qfreq": b6["qfreq"]})
        await ctx.close()

        # ---- 같은 언어(en)면 번역 줄 없음
        ctx2 = await browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US", timezone_id="Asia/Seoul")
        await ctx2.add_init_script(INIT_HIDE)
        pg2 = await ctx2.new_page()
        pg2.on("console", lambda m: errors.append(m.type + ": " + m.text[:200]) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:200]))
        await pg2.goto(BASE + "/?lang=en", wait_until="networkidle")
        await pg2.wait_for_selector("#cheerBn .cb-card", timeout=30000)
        await pg2.wait_for_timeout(1200)
        be = await banner(pg2)
        ck("영어 화면: 한국어 응원을 영어로 번역한 줄", be["tl"] and be["tlK"] == "🌐 Translate" and be["tlS"] == "Machine translation" and "[E2E en]" in (be["tlT"] or ""), {k: be.get(k) for k in ("tlK", "tlS", "tlT")})
        ck("영어 화면 신규 문구 번역됨", be["qfreq"] == "Daily 0:00" and "Tap one" in (be["hint"] or ""), {"qfreq": be["qfreq"], "hint": be["hint"]})
        await overflow(pg2, "EN 390")
        await ctx2.close()

        # ================= 1280 PC =================
        ctx3 = await browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx3.add_init_script(INIT_HIDE)
        pg3 = await ctx3.new_page()
        pg3.on("console", lambda m: errors.append(m.type + ": " + m.text[:200]) if m.type == "error" else None)
        pg3.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:200]))
        await pg3.goto(BASE + "/", wait_until="networkidle")
        await pg3.wait_for_selector("#cheerBn .cb-card", timeout=30000)
        await pg3.wait_for_timeout(1200)
        bp = await banner(pg3)
        ck("PC ① 안내·매일 0시·강조 박스 없음", bp["hint"] and bp["qfreq"] == "매일 0시" and not bp["box"], {"hint": bp["hint"], "qfreq": bp["qfreq"]})
        ck("PC 같은 언어(ko)라 번역 줄 없음", not bp["tl"], bp["tlT"])
        await overflow(pg3, "PC 1280")
        await pg3.evaluate("() => window.I18N.setLang('en')")
        await pg3.wait_for_timeout(1500)
        bp2 = await banner(pg3)
        ck("PC 번역 줄 렌더(영어 화면)", bp2["tl"] and bp2["tlK"] == "🌐 Translate" and "[E2E en]" in (bp2["tlT"] or ""), {k: bp2.get(k) for k in ("tlK", "tlT")})
        await overflow(pg3, "PC 1280 (en)")
        await pg3.screenshot(path=os.path.join(OUT, "e2e-v3360-pc-1280.png"))
        await ctx3.close()

        ck("콘솔·페이지 오류 0", not errors, json.dumps(errors[:5], ensure_ascii=False))
        await browser.close()

    print("\n== e2e v3.36.0 ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
    return 0 if not FAIL else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
