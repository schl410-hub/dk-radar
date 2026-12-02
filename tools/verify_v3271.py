"""v3.27.1 검증 — 10인 상세 with/vs 팀 기준 + 경기로그 계정 목록 제거

    cd work/dk-radar
    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu \
    NODE_BIN=/workspace/.tools/node-v22.14.0-linux-x64/bin/node python3 tools/verify_v3271.py

확인하는 것
  A) 정적 — package.json·/api/config 3.27.1 · sw 캐시 v43 · 10개국어 solo.siWithPro · 계정 목록 UI 흔적 0
  B) 서버 — solodetail.decorate 가 참가자마다 teamId(100/200)를 남기는지
  C) 도란 12.02 23:34 암베사 — 위쪽 배지 🤝 with 커즈, 10인 상세 커즈 줄도 'with 커즈'(민트)
  D) 스매쉬 12.03 03:45 베인 — 10인 상세 리헨즈 줄 'with 리헨즈'(민트)
  E) 쇼메이커 10.15 02:29 애니비아 — 적군 기인 'vs 기인'(골드) · 같은 팀 쵸비 'with 쵸비'(민트)
  F) 5인 전원 — 경기로그 '계정' 줄에 '다른 계정 N ▾' 버튼·전체 계정 목록 없음(지금 쓰는 계정 배지만)
  G) 인게임 — 10인 그리드가 같은 팀/상대 팀으로 갈리고 배지도 같은 기준(with 페이커 · vs 쵸비)
  H) 콘솔 오류 0

데이터: tools/fixtures/v3271 (2026-12-03 05:28 라이브 /api/solo 응답 · 판 상세 그대로)
결과물: /workspace/downloads/dk-signal/_v3271-local-*.png
"""
import asyncio
import json
import os
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX = ROOT / "tools" / "fixtures" / "v3271"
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


def start_server(port, extra_env=None):
    env = dict(os.environ)
    env.update({
        "PORT": str(port), "DK_FIXTURE": "none", "DK_LIVE_FAKE": "off",
        "DK_ALLOW_MEMORY_STORE": "1", "DK_SOLO_DIR": str(FIX)
    })
    if extra_env:
        env.update(extra_env)
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    base = f"http://127.0.0.1:{port}/index.html"
    for _ in range(150):
        try:
            urllib.request.urlopen(base, timeout=1)
            return proc, base
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise RuntimeError("server failed: " + out.decode("utf-8", "replace")[:2000])


def static_checks():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    check("package.json 3.27.1", pkg.get("version") == "3.27.1", pkg.get("version"))
    check("package.json 설명 v3.27.1 시작", str(pkg.get("description", "")).startswith("v3.27.1:"), str(pkg.get("description"))[:40])
    cfg = (ROOT / "api" / "config.js").read_text(encoding="utf-8")
    check("/api/config VERSION 3.27.1", "const VERSION = '3.27.1';" in cfg)
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    check("sw.js 캐시 dk-signal-v43", "const CACHE = 'dk-signal-v43';" in sw)

    app = (ROOT / "app.js").read_text(encoding="utf-8")
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    leftovers = []
    for name, text in (("app.js", app), ("styles.css", css), ("index.html", html)):
        for token in ("acct-more", "acct-all", "data-acct-all", "acctOpen"):
            if token in text:
                leftovers.append(name + ":" + token)
    check("'다른 계정' 버튼·목록 흔적 0", leftovers == [], leftovers)
    check("서버는 계정 목록을 계속 내려줌(acctTotal)", "acctTotal" in app, "")

    js = """
    const fs=require('fs'),vm=require('vm');
    const src=fs.readFileSync('i18n.js','utf8'); const win={};
    const ctx={window:win,document:{documentElement:{setAttribute(){},getAttribute(){return 'ko';},lang:'ko'},title:'',querySelector(){return null;}},localStorage:{getItem(){return null;},setItem(){}},navigator:{languages:['ko'],language:'ko'}};
    vm.createContext(ctx); vm.runInContext(src,ctx);
    const I=win.I18N, langs=I.LANGS.map(l=>l.code), base=I.keys('ko');
    const bad=langs.filter(l=>{const k=I.keys(l);return base.some(x=>!k.includes(x))||k.some(x=>!base.includes(x));});
    const vals=langs.map(l=>I.t('solo.siWithPro',{pro:'커즈'},l));
    const vs=langs.map(l=>I.t('solo.siVsPro',{pro:'커즈'},l));
    console.log(JSON.stringify({langs, n:base.length, bad, vals, vs}));
    """
    out = subprocess.run([node_bin(), "-e", js], cwd=str(ROOT), capture_output=True, text=True)
    try:
        i18 = json.loads(out.stdout.strip().splitlines()[-1])
    except Exception:
        i18 = {}
        print(out.stdout[-500:], out.stderr[-500:])
    check("10개국어", len(i18.get("langs") or []) == 10, i18.get("langs"))
    check("10개국어 키 일치", i18.get("bad") == [], i18.get("bad"))
    check("10개국어 모두 solo.siWithPro 있음", i18.get("vals") and all(v and "커즈" in v for v in i18["vals"]), i18.get("vals"))
    check("10개국어 모두 solo.siVsPro 있음", i18.get("vs") and all(v and "커즈" in v for v in i18["vs"]), i18.get("vs"))

    js2 = """
    const fs=require('fs');
    const sd=require('./api/_lib/solodetail');
    const {proForRiotId}=require('./api/_lib/pros');
    const raw=JSON.parse(fs.readFileSync('tools/fixtures/match-v5-solo.json','utf8'));
    const d=sd.decorate(sd.normalize(raw), {}, proForRiotId);
    const blue=d.blue.players, red=d.red.players, rows=[...blue,...red];
    const bad=rows.filter(r=>r.teamId!==100&&r.teamId!==200).length;
    const wrong=blue.filter(r=>r.teamId!==100).length+red.filter(r=>r.teamId!==200).length;
    const pros=rows.filter(r=>r.pro).map(r=>r.name+'@'+r.teamId);
    console.log(JSON.stringify({n:rows.length,bad,wrong,pros}));
    """
    out2 = subprocess.run([node_bin(), "-e", js2], cwd=str(ROOT), capture_output=True, text=True)
    try:
        det = json.loads(out2.stdout.strip().splitlines()[-1])
    except Exception:
        det = {}
        print(out2.stdout[-500:], out2.stderr[-500:])
    check("10인 상세 참가자 10명 모두 teamId", det.get("n") == 10 and det.get("bad") == 0, det)
    check("10인 상세 팀 블록과 teamId 일치", det.get("wrong") == 0, det)


async def wait_ready(page):
    await page.wait_for_function(
        "() => { const l = document.getElementById('soloList'); return l && l.querySelector('.si-item'); }",
        timeout=25000)


async def dismiss_popups(page):
    await page.wait_for_timeout(1900)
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


async def select_player(page, key):
    await page.click(f'#pillsSolo [data-player="{key}"]')
    await page.wait_for_timeout(450)


async def open_match(page, hhmm):
    """경기로그 목록에서 시각(hh:mm)이 맞는 판을 펼치고, 10명 상세가 로드될 때까지 기다립니다."""
    found = await page.evaluate("""(t) => {
        const items = Array.from(document.querySelectorAll('#soloList .si-item'));
        const it = items.filter(el => { const h = el.querySelector('.si-head'); return h && h.innerText.indexOf(t) > -1; })[0];
        if (!it) return '';
        const head = it.querySelector('.si-head');
        if (!it.classList.contains('is-open')) head.click();
        return head.innerText.replace(/\\s+/g, ' ').trim();
    }""", hhmm)
    if not found:
        return "", []
    try:
        await page.wait_for_function(
            "() => { const b = document.querySelector('.si-item.is-open .si-body'); return b && b.querySelectorAll('.si-prow').length === 10; }",
            timeout=12000)
    except Exception:
        return found, []
    return found, await page.evaluate("""() => {
        const item = document.querySelector('.si-item.is-open');
        const tags = Array.from(item.querySelectorAll('.si-l1 .mu')).map(e => ({ t: e.innerText.trim(), cls: e.className }));
        const rows = Array.from(item.querySelectorAll('.si-prow')).map(r => {
            const nm = r.querySelector('.si-nm');
            const badges = Array.from(r.querySelectorAll('.si-badge')).map(b => ({
                t: b.innerText.trim(), cls: b.className,
                color: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor
            }));
            return { name: nm ? nm.innerText.replace(/\\s+/g, ' ').trim() : '', badges };
        });
        const teams = Array.from(item.querySelectorAll('.si-team')).map(t => t.className);
        return { tags, rows, teams };
    }""")


def row_of(detail, name):
    for r in detail.get("rows") or []:
        if name in r["name"]:
            return r
    return None


def badge_of(row, text):
    for b in (row or {}).get("badges") or []:
        if b["t"] == text:
            return b
    return None


async def main():
    static_checks()
    errors = []
    plain, base = start_server(8811)
    ingame, base_ig = start_server(8812, {"DK_INGAME_FAKE": "1"})
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(args=["--no-sandbox"])

            # ---------- B~F) 경기로그 ----------
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            await page.goto(base, wait_until="domcontentloaded")
            await wait_ready(page)
            await dismiss_popups(page)
            await page.click('.tab[data-tab="solo"]')
            await page.wait_for_timeout(500)
            await wait_ready(page)

            # ---- F) 5인 전원: 계정 줄에 다른 계정 버튼·목록 없음 ----
            for key, want in (("doran", "본계정"), ("kanavi", "본계정"), ("showmaker", "본계정"),
                              ("smash", "부계정"), ("delight", "본계정")):
                await select_player(page, key)
                info = await page.evaluate("""() => {
                    const host = document.getElementById('soloAcctRow');
                    const chip = host && host.querySelector('.acct-chip');
                    return {
                        text: host ? host.innerText.replace(/\\s+/g, ' ').trim() : '',
                        chip: chip ? chip.innerText.replace(/\\s+/g, ' ').trim() : '',
                        chipCls: chip ? chip.className : '',
                        more: host ? host.querySelectorAll('.acct-more, .acct-all, [data-acct-all]').length : -1,
                        chips: host ? host.querySelectorAll('.acct-chip').length : -1
                    };
                }""")
                check(f"{key} 계정 줄 다른 계정 버튼·목록 없음", info["more"] == 0 and info["chips"] == 1, info)
                check(f"{key} 계정 줄 지금 계정 배지만", want in info["text"] and info["chips"] == 1, info["text"])
            await page.screenshot(path=str(OUT / "_v3271-local-acctrow.png"))

            # ---- C) 도란 12.02 23:34 암베사 ----
            await select_player(page, "doran")
            head, d1 = await open_match(page, "23:34")
            check("도란 암베사 판 펼침", bool(head) and d1.get("rows") is not None, head)
            check("도란 10인 상세 10명", len(d1.get("rows") or []) == 10, len(d1.get("rows") or []))
            check("도란 판 위쪽 배지 🤝 with 커즈", any("with 커즈" in t["t"] for t in d1.get("tags") or []), d1.get("tags"))
            cuzz = row_of(d1, "Cuzz")
            cb = badge_of(cuzz, "with 커즈")
            check("도란 판 10인 상세 커즈 = 'with 커즈'", bool(cb), cuzz)
            check("커즈 배지 민트(is-with) + 색", bool(cb) and "is-with" in cb["cls"] and cb["color"] == "rgb(134, 239, 243)", cb)
            check("도란 판 10인 상세에 'vs 커즈' 없음", badge_of(cuzz, "vs 커즈") is None, cuzz)
            check("도란 판 같은 팀(레드) 두 명 표시", sum(1 for r in d1["rows"] if r["name"].startswith(("어리고싶다", "Cuzz"))) == 2, [r["name"] for r in d1["rows"]])
            await page.evaluate("""() => { const it = document.querySelector('.si-item.is-open'); if (it) it.scrollIntoView({block: 'center'}); }""")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / "_v3271-local-doran.png"))

            # ---- D) 스매쉬 12.03 03:45 베인 ----
            await select_player(page, "smash")
            head, d2 = await open_match(page, "03:45")
            check("스매쉬 베인 판 펼침", bool(head), head)
            check("스매쉬 판 위쪽 배지 with 리헨즈", any("with 리헨즈" in t["t"] for t in d2.get("tags") or []), d2.get("tags"))
            leh = row_of(d2, "Lehends")
            lb = badge_of(leh, "with 리헨즈")
            check("스매쉬 판 10인 상세 리헨즈 = 'with 리헨즈'", bool(lb), leh)
            check("리헨즈 배지 민트(is-with)", bool(lb) and "is-with" in lb["cls"], lb)
            check("스매쉬 판에 'vs 리헨즈' 없음", badge_of(leh, "vs 리헨즈") is None, leh)
            await page.evaluate("""() => { const it = document.querySelector('.si-item.is-open'); if (it) it.scrollIntoView({block: 'center'}); }""")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / "_v3271-local-smash.png"))

            # ---- E) 쇼메이커 10.15 02:29 애니비아 (적군 기인 · 같은 팀 쵸비) ----
            await select_player(page, "showmaker")
            head, d3 = await open_match(page, "02:29")
            check("쇼메이커 애니비아 판 펼침", bool(head), head)
            kiin = row_of(d3, "kiin")
            kb = badge_of(kiin, "vs 기인")
            check("쇼메이커 판 기인(적군) = 'vs 기인'", bool(kb), kiin)
            check("기인 배지 골드(is-pro만)", bool(kb) and "is-with" not in kb["cls"] and kb["color"] == "rgb(255, 196, 107)", kb)
            chovy = row_of(d3, "허거덩")
            chb = badge_of(chovy, "with 쵸비")
            check("쇼메이커 판 쵸비(같은 팀) = 'with 쵸비'", bool(chb) and "is-with" in chb["cls"], chovy)
            check("쇼메이커 판 위쪽 배지 vs 기인 · with 쵸비", sorted(t["t"] for t in d3.get("tags") or []) == sorted(["⚔️ vs 기인", "🤝 with 쵸비"]), d3.get("tags"))
            await page.evaluate("""() => { const it = document.querySelector('.si-item.is-open'); if (it) it.scrollIntoView({block: 'center'}); }""")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / "_v3271-local-showmaker.png"))
            await ctx.close()

            # ---------- G) 인게임 10인 (Spectator) ----------
            ctx2 = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                             locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            page2 = await ctx2.new_page()
            page2.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page2.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            await page2.goto(base_ig, wait_until="domcontentloaded")
            # 홈 인게임 카드의 '지금 판 10인 보기 →'(data-ig-log) 를 누르면 경기로그의 인게임 섹션으로 갑니다.
            await page2.wait_for_function(
                "() => { const c = document.getElementById('igHomeCard'); return c && !c.hidden && c.querySelector('[data-ig-log]'); }",
                timeout=25000)
            await page2.evaluate("""() => { const b = document.querySelector('#igHomeCard [data-ig-log]'); if (b) b.click(); }""")
            await page2.wait_for_timeout(1500)
            ig = await page2.evaluate("""() => {
                const card = document.getElementById('logIgCard');
                if (!card || card.hidden) return { open: false };
                const tags = Array.from(card.querySelectorAll('.log-ig-vs .ig-vs')).map(e => ({ t: e.innerText.trim(), cls: e.className }));
                const ally = card.querySelector('.lg-team.is-ally');
                const enemy = card.querySelector('.lg-team.is-enemy');
                const names = (el) => el ? Array.from(el.querySelectorAll('.lg-who')).map(e => e.innerText.trim()) : [];
                return { open: true, tags, ally: names(ally), enemy: names(enemy),
                         allyRows: ally ? ally.querySelectorAll('.lg-p').length : 0,
                         enemyRows: enemy ? enemy.querySelectorAll('.lg-p').length : 0 };
            }""")
            check("인게임 10인 섹션 열림", ig.get("open"), ig)
            check("인게임 10인 같은 팀 5 · 상대 팀 5", ig.get("allyRows") == 5 and ig.get("enemyRows") == 5, ig)
            check("인게임 같은 팀에 페이커", any("페이커" in n for n in ig.get("ally") or []), ig.get("ally"))
            check("인게임 상대 팀에 쵸비", any("쵸비" in n for n in ig.get("enemy") or []), ig.get("enemy"))
            check("인게임 배지 with 페이커", any(t["t"].startswith("🤝 with 페이커") and "is-with" in t["cls"] for t in ig.get("tags") or []), ig.get("tags"))
            check("인게임 배지 vs 쵸비", any(t["t"].startswith("⚔️ vs 쵸비") and "is-with" not in t["cls"] for t in ig.get("tags") or []), ig.get("tags"))
            await page2.screenshot(path=str(OUT / "_v3271-local-ingame.png"))
            await ctx2.close()
            await browser.close()
    finally:
        plain.terminate()
        ingame.terminate()

    check("콘솔 오류 0", errors == [], errors[:5])

    ok = sum(1 for _, passed in results if passed)
    print(f"\n== v3.27.1 verify == {ok}/{len(results)}")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
