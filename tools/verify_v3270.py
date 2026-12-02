"""v3.27.0 검증 — 부계정 표시(2차 시안)와 팝업 집계 비콘

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
    NODE_BIN=/workspace/.tools/node-v22.14.0-linux-x64/bin/node python3 tools/verify_v3270.py

확인하는 것
  A) 정적 — package.json·/api/config 3.27.0 · sw 캐시 v42 · 24계정 · 10개국어 키 일치
  B) 홈 — 부계정(Smash#KR2) 인게임 카드에 앰버 '부계정 · Smash#KR2' 배지 · 5인 보드 '부계정' 칩
  C) 경기로그 — '계정' 줄 부계정 칩 + '다른 계정 4 ▾' 펼침(4개 중 부계정 3)
  D) 지난 알림 — 부계정 알림에 배지
  E) 팝업 집계 — 서포트/투표 팝업 open·click·hide 가 /api/pop 으로 전송
  F) 영어 로케일 — acct 문구가 번역됨(한국어 잔여 없음)
결과물: /workspace/downloads/dk-signal/_v3270-local-*.png
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

PORT = 8797
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:600]))


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.tools/node-v22.14.0-linux-x64/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env.update({
        "PORT": str(PORT), "DK_ALT_FAKE": "1", "DK_SOLO_FIXTURE": "1",
        "DK_FIXTURE": "none", "DK_LIVE_FAKE": "off", "DK_ALLOW_MEMORY_STORE": "1"
    })
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise RuntimeError("server failed: " + out.decode("utf-8", "replace")[:2000])


def poplog():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/__poplog", timeout=3) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return []


def pops(entries, pop_id, event):
    n = 0
    for e in entries:
        try:
            body = json.loads(e.get("body") or "{}")
        except Exception:
            continue
        if body.get("popId") == pop_id and body.get("event") == event:
            n += 1
    return n


def static_checks():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    check("package.json 3.27.0", pkg.get("version") == "3.27.0", pkg.get("version"))
    check("package.json 설명 v3.27.0 시작", str(pkg.get("description", "")).startswith("v3.27.0:"), str(pkg.get("description"))[:40])
    cfg = (ROOT / "api" / "config.js").read_text(encoding="utf-8")
    check("/api/config VERSION 3.27.0", "const VERSION = '3.27.0';" in cfg)
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    check("sw.js 캐시 dk-signal-v42", "const CACHE = 'dk-signal-v42';" in sw)

    js = """
    const { allAccounts, PLAYERS } = require('./api/_lib/players');
    const a = allAccounts();
    const kr = a.filter(x => x.region === 'KR').length;
    const na = a.filter(x => x.region === 'NA').length;
    const euw = a.filter(x => x.region === 'EUW').length;
    const act = a.filter(x => x.active).length;
    const band = { A: a.filter(x => x.band === 'A').length, B: a.filter(x => x.band === 'B').length, C: a.filter(x => x.band === 'C').length };
    console.log(JSON.stringify({ n: a.length, kr, na, euw, act, band, players: PLAYERS.length }));
    """
    out = subprocess.run([node_bin(), "-e", js], cwd=str(ROOT), capture_output=True, text=True)
    try:
        info = json.loads(out.stdout.strip().splitlines()[-1])
    except Exception:
        info = {}
    check("5인 24계정", info.get("n") == 24, out.stdout + out.stderr[:200])
    check("KR 15 · NA 6 · EUW 3", (info.get("kr"), info.get("na"), info.get("euw")) == (15, 6, 3), info)
    check("선수마다 지금 쓰는 계정 1개", info.get("act") == 5, info.get("act"))
    check("수집 묶음 A 5 · B 4 · C 15", info.get("band") == {"A": 5, "B": 4, "C": 15}, info.get("band"))

    js2 = """
    const fs=require('fs'),vm=require('vm');
    const src=fs.readFileSync('i18n.js','utf8'); const win={};
    const ctx={window:win,document:{documentElement:{setAttribute(){},getAttribute(){return 'ko';},lang:'ko'},title:'',querySelector(){return null;}},localStorage:{getItem(){return null;},setItem(){}},navigator:{languages:['ko'],language:'ko'}};
    vm.createContext(ctx); vm.runInContext(src,ctx);
    const I=win.I18N, langs=I.LANGS.map(l=>l.code), base=I.keys('ko');
    const bad=langs.filter(l=>{const k=I.keys(l);return base.some(x=>!k.includes(x))||k.some(x=>!base.includes(x));});
    const keys=['acct.main','acct.alt','acct.lead','acct.live','acct.more','acct.none','acct.allNote','acct.rowAria','solo.metaAcct','nf.igNameAlt'];
    const miss=langs.filter(l=>keys.some(k=>!I.keys(l).includes(k)));
    console.log(JSON.stringify({langs, n:base.length, bad, miss}));
    """
    out2 = subprocess.run([node_bin(), "-e", js2], cwd=str(ROOT), capture_output=True, text=True)
    try:
        i18 = json.loads(out2.stdout.strip().splitlines()[-1])
    except Exception:
        i18 = {}
    check("10개국어", len(i18.get("langs") or []) == 10, i18.get("langs"))
    check("10개국어 키 일치", i18.get("bad") == [], i18.get("bad"))
    check("새 계정 키 10개국어 모두 있음", i18.get("miss") == [], i18.get("miss"))


async def wait_ready(page):
    await page.wait_for_function("() => { const el = document.getElementById('igHomeCard'); return el && !el.hidden; }", timeout=15000)


async def dismiss_popups(page):
    """진입 팝업(서포트 1/2 → 2/2 → 투표)을 모두 '오늘 하루 보지 않기'로 닫습니다."""
    await page.wait_for_timeout(1900)   # 앱 진입 팝업은 0.9초 뒤에 뜹니다.
    for _ in range(6):
        st = await page.evaluate("""() => {
          const sup = document.getElementById('supPop');
          const vote = document.getElementById('votePop');
          return { sup: !!sup && !sup.hidden, vote: !!vote && !vote.hidden };
        }""")
        if st.get("sup"):
            await page.evaluate("""() => { const b = document.getElementById('supPopHide'); if (b) b.click(); }""")
            await page.wait_for_timeout(550)
            continue
        if st.get("vote"):
            await page.evaluate("""() => { const b = document.getElementById('votePopHide'); if (b) b.click(); }""")
            await page.wait_for_timeout(450)
            continue
        break
    await page.wait_for_timeout(200)


async def open_page(browser, errors, lang=None):
    ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                    locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
    if lang:
        await ctx.add_init_script(f"try{{localStorage.setItem('dk.signal.lang', {json.dumps(str(lang))});}}catch(e){{}}")
    page = await ctx.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
    return ctx, page


async def main():
    static_checks()
    server = start_server()
    errors = []
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(args=["--no-sandbox"])
            ctx, page = await open_page(browser, errors)
            await page.goto(BASE, wait_until="domcontentloaded")
            await wait_ready(page)
            await dismiss_popups(page)

            # ---- A) 홈: 인게임 카드 부계정 배지 ----
            ig_head = await page.evaluate("""() => {
              const card = document.getElementById('igHomeCard');
              const tag = card && card.querySelector('.acct-tag.is-alt');
              const head = card && card.querySelector('.hc-title');
              return { tag: tag ? tag.innerText.trim() : '', head: head ? head.innerText.trim() : '',
                       cls: tag ? tag.className : '', color: tag ? getComputedStyle(tag).color : '' };
            }""")
            check("홈 인게임 카드 부계정 배지", "부계정" in ig_head["tag"] and "Smash#KR2" in ig_head["tag"], ig_head)
            check("홈 인게임 카드 배지 앰버(is-alt)", "is-alt" in ig_head["cls"], ig_head["cls"])
            check("홈 인게임 카드 제목은 스매쉬", "스매쉬" in ig_head["head"], ig_head["head"])
            board = await page.evaluate("""() => {
              const el = document.querySelector('.hm-block-board .hr-acct');
              const rows = Array.from(document.querySelectorAll('.hm-block-board .hr-acct')).map(e => e.innerText.trim());
              return { text: el ? el.innerText.trim() : '', n: rows.length, rows };
            }""")
            check("5인 보드 부계정 잔글씨", board["text"] == "부계정", board)
            await page.screenshot(path=str(OUT / "_v3270-local-home.png"))

            # ---- B) 경기로그: 계정 줄 · 다른 계정 펼침 ----
            await page.click('.tab[data-tab="solo"]')
            await page.wait_for_timeout(400)
            await page.click('#pillsSolo [data-player="smash"]')
            await page.wait_for_timeout(500)
            row = await page.evaluate("""() => {
              const host = document.getElementById('soloAcctRow');
              const chip = host && host.querySelector('.acct-chip');
              const more = host && host.querySelector('.acct-more');
              return { text: host ? host.innerText.replace(/\\s+/g, ' ').trim() : '',
                       chip: chip ? chip.innerText.replace(/\\s+/g,' ').trim() : '',
                       chipCls: chip ? chip.className : '',
                       more: more ? more.innerText.trim() : '',
                       meta: (document.getElementById('soloMeta2') || {}).innerText || '' };
            }""")
            check("계정 줄 부계정 칩", "부계정" in row["chip"] and "Smash#KR2" in row["chip"], row)
            check("계정 칩 앰버(is-alt·is-on)", "is-alt" in row["chipCls"] and "is-on" in row["chipCls"], row["chipCls"])
            check("다른 계정 4 ▾ 버튼", "다른 계정 4" in row["more"], row["more"])
            check("계정 줄 메타는 티어·전적", "마스터" in row["meta"] and "승" in row["meta"] and "Smash#KR2" not in row["meta"], row["meta"])
            await page.click('[data-acct-all]')
            await page.wait_for_timeout(300)
            allrows = await page.evaluate("""() => {
              const box = document.querySelector('.acct-all');
              const items = box ? Array.from(box.querySelectorAll('li')) : [];
              return { n: items.length, roles: Array.from(box ? box.querySelectorAll('.aa-role.is-alt') : []).length,
                       text: box ? box.innerText.replace(/\\s+/g,' ').trim() : '',
                       on: box ? Array.from(box.querySelectorAll('li.is-on')).length : 0 };
            }""")
            check("다른 계정 펼침 4줄", allrows["n"] == 4, allrows)
            check("펼친 목록 부계정 3개", allrows["roles"] == 3, allrows["roles"])
            check("펼친 목록에 지금 계정 표시 1개", allrows["on"] == 1, allrows["on"])
            check("펼친 목록에 해외 계정 포함", "NA" in allrows["text"], allrows["text"])
            await page.screenshot(path=str(OUT / "_v3270-local-solo.png"))

            # ---- C) 지난 알림: 부계정 배지 ----
            await page.click('#notifBell')
            await page.wait_for_timeout(500)
            nf = await page.evaluate("""() => {
              const list = document.getElementById('nfList');
              const tag = list && list.querySelector('.acct-tag.is-alt');
              const first = list && list.querySelector('.nf-item, .nf-row, li');
              return { tag: tag ? tag.innerText.replace(/\\s+/g,' ').trim() : '', text: list ? list.innerText.replace(/\\s+/g,' ').slice(0, 200) : '' };
            }""")
            check("지난 알림 부계정 배지", "부계정" in nf["tag"] and "Smash#KR2" in nf["tag"], nf)
            await page.screenshot(path=str(OUT / "_v3270-local-notif.png"))
            await ctx.close()

            # ---- D) 팝업 집계 비콘 (새 기기 · 새 팝업) ----
            ctx2, page2 = await open_page(browser, errors)
            await page2.goto(BASE, wait_until="domcontentloaded")
            await page2.wait_for_timeout(2500)   # 진입 팝업(서포트 1/2)이 뜰 때까지
            sup_open = await page2.evaluate("""() => {
              const m = document.getElementById('supPop'); const t = document.getElementById('supPopTitleText');
              return { open: !!m && !m.hidden, title: t ? t.innerText.trim() : '' };
            }""")
            check("진입 서포트 팝업 열림", sup_open["open"], sup_open)
            logs = poplog()
            check("서포트 open 비콘", pops(logs, "showmaker-9th", "open") >= 1, logs[-3:])
            # '보러 가기' 클릭 → 새 탭은 닫고 click 비콘 확인
            if sup_open["open"]:
                try:
                    async with page2.expect_popup(timeout=4000) as pop_info:
                        await page2.click("#supPopGo")
                    popup = await pop_info.value
                    await popup.close()
                except Exception:
                    pass
                await page2.wait_for_timeout(400)
            logs = poplog()
            check("서포트 click 비콘", pops(logs, "showmaker-9th", "click") >= 1, logs[-3:])
            if sup_open["open"]:
                await page2.evaluate("""() => { const b = document.getElementById('supPopHide'); if (b) b.click(); }""")
                await page2.wait_for_timeout(600)
            logs = poplog()
            check("서포트 hide 비콘", pops(logs, "showmaker-9th", "hide") >= 1, logs[-3:])
            # 다음 서포트(2/2)로 이어지고, 그것도 숨기면 투표 팝업이 뜹니다.
            state2 = await page2.evaluate("""() => {
              const sup = document.getElementById('supPop'); const vote = document.getElementById('votePop');
              const t = document.getElementById('supPopTitleText');
              return { sup: !!sup && !sup.hidden, vote: !!vote && !vote.hidden, title: t ? t.innerText.trim() : '' };
            }""")
            if state2["sup"]:
                await page2.evaluate("""() => { const b = document.getElementById('supPopHide'); if (b) b.click(); }""")
                await page2.wait_for_timeout(700)
            logs = poplog()
            check("두 번째 서포트(스매쉬) open 비콘", pops(logs, "smash-2nd", "open") >= 1 or pops(logs, "smash-2nd", "hide") >= 1, logs[-4:])
            vote_state = await page2.evaluate("""() => {
              const m = document.getElementById('votePop');
              return { open: !!m && !m.hidden, links: document.querySelectorAll('#votePopList a.vp-go').length };
            }""")
            if not vote_state["open"]:
                await page2.evaluate("""() => { const b = document.querySelector('.tab[data-tab="feed"]'); if (b) b.click(); }""")
                await page2.wait_for_timeout(300)
                await page2.evaluate("window.scrollTo(0,0)")
            logs = poplog()
            check("투표 팝업 open 비콘", pops(logs, "vote", "open") >= 1, logs[-4:])
            if vote_state["open"] and vote_state["links"]:
                try:
                    async with page2.expect_popup(timeout=4000) as vpop:
                        await page2.click("#votePopList a.vp-go")
                except Exception:
                    pass
                else:
                    vp = await vpop.value
                    await vp.close()
                await page2.wait_for_timeout(400)
                logs = poplog()
                check("투표 click 비콘", pops(logs, "vote", "click") >= 1, logs[-4:])
                await page2.evaluate("""() => { const b = document.getElementById('votePopHide'); if (b) b.click(); }""")
                await page2.wait_for_timeout(500)
                logs = poplog()
                check("투표 hide 비콘", pops(logs, "vote", "hide") >= 1, logs[-4:])
            check("비콘 Content-Type 은 text/plain", any((e.get("contentType") or "").startswith("text/plain") for e in logs), [e.get("contentType") for e in logs][:4])
            await ctx2.close()

            # ---- E) 영어 로케일 ----
            ctx3, page3 = await open_page(browser, errors, lang="en")
            await page3.goto(BASE, wait_until="domcontentloaded")
            await wait_ready(page3)
            await dismiss_popups(page3)
            await page3.click('.tab[data-tab="solo"]')
            await page3.wait_for_timeout(400)
            await page3.click('#pillsSolo [data-player="smash"]')
            await page3.wait_for_timeout(500)
            en_row = await page3.evaluate("""() => {
              const host = document.getElementById('soloAcctRow');
              return host ? host.innerText.replace(/\\s+/g,' ').trim() : '';
            }""")
            check("EN 계정 줄 번역", "Alt" in en_row and "more accounts" in en_row, en_row)
            check("EN 계정 줄에 한국어 잔여 없음", "부계정" not in en_row and "다른 계정" not in en_row, en_row)
            await page3.screenshot(path=str(OUT / "_v3270-local-solo-en.png"))
            await ctx3.close()
            await browser.close()
    finally:
        server.terminate()

    check("콘솔 오류 0", len(errors) == 0, errors[:5])
    print()
    ok = sum(1 for _, v in results if v)
    print(f"== verify_v3270 == {ok}/{len(results)} passed")
    if ok != len(results):
        print("failed:", [n for n, v in results if not v])
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
