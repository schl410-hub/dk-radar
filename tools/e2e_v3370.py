"""딮기 시그널 v3.37.0 로컬 E2E — 완전 블랙(AMOLED) 베이스 · 3단 테마 · 경계/글자 대비.

    python3 tools/e2e_v3370.py          (이 스크립트가 로컬 dev 서버를 직접 띄우고 내립니다)

검증: ① 테마 시트 3장(블랙·완전 블랙·화이트) + NEW · 3단 배지
      ② 완전 블랙 선택 → data-base=amoled · --bg #000 · meta theme-color #000000 · body #000
      ③ 새로고침해도 amoled 유지 + 첫 페인트 meta #000000
      ④ 3종 전환(amoled/black/white) 390·1280 · 콘솔 오류 0 · 가로 넘침 0
      ⑤ 대비 실측(본문·보조·흐림·포인트·경계) · #0B1117 이 남는 면(탭바·시트·입력창) 없음
      ⑥ 10개국어 신규 4키 + 카드 라벨 넘침 없음
"""
import asyncio, json, os, re, socket, subprocess, sys, time
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
TMP = "/workspace/scratch/v3370"
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
PASS, FAIL = [], []

NEW_KEYS = ["theme.sheetBadge", "theme.baseAmoled", "theme.baseAmoledHint", "theme.newBadge"]
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open(host="127.0.0.1", port=8765):
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect((host, port))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ, DK_SEED="1", PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-v3370.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


# ---------- 색 계산 ----------
def parse_rgb(s):
    s = (s or "").strip()
    if s.startswith("#"):
        h = s[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return tuple(float(int(h[i:i + 2], 16)) for i in (0, 2, 4)) + (1.0,)
    m = re.findall(r"[\d.]+", s)
    if not m:
        return None
    r, g, b = [float(x) for x in m[:3]]
    a = float(m[3]) if len(m) > 3 else 1.0
    return (r, g, b, a)


def over(fg, bg=(0, 0, 0)):
    r, g, b, a = fg
    return (r * a + bg[0] * (1 - a), g * a + bg[1] * (1 - a), b * a + bg[2] * (1 - a), 1.0)


def lum(c):
    def f(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def cr(a, b=(0, 0, 0)):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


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

THEME_STATE = """() => {
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  const appbar = document.querySelector('.appbar');
  const tabs = document.querySelector('.tabs');
  const sheet = document.querySelector('#themeModal .th-sheet');
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const btnOn = [...document.querySelectorAll('#themeModal [data-th-base]')].map(b => ({
    base: b.getAttribute('data-th-base'),
    on: b.classList.contains('is-on'),
    label: (b.querySelector('.th-bs-row b') || {}).textContent,
    hint: (b.querySelector('.th-bs-row em') || {}).textContent,
    newBadge: !!b.querySelector('.th-new') && !b.querySelector('.th-new').hidden
  }));
  const nm = document.querySelector('#themeModal .th-new');
  return {
    base: document.documentElement.getAttribute('data-base'),
    point: document.documentElement.getAttribute('data-point'),
    vBg: v('--bg'), vInk: v('--ink'), vInk2: v('--ink-2'), vMuted: v('--muted'),
    vMuted2: v('--muted-2'), vPt: v('--pt'), vLine: v('--line'), vCardBorder: v('--card-border'),
    vInputLine: v('--input-line'), vCard: v('--card'), vTabBg: v('--tab-bg'),
    meta: meta ? meta.getAttribute('content') : null,
    bodyBg, appbarBg: appbar ? getComputedStyle(appbar).backgroundColor : null,
    tabsBg: tabs ? getComputedStyle(tabs).backgroundColor : null,
    sheetBg: sheet ? getComputedStyle(sheet).backgroundColor : null,
    thCnt: (document.querySelector('#themeModal .th-cnt') || {}).textContent,
    now: (document.querySelector('#thNowLabel') || {}).textContent,
    newHidden: nm ? nm.hidden : null,
    bases: btnOn,
    docW: document.documentElement.scrollWidth, winW: window.innerWidth
  };
}"""


async def open_sheet(pg):
    if await pg.evaluate("() => !document.getElementById('themeModal').hidden"):
        return
    await pg.click("#themeBtn")
    await pg.wait_for_timeout(450)


async def pick(pg, base):
    await open_sheet(pg)
    await pg.click('#themeModal [data-th-base="%s"]' % base)
    await pg.wait_for_timeout(700)


async def shot(pg, path, full=False):
    await pg.wait_for_timeout(350)
    await pg.screenshot(path=path, full_page=full)


async def overflow(pg, label, extra=""):
    r = await pg.evaluate("""() => {
      const W = window.innerWidth;
      const bad = [];
      document.querySelectorAll('body *').forEach(e => {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const b = e.getBoundingClientRect();
        if (b.width === 0 && b.height === 0) return;
        /* 스크롤되는 영역(캐러셀·내부 스크롤)은 제외하고, 화면 밖으로 실제로 나간 것만 */
        if ((b.right > W + 1 || b.left < -1) && cs.position !== 'fixed') {
          bad.push((e.className || e.id || e.tagName) + ':' + Math.round(b.left) + '..' + Math.round(b.right));
        }
      });
      return { docW: document.documentElement.scrollWidth, winW: W, bad: bad.slice(0, 6) };
    }""")
    ck("%s 가로 넘침 0" % label, r["docW"] <= r["winW"] + 1 and not r["bad"], json.dumps(r, ensure_ascii=False))


async def sheet_labels_fit(pg, label):
    r = await pg.evaluate("""() => {
      const out = [];
      document.querySelectorAll('#themeModal .th-bs').forEach(b => {
        const row = b.querySelector('.th-bs-row');
        const l = b.querySelector('.th-bs-row b');
        const e = b.querySelector('.th-bs-row em');
        const rad = b.querySelector('.th-rad');
        const bb = b.getBoundingClientRect();
        [l, e].forEach(n => { if (n && n.scrollWidth > n.clientWidth + 1) out.push(b.getAttribute('data-th-base') + ':' + n.textContent + ' ' + n.scrollWidth + '>' + n.clientWidth); });
        if (rad && rad.getBoundingClientRect().bottom > bb.bottom + 1) out.push(b.getAttribute('data-th-base') + ':rad-out');
        if (b.scrollWidth > b.clientWidth + 1) out.push(b.getAttribute('data-th-base') + ':card-over');
      });
      const row = document.querySelector('#themeModal .th-top');
      return { over: out, topRow: row ? row.scrollWidth - row.clientWidth : 0 };
    }""")
    ck("%s 테마 카드 라벨 넘침 없음" % label, not r["over"] and r["topRow"] <= 1, json.dumps(r, ensure_ascii=False))


async def contrast_block(pg, label, enforce=None):
    st = await pg.evaluate(THEME_STATE)
    bg = parse_rgb(st["bodyBg"]) or (0, 0, 0, 1)
    bgc = (bg[0], bg[1], bg[2]) if bg[3] > .95 else (0, 0, 0)
    out = {"base": st["base"], "bg": "%d,%d,%d" % bgc}
    checks = []
    for key, var, need in (("ink", "vInk", 4.5), ("ink2", "vInk2", 4.5), ("muted", "vMuted", 4.5), ("muted2", "vMuted2", 4.5), ("pt", "vPt", 3.0)):
        c = parse_rgb(st[var])
        if not c:
            checks.append((key, None, need))
            continue
        r = cr(over(c, bgc), bgc)
        out[key] = round(r, 2)
        checks.append((key, r, need))
    for key, var in (("line", "vLine"), ("card_border", "vCardBorder"), ("input_line", "vInputLine")):
        c = parse_rgb(st[var])
        out[key] = round(cr(over(c, bgc), bgc), 2) if c else None
    if enforce is None:
        enforce = out["base"] == "amoled"     # 새 베이스만 판정, 기존 black·white는 참고 기록
    ok = all(r is not None and r >= need for _, r, need in checks)
    line = " ".join("%s=%.2f/%s" % (k, r, n) if r is not None else "%s=None" % k for k, r, n in checks)
    if enforce:
        ck("%s 글자 대비 AA 이상 (%s)" % (label, out["base"]), ok, line)
    else:
        print("    [참고] %s %s 대비: %s" % (label, out["base"], line))
    return st, out


async def main():
    srv = start_server()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(args=["--no-sandbox"])
            errors, report = [], {}

            # ================= 390 모바일 =================
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx.add_init_script(INIT_HIDE)
            pg = await ctx.new_page()
            pg.on("console", lambda m: errors.append("console:" + m.text[:160]) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errors.append("pageerror:" + str(e)[:160]))
            await pg.goto(BASE + "/", wait_until="networkidle")
            await pg.wait_for_selector(".appbar", timeout=30000)
            await pg.wait_for_timeout(1500)

            # ---- ① 기본(블랙) + 시트 3장
            st0 = await pg.evaluate(THEME_STATE)
            ck("① 기본 베이스 black · meta #0B1117", st0["base"] == "black" and st0["meta"] == "#0B1117", {"base": st0["base"], "meta": st0["meta"]})
            await open_sheet(pg)
            st = await pg.evaluate(THEME_STATE)
            bases = {b["base"]: b for b in st["bases"]}
            ck("① 시트 베이스 3장 (black·amoled·white)", set(bases) == {"black", "amoled", "white"}, list(bases))
            ck("① '완전 블랙 / 순수 검정 #000' 라벨", bases["amoled"]["label"] == "완전 블랙" and "#000" in bases["amoled"]["hint"],
               {k: bases["amoled"][k] for k in ("label", "hint")})
            ck("① '3단' 배지", st["thCnt"] == "3단", st["thCnt"])
            ck("① NEW 배지 (아직 안 골랐을 때)", bases["amoled"]["newBadge"], bases["amoled"])
            await sheet_labels_fit(pg, "① 390")
            await shot(pg, os.path.join(TMP, "v3370-390-sheet-black.png"))
            report["sheet_black"] = st

            # ---- ② 완전 블랙 선택
            await pick(pg, "amoled")
            st, c_am = await contrast_block(pg, "② 390")
            ck("② data-base=amoled · --bg #000000", st["base"] == "amoled" and st["vBg"].lower() in ("#000000", "#000"), {"base": st["base"], "vBg": st["vBg"]})
            ck("② body 배경 검정", st["bodyBg"] in ("rgb(0, 0, 0)", "rgba(0, 0, 0, 1)"), st["bodyBg"])
            ck("② meta theme-color #000000", st["meta"] == "#000000", st["meta"])
            ck("② 지금 화면 라벨 '완전 블랙 + 시그널 민트'", st["now"] == "완전 블랙 + 시그널 민트", st["now"])
            ck("② 탭바·상단바가 #0B1117 이 아님", "11, 17" not in (st["tabsBg"] or "") and st["appbarBg"] not in ("rgb(11, 17, 23)", "rgba(11, 17, 23, 0)"),
               {"tabs": st["tabsBg"], "appbar": st["appbarBg"]})
            ck("② 시트도 amoled 카드색", st["sheetBg"] not in ("rgb(15, 25, 36)",), st["sheetBg"])
            ck("② 본문 #E6EDF3 (퓨어 화이트 아님)", st["vInk"].upper() == "#E6EDF3", st["vInk"])
            report["amoled"] = c_am
            await overflow(pg, "② 390")
            await shot(pg, os.path.join(TMP, "v3370-390-sheet-amoled.png"))
            await pg.click("#themeClose")
            await pg.wait_for_timeout(500)
            await shot(pg, os.path.join(TMP, "v3370-390-home-amoled.png"), full=True)
            await shot(pg, os.path.join(TMP, "v3370-390-home-amoled-fold.png"))

            # ---- ②-2 바텀시트(응원 바로쓰기) 안에서도 검정
            opened = False
            try:
                await pg.evaluate("() => { const e = document.querySelector('#cheerBn .qd-go, #cheerBn .cb-qgo'); if (e) e.click(); }")
                await pg.wait_for_timeout(900)
                opened = await pg.evaluate("() => document.getElementById('fcSheet').classList.contains('is-open')")
            except Exception as e:
                print("sheet open skip", e)
            if opened:
                fs = await pg.evaluate("""() => {
                  const p = document.querySelector('#fcsPanel') || document.querySelector('.fcs-panel');
                  const t = document.getElementById('fcSheetText');
                  return { bg: p ? getComputedStyle(p).backgroundColor : null,
                           inputBg: t ? getComputedStyle(t).backgroundColor : null,
                           inputBorder: t ? getComputedStyle(t).borderTopColor : null };
                }""")
                ck("② 바로쓰기 바텀시트 배경 #000", fs["bg"] in ("rgb(0, 0, 0)", "rgba(0, 0, 0, 1)"), fs)
                il = parse_rgb(fs["inputBorder"] or "")
                ck("② 입력창 1px 경계 대비 ≥3:1", il is not None and cr(over(il), (0, 0, 0)) >= 3.0,
                   {"border": fs["inputBorder"], "cr": round(cr(over(il), (0, 0, 0)), 2) if il else None})
                await shot(pg, os.path.join(TMP, "v3370-390-sheet-cheer.png"))
                await pg.evaluate("() => { const b = document.querySelector('#fcsClose, .fcs-x'); if (b) b.click(); }")
                await pg.wait_for_timeout(600)

            # ---- ③ 새로고침 유지 + 첫 페인트
            await pg.reload(wait_until="domcontentloaded")
            paint = await pg.evaluate("""() => ({ base: document.documentElement.getAttribute('data-base'),
                                                  meta: (document.querySelector('meta[name="theme-color"]') || {}).content,
                                                  bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() })""")
            ck("③ 첫 페인트부터 amoled (#0B1117 깜빡임 없음)", paint["base"] == "amoled" and paint["meta"] == "#000000" and paint["bg"].lower() in ("#000", "#000000"), paint)
            await pg.wait_for_load_state("networkidle")
            await pg.wait_for_timeout(1200)
            st = await pg.evaluate(THEME_STATE)
            ck("③ 새로고침에도 amoled 유지", st["base"] == "amoled", st["base"])

            # ---- ④ 3종 전환
            for base, bgok, metaok in (("black", "#0B1117", "#0B1117"), ("white", "#F7FAFB", "#F7FAFB"), ("amoled", "#000000", "#000000")):
                await pick(pg, base)
                stb, cb = await contrast_block(pg, "④ 390 %s" % base)
                ck("④ %s 적용 (--bg %s · meta %s)" % (base, bgok, metaok),
                   stb["vBg"].lower() == bgok.lower() and stb["meta"] == metaok, {"vBg": stb["vBg"], "meta": stb["meta"]})
                await overflow(pg, "④ 390 %s" % base)
                report["base_" + base] = cb
                if base == "white":
                    await shot(pg, os.path.join(TMP, "v3370-390-sheet-white.png"))
                if base == "black":
                    await shot(pg, os.path.join(TMP, "v3370-390-sheet-black2.png"))
            # NEW 배지: 완전 블랙을 골랐으니 사라짐
            await open_sheet(pg)
            st = await pg.evaluate(THEME_STATE)
            ck("④ NEW 배지는 한 번 고른 뒤 사라짐", st["newHidden"] is True, st["newHidden"])
            await pg.click("#themeClose")
            await pg.wait_for_timeout(300)

            # ---- ⑥ 10개국어
            i18n = await pg.evaluate("""(args) => {
              const out = {};
              args.langs.forEach(l => {
                window.I18N.setLang(l);
                const missing = args.keys.filter(k => window.I18N.keys(l).indexOf(k) < 0);
                const raw = args.keys.filter(k => String(window.I18N.t(k)) === k);
                out[l] = { missing, raw, badge: window.I18N.t('theme.sheetBadge'), label: window.I18N.t('theme.baseAmoled') };
              });
              window.I18N.setLang('ko');
              return out;
            }""", {"langs": LANGS, "keys": NEW_KEYS})
            bad = {l: v for l, v in i18n.items() if v["missing"] or v["raw"]}
            ck("⑥ 10개국어 신규 4키 모두 있음", not bad, json.dumps(bad, ensure_ascii=False)[:400])
            print("   10개국어 라벨:", {l: (i18n[l]["label"], i18n[l]["badge"]) for l in LANGS})

            for l in LANGS:
                await pg.evaluate("(l) => window.I18N.setLang(l)", l)
                await pg.wait_for_timeout(260)
                await open_sheet(pg)
                await sheet_labels_fit(pg, "⑥ %s" % l)
                if l in ("en", "th", "vi"):
                    await shot(pg, os.path.join(TMP, "v3370-390-sheet-%s.png" % l))
                await pg.click("#themeClose")
                await pg.wait_for_timeout(180)
            await pg.evaluate("() => window.I18N.setLang('ko')")
            await pg.wait_for_timeout(300)
            await ctx.close()

            # ================= 1280 PC =================
            ctx3 = await browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
            await ctx3.add_init_script(INIT_HIDE)
            pg3 = await ctx3.new_page()
            pg3.on("console", lambda m: errors.append("console:" + m.text[:160]) if m.type == "error" else None)
            pg3.on("pageerror", lambda e: errors.append("pageerror:" + str(e)[:160]))
            await pg3.goto(BASE + "/", wait_until="networkidle")
            await pg3.wait_for_selector(".appbar", timeout=30000)
            await pg3.wait_for_timeout(1400)
            for base in ("amoled", "black", "white"):
                await pick(pg3, base)
                stp, cp = await contrast_block(pg3, "PC 1280 %s" % base)
                await overflow(pg3, "PC 1280 %s" % base)
                if base == "amoled":
                    await shot(pg3, os.path.join(TMP, "v3370-1280-sheet-amoled.png"))
                    await pg3.click("#themeClose")
                    await pg3.wait_for_timeout(400)
                    await shot(pg3, os.path.join(TMP, "v3370-1280-home-amoled.png"))
                    await open_sheet(pg3)
            await sheet_labels_fit(pg3, "PC 1280")
            await ctx3.close()

            ck("전체 콘솔 오류 0", not errors, json.dumps(errors[:6], ensure_ascii=False))
            await browser.close()
    finally:
        if srv:
            srv.terminate()
            try:
                srv.wait(timeout=5)
            except Exception:
                srv.kill()

    print("\n== v3.37.0 E2E ==\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    for f in FAIL:
        print("  FAIL:", f)
    print("대비 실측:", json.dumps(report, ensure_ascii=False))
    sys.exit(1 if FAIL else 0)


asyncio.run(main())
