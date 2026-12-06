"""딮기 관리자 v2.11 🎵 노래 추천 — 로컬 E2E (390 · 1280)

    python3 tools/e2e_admin_v211.py

검증
  ① 응원 현황 · 인기 추천곡 TOP(같은 곡 묶음 · 24시간 도배 제외 · 7/30/90일)
  ② 날짜별 기록 종류 필터 전체 / 일반 응원 / 🎵 노래 추천 + 종류 배지 · 가수·곡명(원문) · 이유
  ③ 신고 검토함 종류 배지/필터
  ④ CSV(WEEKLY FAN CHEER / WEEKLY FAN SONG 두 섹션 · 기존 열 순서 유지 + 맨 뒤 6열)
  ⑤ 메시지북 PNG(ZIP)에 WEEKLY FAN SONG 별도 페이지
  ⑥ 콘솔 오류 0 · 가로 넘침 0 · 스크린샷(downloads/dk-signal/admin-v211-…)
"""
import asyncio, io, json, os, socket, subprocess, sys, time, urllib.request, zipfile
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ADMIN = os.path.abspath(os.path.join(ROOT, '..', 'dk-signal-admin'))
API = "http://127.0.0.1:8765"
UI = "http://127.0.0.1:8766/index.html?api=" + API
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)

PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open(port):
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start(cmd, port, log):
    if port_open(port):
        return None
    p = subprocess.Popen(cmd, cwd=ROOT, env=dict(os.environ,
                         PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""),
                         DK_ALLOW_MEMORY_STORE="1", DK_E2E_TRANSLATE="1", DK_FIXTURE="next"),
                         stdout=open(log, "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open(port):
            return p
    raise RuntimeError("server did not start: " + log)


def post(body, ip):
    req = urllib.request.Request(API + "/api/cheer", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "X-Forwarded-For": ip,
                                          "X-App-Version": "3.41.0"}, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def seed():
    posts = [
        dict(player="doran", nick="도토리단", kind="song", lang="ko",
             text="NMIXX - Blue Valentine · 도란 잭스 하이라이트에 이 곡 깔면 미쳤어요"),
        dict(player="doran", nick="새벽도토리", kind="song", lang="ko",
             text="NMIXX - Blue Valentine · 방금 그 곡 한 번 더!"),
        dict(player="doran", nick="さくら", kind="song", lang="ja",
             text="米津玄師 - 檸檬 · ドランのランキング1位おめでとう！この曲聴きながら応援してます"),
        dict(player="kanavi", nick="Momo", kind="song", lang="en",
             text="새소년 - 난춘 · 칸나비 정글 동선에 딱"),
        dict(player="doran", nick="민수", kind="cheer", lang="ko", text="오늘도 응원해요! 화이팅"),
        dict(player="kanavi", nick="", kind="cheer", lang="ko", text="정글에서 늘 고생 많아요"),
    ]
    out = []
    ids = []
    for i, p in enumerate(posts):
        try:
            r = post(dict(action="post", device="adm-dev-%d" % i, **p), "10.8.0.%d" % (10 + i))
            out.append(r)
            if r.get("ok"):
                ids.append((r["item"]["id"], p["player"]))
        except Exception as e:
            out.append({"ok": False, "error": str(e)})
    # 노래 추천 하나에 신고 1건 — 신고 검토함 종류 배지/필터 확인용
    try:
        post(dict(action="report", player="doran", id=ids[0][0], reason="spam", device="adm-rep-1"), "10.8.0.90")
    except Exception:
        pass
    return out


STATE = """() => {
  const q = (s) => document.querySelector(s);
  const vis = (s) => { const e = q(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
  return {
    songTop: Array.from(document.querySelectorAll('#songTopList li')).map(li => li.innerText.replace(/\\n/g, ' | ').trim()),
    songRange: (q('#songTopRange') || {}).textContent || '',
    dk: Array.from(document.querySelectorAll('#dailyKinds [data-dk]')).map(b => ({ k: b.getAttribute('data-dk'), t: b.innerText.replace(/\\n/g,' ').trim(), on: b.classList.contains('is-on') })),
    msgs: Array.from(document.querySelectorAll('#dailyList .msg')).map(m => ({
      txt: (m.querySelector('.msg-tx') || {}).innerText || '',
      song: !!m.querySelector('.msg-song'),
      songLine: (m.querySelector('.msg-song') || {}).innerText || '',
      badge: (m.querySelector('.kind-badge') || {}).innerText || ''
    })),
    rep: Array.from(document.querySelectorAll('#reportList .rep')).map(r => ({ badge: (r.querySelector('.kind-badge') || {}).innerText || '', song: (r.querySelector('.msg-song') || {}).innerText || '', txt: (r.querySelector('.rep-tx') || {}).innerText || '' })),
    repKinds: Array.from(document.querySelectorAll('#reportKinds [data-rk]')).map(b => b.getAttribute('data-rk')),
    book: (q('#dailyBookCount') || {}).innerText || ''
  };
}"""

OVERFLOW = """() => {
  const de = document.documentElement;
  const bad = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > de.clientWidth + 1.5 && el.closest('.pane:not([hidden])')) bad.push((el.className || el.tagName) + ' ' + Math.round(r.right));
  });
  return { scrollW: de.scrollWidth, clientW: de.clientWidth, bad: bad.slice(0, 5) };
}"""


async def unlock(pg):
    """관리자 잠금 해제 표시(localStorage)를 넣고 다시 엽니다 — PIN 은 서버가 X-Admin-Pin 으로 확인합니다."""
    await pg.goto(UI, wait_until="load", timeout=60000)
    await pg.evaluate("""() => {
      localStorage.setItem('dk.admin.auth.v1', '1');
      localStorage.setItem('dk.admin.api', 'http://127.0.0.1:8765');
    }""")
    await pg.reload(wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1200)


async def open_cheer(pg):
    await pg.wait_for_selector("#dash:not([hidden])", timeout=25000)
    await pg.evaluate("() => { const b = document.querySelector('#tab-cheer'); if (b) b.click(); }")
    await pg.wait_for_timeout(2800)
    await pg.wait_for_selector("#pane-cheer:not([hidden])", timeout=15000)


async def run():
    seeded = seed()
    ck("seed posts accepted", all(s.get("ok") for s in seeded), json.dumps([s.get("error") for s in seeded if not s.get("ok")]))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------- 1280 ----------
        ctx = await browser.new_context(viewport={"width": 1280, "height": 1000}, accept_downloads=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await unlock(pg)
        await open_cheer(pg)

        st = await pg.evaluate(STATE)
        ck("song TOP card renders", len(st["songTop"]) >= 2 and any("NMIXX" in x for x in st["songTop"]),
           json.dumps(st["songTop"], ensure_ascii=False)[:400])
        ck("song TOP groups same song · skips 24h dup",
           any("NMIXX" in x and "1" in x for x in st["songTop"]) and not any("NMIXX" in x and "2" in x.split("|")[-1] for x in st["songTop"]),
           json.dumps(st["songTop"], ensure_ascii=False)[:400])
        ck("song TOP range tag 30일", "30" in st["songRange"], st["songRange"])
        await pg.click('#songTopDays [data-sd="7"]')
        await pg.wait_for_timeout(1200)
        st7 = await pg.evaluate(STATE)
        ck("song TOP 7일 switch reloads", "7" in st7["songRange"], st7["songRange"])
        await pg.screenshot(path=os.path.join(OUT, "admin-v211-1280-cheer.png"), full_page=False)

        ck("daily kind chips (전체/일반/노래)", [x["k"] for x in st["dk"]] == ["all", "cheer", "song"] and "노래 추천" in st["dk"][2]["t"],
           json.dumps(st["dk"], ensure_ascii=False))
        ck("records list shows kind badges + song line",
           any(m["song"] and "NMIXX" in m["songLine"] for m in st["msgs"]) and any(m["badge"] for m in st["msgs"]),
           json.dumps(st["msgs"], ensure_ascii=False)[:400])

        await pg.click('#dailyKinds [data-dk="song"]')
        await pg.wait_for_timeout(600)
        only_song = await pg.evaluate(STATE)
        ck("🎵 filter keeps only song picks", bool(only_song["msgs"]) and all(m["song"] for m in only_song["msgs"]),
           json.dumps([m["song"] for m in only_song["msgs"]]))
        ck("song rows show artist - title · reason", any("米津玄師 - 檸檬" in m["songLine"] and "ランキング" in m["songLine"] for m in only_song["msgs"]),
           json.dumps([m["songLine"] for m in only_song["msgs"]], ensure_ascii=False)[:400])
        await pg.screenshot(path=os.path.join(OUT, "admin-v211-1280-song-filter.png"), full_page=False)

        await pg.click('#dailyKinds [data-dk="cheer"]')
        await pg.wait_for_timeout(600)
        only_cheer = await pg.evaluate(STATE)
        ck("일반 응원 filter hides songs", bool(only_cheer["msgs"]) and not any(m["song"] for m in only_cheer["msgs"]),
           json.dumps([m["song"] for m in only_cheer["msgs"]]))
        await pg.click('#dailyKinds [data-dk="all"]')
        await pg.wait_for_timeout(600)

        ck("report review carries kind badge / song", any(r["badge"] for r in st["rep"]) and any("NMIXX" in (r["song"] or "") for r in st["rep"]),
           json.dumps(st["rep"], ensure_ascii=False)[:400])
        await pg.click('#reportKinds [data-rk="song"]')
        await pg.wait_for_timeout(400)
        rep_song = await pg.evaluate(STATE)
        ck("report kind filter 🎵 keeps only songs", bool(rep_song["rep"]) and all("노래 추천" in r["badge"] for r in rep_song["rep"]),
           json.dumps([r["badge"] for r in rep_song["rep"]], ensure_ascii=False))
        await pg.click('#reportKinds [data-rk="all"]')
        await pg.wait_for_timeout(300)

        # ---------- CSV ----------
        async with pg.expect_download(timeout=30000) as dl_info:
            await pg.click("#dailyBookCsv")
        dl = await dl_info.value
        csv_path = await dl.path()
        raw = open(csv_path, "rb").read().decode("utf-8-sig", errors="replace")
        lines = raw.split("\r\n")
        head_idx = next((i for i, l in enumerate(lines) if "날짜" in l), -1)
        header = lines[head_idx] if head_idx >= 0 else ""
        ck("CSV header keeps old order + 6 new columns at the end",
           header.startswith('"날짜","선수","질문","닉네임","언어","응원"') and
           header.endswith('"종류","가수","곡명","이유","원문","중복 그룹 키"'),
           header[:220])
        ck("CSV has WEEKLY FAN CHEER section", "WEEKLY FAN CHEER" in raw, raw[:60])
        ck("CSV has separate WEEKLY FAN SONG section", "WEEKLY FAN SONG" in raw and raw.index("WEEKLY FAN SONG") > raw.index("WEEKLY FAN CHEER"),
           [l for l in lines if l.startswith('"WEEKLY')])
        song_block = raw.split('"WEEKLY FAN SONG"')[1] if '"WEEKLY FAN SONG"' in raw else ""
        ck("song section rows carry artist · title · reason · dup key",
           "NMIXX" in song_block and "Blue Valentine" in song_block and "노래 추천" in song_block,
           song_block[:300])
        ck("cheer section does not contain song picks",
           '"NMIXX"' not in raw.split('"WEEKLY FAN SONG"')[0], "ok" if '"NMIXX"' not in raw.split('"WEEKLY FAN SONG"')[0] else "song leaked into cheer section")
        ck("CSV duplicate song keeps its dup group key",
           any("nmixxbluevalentine" in l.lower() for l in lines), [l[:80] for l in lines if "nmixx" in l.lower()][:2])

        # ---------- PNG ZIP ----------
        async with pg.expect_download(timeout=90000) as dl2_info:
            await pg.click("#dailyBookPng")
        dl2 = await dl2_info.value
        zp = await dl2.path()
        names = zipfile.ZipFile(io.BytesIO(open(zp, "rb").read())).namelist()
        ck("messagebook ZIP has a WEEKLY FAN SONG page", any("fan-song" in n for n in names), names)
        ck("ZIP still has cover + day pages", any("cover" in n for n in names) and any("page-2-" in n for n in names), names[:6])

        ov = await pg.evaluate(OVERFLOW)
        ck("1280 no horizontal overflow", ov["scrollW"] <= 1281 and not ov["bad"], json.dumps(ov))
        ck("1280 console errors 0", len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))
        await ctx.close()

        # ---------- 390 ----------
        ctx2 = await browser.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2)
        pg2 = await ctx2.new_page()
        errs2 = []
        pg2.on("console", lambda m: errs2.append(m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: errs2.append(str(e)))
        await unlock(pg2)
        await open_cheer(pg2)
        await pg2.click('#dailyKinds [data-dk="song"]')
        await pg2.wait_for_timeout(700)
        ov2 = await pg2.evaluate(OVERFLOW)
        ck("390 no horizontal overflow", ov2["scrollW"] <= 391 and not ov2["bad"], json.dumps(ov2))
        ck("390 console errors 0", len(errs2) == 0, json.dumps(errs2[:3], ensure_ascii=False))
        await pg2.screenshot(path=os.path.join(OUT, "admin-v211-390-song.png"), full_page=False)
        await pg2.evaluate("document.querySelector('#songTopList').scrollIntoView({block:'center'})")
        await pg2.wait_for_timeout(400)
        await pg2.screenshot(path=os.path.join(OUT, "admin-v211-390-songtop.png"), full_page=False)
        await ctx2.close()

        await browser.close()

    print("\n== admin v2.11 e2e ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    s1 = start(["node", "tools/dev_server.js"], 8765, "/tmp/dev8765-admin.log")
    s2 = None
    if not port_open(8766):
        s2 = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "--bind", "127.0.0.1"],
                              cwd=ADMIN, stdout=open("/tmp/admin8766.log", "wb"), stderr=subprocess.STDOUT)
        for _ in range(40):
            time.sleep(0.2)
            if port_open(8766):
                break
    try:
        asyncio.run(run())
    finally:
        if s1:
            s1.terminate()
        if s2:
            s2.terminate()
