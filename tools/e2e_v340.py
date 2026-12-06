"""딮기 시그널 v3.40.0 경기로그 KR 계정 전적 통합 — 로컬 E2E (390 · 1280 × 4개 언어)

    python3 tools/e2e_v340.py

검증
  ① 계정 필터 칩: 전체 + KR 랭크 계정(대표·추가), NA 계정 제외, 칩마다 경기 수
  ② 390px: 칩 한 줄 가로 스크롤(두 줄로 접히지 않음) · 가로 넘침 0
  ③ 경기 행: ts 내림차순 · 모든 행에 계정 배지 · 상대 시간(방금 전/오늘/N주 전)
  ④ 칩 전환: 계정별 경기만 · localStorage 유지(새로고침) · 전체 복귀
  ⑤ 콘솔 오류 0 · 스크린샷(downloads/dk-signal/v340-…)
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
FIX = "/workspace/scratch/v340/fixture"
TMP = "/workspace/scratch/v340"
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)

PASS, FAIL = [], []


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
    env = dict(os.environ, DK_SOLO_DIR=FIX,
               PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-v340.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


async def dismiss_popups(pg):
    for _ in range(14):
        hit = await pg.evaluate("""() => {
          const mod = Array.from(document.querySelectorAll('.lg-modal')).find(m => !m.hidden && m.getBoundingClientRect().width > 0);
          if (!mod) return '';
          const btn = mod.querySelector('.vp-hide, .vp-done, .lg-close');
          if (btn) { btn.click(); return mod.id; }
          mod.hidden = true;
          return mod.id;
        }""")
        if not hit:
            break
        await pg.wait_for_timeout(350)


STATE = """() => {
  const row = document.querySelector('#soloAcctRow');
  const chips = Array.from(document.querySelectorAll('#soloAcctRow .acct-chip'));
  const items = Array.from(document.querySelectorAll('#soloList .si-item'));
  const card = document.querySelector('#soloInlineCard');
  return {
    chips: chips.map(c => ({ text: c.innerText.replace(/\\n/g, ' ').trim(), on: c.classList.contains('is-on'),
                             acct: c.getAttribute('data-acct-filter') })),
    rowH: row ? Math.round(row.getBoundingClientRect().height) : 0,
    rowScrollW: row ? row.scrollWidth : 0,
    rowClientW: row ? row.clientWidth : 0,
    items: items.map(i => {
      const tag = i.querySelector('.acct-tag');
      const rel = i.querySelector('.si-rel');
      const l2 = i.querySelector('.si-l2');
      const champ = i.querySelector('.si-l1 b');
      return { champ: champ ? champ.innerText : '', acct: tag ? tag.innerText.replace(/\\n/g, ' ').trim() : '',
               rel: rel ? rel.innerText : '', when: l2 ? l2.innerText : '' };
    }),
    scope: (document.querySelector('#soloScope') || {}).innerText || '',
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cardW: card ? Math.round(card.getBoundingClientRect().width) : 0
  };
}"""


async def run_lang(browser, lang, width, height):
    ctx = await browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, locale="ko-KR")
    await ctx.add_init_script("""try {
      localStorage.setItem('dk.signal.lang', '%s');
      localStorage.setItem('dk.signal.mypick', 'showmaker');
      const d = new Date();
      const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('dk.signal.supPop.hide.showmaker-9th', ymd);
      localStorage.setItem('dk.signal.supPop.hide.smash-2nd', ymd);
      localStorage.setItem('dk.signal.votePop.hide', ymd);
    } catch (e) {}""" % lang)
    pg = await ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "/?v=340", wait_until="load")
    await pg.wait_for_timeout(1800)
    await dismiss_popups(pg)
    await pg.click('[data-tab="solo"]')
    await pg.wait_for_timeout(900)
    await dismiss_popups(pg)
    await pg.wait_for_selector('#soloList .si-item', timeout=8000)
    st = await pg.evaluate(STATE)
    return ctx, pg, errs, st


async def main():
    srv = start_server()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            for lang in ["ko", "en", "ja", "es"]:
                for width, height in [(390, 844), (1280, 900)]:
                    ctx, pg, errs, st = await run_lang(browser, lang, width, height)
                    tag = "%s-%s" % (lang, width)
                    texts = [c["text"] for c in st["chips"]]
                    ck("[%s] 칩 3개(전체 + 판 있는 KR 계정 2)" % tag, len(st["chips"]) == 3, texts)
                    ck("[%s] 해외·0판 계정 칩 없음" % tag, not any("Sonny" in t or "DWG KIA" in t for t in texts), texts)
                    ck("[%s] 칩 경기 수(7/5/2)" % tag,
                       any("7" in t for t in texts) and any("5" in t for t in texts) and any("2" in t for t in texts),
                       texts)
                    ck("[%s] 안내문 KR 통합" % tag, ("KR" in st["scope"]) and ("NA" not in st["scope"]), st["scope"])
                    ck("[%s] 경기 7판" % tag, len(st["items"]) == 7, len(st["items"]))
                    ck("[%s] 최신순(대표 2판 → 추가 5판)" % tag,
                       all("ShowMaker" in i["acct"] for i in st["items"][:2]) and all("MIDKING" in i["acct"] for i in st["items"][2:]),
                       [(i["acct"], i["when"]) for i in st["items"][:3]])
                    ck("[%s] 모든 행에 계정 배지" % tag, all(i["acct"] for i in st["items"]),
                       [i["acct"] for i in st["items"][:3]])
                    ck("[%s] 상대 시간(최근=오늘·방금 전 / 오래된=주)" % tag,
                       st["items"][0]["rel"] != "" and st["items"][-1]["rel"] != "" and st["items"][0]["rel"] != st["items"][-1]["rel"],
                       [(i["rel"]) for i in st["items"]])
                    ck("[%s] 가로 넘침 0" % tag, st["over"] == 0, st["over"])
                    if width == 390:
                        ck("[%s] 칩 한 줄(높이 ≤ 40)" % tag, 0 < st["rowH"] <= 40, st["rowH"])
                        ck("[%s] 칩 줄 가로 스크롤" % tag, st["rowScrollW"] > st["rowClientW"], (st["rowScrollW"], st["rowClientW"]))
                    card = await pg.query_selector('#soloInlineCard')
                    await card.scroll_into_view_if_needed()
                    await pg.wait_for_timeout(200)
                    await pg.screenshot(path=OUT + "/v340-%s-matchlog.png" % tag, full_page=False)
                    # ── 칩 전환: DK ShowMaker 만 ──
                    idx = next(i for i, c in enumerate(st["chips"]) if "DK ShowMaker" in c["acct"] or "DK ShowMaker" in c["text"])
                    await pg.click('#soloAcctRow .acct-chip:nth-of-type(%d)' % (idx + 1))
                    await pg.wait_for_timeout(500)
                    st2 = await pg.evaluate(STATE)
                    ck("[%s] 계정 칩 전환 → 2판" % tag, len(st2["items"]) == 2, len(st2["items"]))
                    ck("[%s] 전환 후 그 계정 행만" % tag, all("DK ShowMaker" in i["acct"] for i in st2["items"]),
                       [i["acct"] for i in st2["items"]])
                    ck("[%s] 선택 칩 표시" % tag, any(c["on"] and "ShowMaker" in (c["acct"] or "") for c in st2["chips"]),
                       [c for c in st2["chips"] if c["on"]])
                    # ── 새로고침 유지 ──
                    await pg.reload(wait_until="load")
                    await pg.wait_for_timeout(1600)
                    await dismiss_popups(pg)
                    await pg.click('[data-tab="solo"]')
                    await pg.wait_for_timeout(600)
                    st3 = await pg.evaluate(STATE)
                    ck("[%s] 새로고침 후 계정 필터 유지" % tag,
                       any(c["on"] and "ShowMaker" in (c["acct"] or "") for c in st3["chips"]) and len(st3["items"]) == 2,
                       [c for c in st3["chips"] if c["on"]])
                    # ── 전체 복귀 ──
                    await pg.click('#soloAcctRow .acct-chip[data-acct-filter="all"]')
                    await pg.wait_for_timeout(400)
                    st4 = await pg.evaluate(STATE)
                    ck("[%s] 전체 복귀 7판" % tag, len(st4["items"]) == 7, len(st4["items"]))
                    if width == 390:
                        await pg.screenshot(path=OUT + "/v340-%s-filtered.png" % tag, full_page=False)
                    ck("[%s] 콘솔 오류 0" % tag, len(errs) == 0, errs[:4])
                    await ctx.close()

            # PC 1280 스크린샷 한 장 더 (경기로그 카드 전체)
            ctx, pg, errs, st = await run_lang(browser, "ko", 1280, 1000)
            el = await pg.query_selector('#soloInlineCard')
            await el.screenshot(path=OUT + "/v340-card-1280.png")
            await ctx.close()
            await browser.close()
    finally:
        if srv:
            srv.terminate()
    print("\n== v3.40 e2e == %d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
