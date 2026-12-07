"""딮기 시그널 v3.42.0 — 로컬 E2E
① 홈 응원 카드 「응원할 선수」 5인 칩 (카드 안 전환 · MY PICK 유지 · 터치 44px · 레이스 방지)
② 글씨 크기 보통/크게(+15%) — 테마 시트 03 · 첫 페인트 · 기기 저장 · 넘침/잘림 0
③ 오늘의 질문 조사 (도란과 · 카나비와 …)

    python3 tools/e2e_v342.py

390/1280 × 보통/크게 × 블랙/화이트 × 10개국어를 훑고, 실패가 있으면 exit 1.
스크린샷: /workspace/downloads/dk-signal/local-v3420-*.png
"""
import asyncio, json, os, re, socket, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = os.environ.get("E2E_PORT", "8771")
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)

PASS, FAIL = [], []
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
KEEP = "localStorage.setItem('dk.signal.supPop.hide','2099-01-01');localStorage.setItem('dk.signal.votePop.hide','2099-01-01');"


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail)[:400] if detail else ""))


def port_open():
    s = socket.socket(); s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", int(PORT))); return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ,
               PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""),
               DK_ALLOW_MEMORY_STORE="1", DK_E2E_TRANSLATE="1", DK_FIXTURE="next", PORT=PORT)
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev%s-v342.log" % PORT, "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


async def boot(browser, lang="ko", base="black", fs="normal", width=390, height=900, keep_popups=True):
    ctx = await browser.new_context(viewport={"width": width, "height": height},
                                    device_scale_factor=2 if width < 800 else 1,
                                    locale="ko-KR" if lang == "ko" else "en-US")
    pg = await ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    fs_line = "" if fs is None else "localStorage.setItem('dk.signal.fs','%s');" % fs
    await pg.add_init_script(
        "localStorage.setItem('dk.signal.lang','%s');localStorage.setItem('dk.signal.base','%s');"
        "localStorage.setItem('dk.signal.point','signal');%s%s"
        % (lang, base, fs_line, KEEP))
    await pg.goto(BASE + "/", wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1100)
    if keep_popups:
        await pg.evaluate("() => document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; })")
    return ctx, pg, errs


CARD_STATE = """() => {
  const card = document.querySelector('#cheerBn .cb-card');
  if (!card) return null;
  const chips = [...card.querySelectorAll('.cbs')];
  const cs = chips.map(c => {
    const r = c.getBoundingClientRect();
    const n = c.querySelector('.cbs-n');
    return {key: c.getAttribute('data-cheer-pick'), t: c.textContent.trim(),
            on: c.classList.contains('is-on'), pressed: c.getAttribute('aria-pressed'),
            star: !!c.querySelector('.st'), w: Math.round(r.width), h: Math.round(r.height),
            sw: n ? n.scrollWidth : 0, cw: n ? n.clientWidth : 0,
            cy: Math.round(r.y + r.height / 2), cx: Math.round(r.x + r.width / 2)};
  });
  const q = document.querySelector('#cheerBn .cb-qt');
  const who = document.querySelector('#cheerBn .cb-n');
  const tl = document.querySelector('#cheerBn .cb-tl');
  const my = document.querySelector('.pick-switch .psw.is-active');
  return {
    chips: cs,
    group: card.querySelector('.cbs-row') ? card.querySelector('.cbs-row').getAttribute('role') : null,
    groupAria: card.querySelector('.cbs-row') ? card.querySelector('.cbs-row').getAttribute('aria-label') : null,
    q: q ? q.textContent.trim() : '',
    who: who ? who.textContent.trim() : '',
    tr: tl ? tl.textContent.trim() : '',
    mypick: my ? my.textContent.trim() : (localStorage.getItem('dk.signal.mypick') || ''),
    mypickStore: localStorage.getItem('dk.signal.mypick'),
    docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth,
    cardRight: Math.round(card.getBoundingClientRect().right)
  };
}"""


async def dismiss(pg):
    await pg.evaluate("() => document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; })")


async def run():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------- ① 칩 기본 상태 ----------
        ctx, pg, errs = await boot(browser)
        st = await pg.evaluate(CARD_STATE)
        ck("cheer card has 5 player chips", st and len(st["chips"]) == 5,
           [c["key"] for c in (st or {}).get("chips", [])])
        ck("chip row uses role=group + aria-label", st and st["group"] == "group" and bool(st["groupAria"]),
           (st or {}).get("groupAria"))
        ck("chips are buttons with aria-pressed true only on the selected one",
           st and all(c["pressed"] in ("true", "false") for c in st["chips"]) and
           sum(1 for c in st["chips"] if c["pressed"] == "true") == 1,
           [c["pressed"] for c in st["chips"]])
        ck("★ only on the MY PICK chip", st and sum(1 for c in st["chips"] if c["star"]) == 1 and
           [c["key"] for c in st["chips"] if c["star"]] == [st["mypickStore"] or "doran"],
           [c["key"] for c in st["chips"] if c["star"]])
        ck("visible chip height 28~32px", st and all(28 <= c["h"] <= 32 for c in st["chips"]),
           [c["h"] for c in st["chips"]])
        ck("chip labels are not clipped in ko", st and all(c["sw"] <= c["cw"] + 1 for c in st["chips"]),
           [(c["t"], c["sw"], c["cw"]) for c in st["chips"]])
        ck("default card = MY PICK player (doran)", st and st["chips"][0]["on"] and st["q"].startswith("도란"),
           st and st["q"])
        ck("ko Q today uses the right particle", "도란과" in (st or {}).get("q", ""), (st or {}).get("q"))

        # 터치 영역 44px — 칩 중심에서 위아래 20px 지점이 그 칩으로 잡히는지
        hit = await pg.evaluate("""() => {
          const c = document.querySelector('.cbs[data-cheer-pick="kanavi"]');
          const r = c.getBoundingClientRect();
          const at = (dy) => { const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy); return el ? (el.closest('.cbs') || {}).getAttribute && el.closest('.cbs').getAttribute('data-cheer-pick') : null; };
          return {up: at(-20), down: at(20), h: Math.round(r.height)};
        }""")
        ck("touch target reaches ±20px from the 30px chip (≈44px tall)", hit["up"] == "kanavi" and hit["down"] == "kanavi", hit)

        # ---------- ① 칩 전환 ----------
        await pg.click('.cbs[data-cheer-pick="kanavi"]')
        await pg.wait_for_timeout(1000)
        st2 = await pg.evaluate(CARD_STATE)
        ck("tapping a chip switches the card only", st2 and st2["chips"][1]["on"] and not st2["chips"][0]["on"],
           [c["on"] for c in (st2 or {}).get("chips", [])])
        ck("MY PICK stays doran after switching the card", st2 and st2["mypick"].find("도란") > -1 and
           (st2["mypickStore"] in (None, "", "doran")), st2 and (st2["mypick"], st2["mypickStore"]))
        ck("card question follows the selected player (kanavi)", st2 and st2["q"].startswith("카나비와"), st2 and st2["q"])
        ck("card count label follows the selected player", st2 and "카나비" in st2["who"], st2 and st2["who"])
        await pg.screenshot(path=os.path.join(OUT, "local-v3420-chip-kanavi.png"))

        # 칩 → 답변하러 가기 시트가 그 선수 기준으로 열린다
        await pg.click("#cheerBn .cb-qgo")
        await pg.wait_for_timeout(700)
        sheet = await pg.evaluate("""() => {
          const root = document.querySelector('#fcSheet');
          const to = document.querySelector('#fcsTo');
          const q = document.querySelector('#fcsQText');
          return {open: !!root && root.classList.contains('is-open'),
                  to: to ? to.textContent.trim() : '', q: q ? q.textContent.trim() : ''};
        }""")
        ck("답변하러 가기 opens the home sheet for the selected player",
           sheet["open"] and "카나비" in sheet["to"] and "카나비" in sheet["q"], sheet)
        await pg.evaluate("() => { const b = document.querySelector('#fcSheetX'); if (b) b.click(); }")
        await pg.wait_for_timeout(500)

        # ---------- ① 레이스 방지 ----------
        delay = {"done": False}

        async def slow(route):
            # smash 응답을 늦게 — 그 사이 delight 로 바꿔도 카드가 덮이지 않아야 합니다.
            await asyncio.sleep(1.4)
            delay["done"] = True
            await route.continue_()

        await pg.route("**/api/cheer?brief=1*player=smash*", slow)
        await pg.click('.cbs[data-cheer-pick="smash"]')
        await pg.wait_for_timeout(120)
        await pg.click('.cbs[data-cheer-pick="delight"]')
        await pg.wait_for_timeout(2600)
        st3 = await pg.evaluate(CARD_STATE)
        ck("late response of the previous player never overwrites the current card",
           st3 and st3["chips"][4]["on"] and st3["q"].startswith("딜라이트"), st3 and (st3["q"], st3["chips"][4]["on"]))
        await pg.unroute("**/api/cheer?brief=1*player=smash*")
        ck("no console errors on the home card flow", len(errs) == 0, errs[:3])
        await ctx.close()

        # ---------- ① 5인 전원 조사 ----------
        ctx, pg, errs = await boot(browser)
        want = {"doran": "도란과", "kanavi": "카나비와", "showmaker": "쇼메이커와", "smash": "스매쉬와", "delight": "딜라이트와"}
        got = {}
        for key, needle in want.items():
            await pg.click('.cbs[data-cheer-pick="%s"]' % key)
            await pg.wait_for_timeout(800)
            got[key] = await pg.evaluate("() => (document.querySelector('#cheerBn .cb-qt') || {}).textContent || ''")
        ok_q5 = all(want[k] in got[k] for k in want) if any("기억하고" in v for v in got.values()) else True
        ck("today's question particle is right for all 5 players", ok_q5,
           {k: got[k][:28] for k in got})
        await ctx.close()

        # ---------- ② 글씨 크기 ----------
        ctx, pg, errs = await boot(browser, fs=None)
        pre = await pg.evaluate("() => [document.documentElement.getAttribute('data-fs'), getComputedStyle(document.documentElement).getPropertyValue('--fs').trim()]")
        ck("default font size is normal (--fs:1)", pre == ["normal", "1"], pre)
        base_px = await pg.evaluate("() => getComputedStyle(document.querySelector('#cheerBn .cb-qt')).fontSize")
        await pg.evaluate("() => { document.querySelectorAll('.lg-modal').forEach(m => { m.style.display = ''; m.hidden = true; }); document.body.classList.remove('is-sheet'); }")
        await pg.click("#themeBtn")
        await pg.wait_for_timeout(450)
        sheet3 = await pg.evaluate("""() => {
          const modal = document.querySelector('#themeModal');
          const step = [...modal.querySelectorAll('.th-step b')].map(b => b.textContent.trim());
          const tiles = [...modal.querySelectorAll('[data-th-fs]')].map(b => ({
            v: b.getAttribute('data-th-fs'), on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'),
            t: b.textContent.trim()}));
          return {visible: !modal.hidden, step: step, tiles: tiles,
                  scroll: [modal.querySelector('.th-sheet').scrollHeight, modal.querySelector('.th-sheet').clientHeight]};
        }""")
        ck("theme sheet has 03 글씨 크기 with 보통/크게",
           sheet3["visible"] and "글씨 크기" in sheet3["step"] and [t["v"] for t in sheet3["tiles"]] == ["normal", "big"] and
           sheet3["tiles"][0]["on"] and sheet3["tiles"][0]["pressed"] == "true", sheet3["step"])
        ck("theme sheet fits the 390px screen (no inner scroll)", sheet3["scroll"][0] <= sheet3["scroll"][1] + 1, sheet3["scroll"])
        await pg.screenshot(path=os.path.join(OUT, "local-v3420-theme-fontsize.png"))
        await pg.click('[data-th-fs="big"]')
        await pg.wait_for_timeout(400)
        big = await pg.evaluate("""() => [document.documentElement.getAttribute('data-fs'),
          getComputedStyle(document.documentElement).getPropertyValue('--fs').trim(),
          localStorage.getItem('dk.signal.fs'),
          getComputedStyle(document.querySelector('#cheerBn .cb-qt')).fontSize]""")
        ck("big applies data-fs=big · --fs 1.15 · saved in dk.signal.fs",
           big[0] == "big" and abs(float(big[1]) - 1.15) < 0.001 and big[2] == "big", big)
        ck("big really grows the body text (+15%)",
           abs(float(big[3].replace("px", "")) - float(base_px.replace("px", "")) * 1.15) < 0.6, [base_px, big[3]])
        await pg.click('[data-th-fs="normal"]')
        await pg.wait_for_timeout(300)
        back = await pg.evaluate("() => [document.documentElement.getAttribute('data-fs'), localStorage.getItem('dk.signal.fs')]")
        ck("normal goes back and stores normal", back == ["normal", "normal"], back)
        await pg.click('[data-th-fs="big"]')
        await pg.wait_for_timeout(300)
        await pg.click("#themeClose")
        await pg.wait_for_timeout(300)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(900)
        after = await pg.evaluate("() => [document.documentElement.getAttribute('data-fs'), getComputedStyle(document.documentElement).getPropertyValue('--fs').trim()]")
        ck("big survives reload (first paint from localStorage)", after == ["big", "1.15"], after)
        ck("big home has no horizontal overflow", await pg.evaluate("() => document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "")
        await pg.screenshot(path=os.path.join(OUT, "local-v3420-home-big.png"))
        ck("no console errors in the font-size flow", len(errs) == 0, errs[:3])
        await ctx.close()

        # ---------- ② 10개국어 × 보통/크게 × 블랙/화이트 : 잘림·넘침 ----------
        CLIP = """() => {
          const card = document.querySelector('#cheerBn .cb-card');
          if (!card) return {bad: ['no card']};
          const bad = [];
          const cr = card.getBoundingClientRect();
          [...card.querySelectorAll('*')].forEach(el => {
            if (el.children.length) return;
            const s = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > cr.right - 1) bad.push('out:' + (el.className || el.tagName));
            if (el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== 'ellipsis') bad.push('clip:' + (el.className || el.tagName));
          });
          const chips = [...card.querySelectorAll('.cbs')].map(c => {
            const n = c.querySelector('.cbs-n');
            return {t: c.textContent.trim(), cut: n ? n.scrollWidth > n.clientWidth + 1 : false};
          });
          return {bad: bad.slice(0, 6), chips: chips,
                  docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth,
                  aria: card.querySelector('.cbs-row').getAttribute('aria-label')};
        }"""
        for lang in LANGS:
            for fs in ("normal", "big"):
                for base in ("black", "white"):
                    ctx, pg, errs = await boot(browser, lang=lang, base=base, fs=fs)
                    r = await pg.evaluate(CLIP)
                    tag = "%s-%s-%s" % (lang, fs, base)
                    ck("%s chips render without clip or overflow" % tag,
                       not r["bad"] and all(not c["cut"] for c in r["chips"]) and r["docW"] <= r["vw"] and bool(r["aria"]),
                       {"bad": r["bad"], "cut": [c["t"] for c in r["chips"] if c["cut"]]})
                    if lang != "ko":
                        ck("%s chip row aria label is translated" % tag, not re.search(r"[가-힣]", r["aria"] or ""), r["aria"])
                        ck("%s no console errors" % tag, len(errs) == 0, errs[:2])
                    if lang in ("en", "ja") and fs == "big" and base == "black":
                        await pg.screenshot(path=os.path.join(OUT, "local-v3420-%s-big.png" % lang))
                    await ctx.close()

        # ---------- ② 1280 데스크톱 ----------
        ctx, pg, errs = await boot(browser, width=1280, height=900)
        r = await pg.evaluate(CLIP)
        ck("1280 desktop — chips fit the card", not r["bad"] and all(not c["cut"] for c in r["chips"]), r["bad"])
        await pg.screenshot(path=os.path.join(OUT, "local-v3420-1280.png"))
        await ctx.close()

        await browser.close()

    print("\n== e2e v3.42.0 ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    srv = start_server()
    try:
        asyncio.run(run())
    finally:
        if srv:
            srv.terminate()
