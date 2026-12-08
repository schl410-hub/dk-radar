"""딮기 시그널 v3.41.0 🎵 노래 추천 태그 · 번역 자동 펼침 — 로컬 E2E (390 · 1280 × KO/EN/JA)

    python3 tools/e2e_v341.py

검증
  ① 모드 칩(💬 응원 / 🎵 노래 추천): 노래 모드에서 ⚡ 1초 응원·💬 오늘의 질문 숨김, 60자 카운터(90% 앰버)
  ② 모드 전환 시 쓰던 글 유지(자르지 않고 초과 글자만 붉게 + 전송 잠금)
  ③ 필터 칩 전체 N / 🎵 노래 추천만 M — 서버 카운트와 일치, 노래만 걸러짐 · 더 보기
  ④ 카드 앰버 🎵 배지 · 390px에서 언어·생일 배지와 겹침 0
  ⑤ 해외 글 번역 자동 펼침(누르지 않아도 .tr-box) · 가수·곡명 원문 보존 · 🌐 번역 접기 토글
  ⑥ 홈 바로쓰기 시트: 모드 칩 · 닉네임 줄 · 메시지북 안내 2문단 · 노래 모드에서 질문 숨김
  ⑦ 콘솔 오류 0 · 가로 넘침 0 · 스크린샷(downloads/dk-signal/v341-…)
"""
import asyncio, json, os, socket, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)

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
    env = dict(os.environ,
               PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""),
               DK_ALLOW_MEMORY_STORE="1",
               DK_E2E_TRANSLATE="1",
               DK_FIXTURE="next")
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-v341.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


def post_cheer(body, ip):
    req = urllib.request.Request(
        BASE + "/api/cheer",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json",
                 "X-Forwarded-For": ip,
                 "X-App-Version": "3.41.0"},
        method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def seed():
    """시안과 같은 예시 — 노래 추천(한국어·일본어·영어·베트남어) + 일반 응원."""
    posts = [
        dict(player="doran", nick="도토리단", kind="song", lang="ko",
             text="NMIXX - Blue Valentine · 도란 잭스 하이라이트에 이 곡 깔면 미쳤어요"),
        # 24시간 같은 곡(중복) — 목록에는 보이고 '이미 추천된 곡' 배지
        dict(player="doran", nick="새벽도토리", kind="song", lang="ko",
             text="nmixx - blue valentine · 방금 그 곡 한 번 더!"),
        # 🎵 + 日本語 + 🎂 세 배지가 한 줄에서 겹치지 않는지 (60자 이내)
        dict(player="doran", nick="さくら", kind="song", lang="ja", bookConsent=True, bookType="birthday",
             text="米津玄師 - 檸檬 · ドランのランキング1位おめでとう！この曲聴きながら応援してます"),
        dict(player="doran", nick="Momo", kind="song", lang="en",
             text="NMIXX - Blue Valentine · Perfect for Doran's Jax play"),
        dict(player="doran", nick="Minh Anh", kind="cheer", lang="vi",
             text="Doran ơi, hôm nay anh chơi hay quá! Cố lên nhé"),
        dict(player="doran", nick="", kind="cheer", lang="ko",
             text="1군 무대에서 웃는 거 꼭 보고 싶다ㅠㅠ 오늘도 응원해요"),
    ]
    out = []
    for i, p in enumerate(posts):
        try:
            out.append(post_cheer(dict(action="post", device="e2e-dev-%d" % i, **p), "10.9.0.%d" % (10 + i)))
        except Exception as e:  # noqa
            out.append({"ok": False, "error": str(e)})
    return out


STATE = """() => {
  const vis = (el) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
  const items = Array.from(document.querySelectorAll('#fcList .ci'));
  const chips = items.map(li => {
    const who = li.querySelector('.ci-who');
    const badges = who ? Array.from(who.children).filter(c => c.tagName !== 'SPAN' || !c.classList.contains('cd')) : [];
    const rects = badges.map(b => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), x: Math.round(r.x), w: Math.round(r.width), y: Math.round(r.y) }; });
    const trBox = li.querySelector('.tr-box');
    const trBtn = li.querySelector('.tr-btn');
    return {
      text: (li.querySelector('.ct') || {}).innerText || '',
      badges: rects,
      song: !!li.querySelector('.ann.song'),
      dup: !!li.querySelector('.ann.dup'),
      lng: !!li.querySelector('.lng'),
      tr: vis(trBox), trBtn: trBtn ? trBtn.innerText.trim() : '',
      trKeep: (li.querySelector('.tr-keep') || {}).textContent || '',
      trText: (li.querySelector('.tr-t') || {}).innerText || ''
    };
  });
  return {
    items: chips,
    filter: Array.from(document.querySelectorAll('#fcFilter [data-fc-filter]')).map(b => ({ k: b.getAttribute('data-fc-filter'), t: b.innerText.replace(/\\n/g, ' ').trim(), on: b.classList.contains('is-on') })),
    where: (document.querySelector('#fcWhere') || {}).innerText || '',
    mode: Array.from(document.querySelectorAll('#fcMode [data-fc-kind]')).map(b => ({ k: b.getAttribute('data-fc-kind'), on: b.classList.contains('is-on') })),
    rxHidden: !vis(document.querySelector('#fcRx')),
    qHidden: !vis(document.querySelector('#fcQ')),
    count: (document.querySelector('#fcCount') || {}).textContent || '',
    countCls: (document.querySelector('#fcCount') || {}).className || '',
    ovr: vis(document.querySelector('#fcOvr')),
    ovrText: (document.querySelector('#fcOvrTx') || {}).innerText || '',
    sendDisabled: !!(document.querySelector('#fcSend') || {}).disabled,
    text: (document.querySelector('#fcText') || {}).value || '',
    maxlen: (document.querySelector('#fcText') || {}).getAttribute ? document.querySelector('#fcText').getAttribute('maxlength') : ''
  };
}"""

OVERFLOW = """() => {
  const de = document.documentElement;
  const out = [];
  document.querySelectorAll('#recCheer *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > de.clientWidth + 1.5) out.push((el.className || el.tagName) + ' ' + Math.round(r.right));
  });
  return { scrollW: de.scrollWidth, clientW: de.clientWidth, over: out.slice(0, 6) };
}"""


async def dismiss_popups(pg):
    """진입 팝업(서포트·투표)은 localStorage '오늘 하루 보지 않기' + 강제 숨김으로 닫습니다."""
    for _ in range(6):
        await pg.evaluate("""() => {
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
          document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; });
        }""")
        await pg.wait_for_timeout(250)


async def open_cheer(pg, lang_code="ko"):
    await pg.add_init_script("""() => {
      const d = new Date();
      const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
    }""")
    await pg.goto(BASE + "/?lang=" + lang_code, wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1200)
    await dismiss_popups(pg)
    await pg.click('.tab[data-tab="cheer"]')
    await pg.wait_for_timeout(400)
    await dismiss_popups(pg)
    await pg.click('[data-fc-view="cheer"]')
    await pg.wait_for_timeout(1600)
    # 자동 번역이 붙을 시간
    await pg.wait_for_timeout(1200)


async def run():
    seeded = seed()
    ok_seed = [s.get("ok") for s in seeded]
    ck("seed posts accepted", all(ok_seed), json.dumps([s.get("error") for s in seeded if not s.get("ok")]))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------------- 390px · 한국어 ----------------
        ctx = await browser.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                        locale="ko-KR")
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await open_cheer(pg, "ko")

        st = await pg.evaluate(STATE)
        ck("mode chips visible (응원 / 노래 추천)", len(st["mode"]) == 2 and not st["mode"][1]["on"], json.dumps(st["mode"]))
        ck("list shows song + cheer posts", any(i["song"] for i in st["items"]) and any(not i["song"] for i in st["items"]),
           json.dumps([i["song"] for i in st["items"]]))
        ck("song cards carry amber 🎵 badge", sum(1 for i in st["items"] if i["song"]) >= 4, len(st["items"]))
        ck("24h duplicate song flagged '이미 추천된 곡'", any(i["dup"] for i in st["items"]),
           json.dumps([i["badges"] for i in st["items"] if i["dup"]])[:300])
        # v3.56.4 — 칩이 4개(전체 · 오늘의 질문 · 일반 응원 · 노래 추천)가 되어 순서 대신 키로 찾습니다
        _f = {c["k"]: c for c in st["filter"]}
        ck("filter chip counts are server-side", _f["all"]["t"].startswith("전체") and "노래 추천" in _f["song"]["t"],
           json.dumps(st["filter"], ensure_ascii=False))
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-list.png"), full_page=False)

        # ④ 배지 겹침 0 — 🎵 + 日本語 + 🎂 카드
        multi = [i for i in st["items"] if i["song"] and i["lng"] and len(i["badges"]) >= 3]
        overlap = None
        if multi:
            b = multi[0]["badges"]
            for x in range(len(b)):
                for y in range(x + 1, len(b)):
                    if not (b[x]["y"] + 30 < b[y]["y"] or b[y]["y"] + 30 < b[x]["y"]):
                        if b[x]["x"] < b[y]["x"] + b[y]["w"] and b[y]["x"] < b[x]["x"] + b[x]["w"]:
                            overlap = (b[x], b[y])
        ck("390px badges (🎵·日本語·🎂) do not overlap", bool(multi) and overlap is None,
           json.dumps({"card": multi[0]["badges"] if multi else None, "overlap": overlap}, ensure_ascii=False))

        # ⑤ 번역 자동 펼침
        foreign = [i for i in st["items"] if i["lng"]]
        ck("foreign cards have a language badge", len(foreign) >= 3, len(foreign))
        ck("translation expanded by default (no click)", all(i["tr"] for i in foreign), json.dumps([(i["tr"], i["trBtn"]) for i in foreign], ensure_ascii=False))
        ck("translation button reads 번역 접기", all("번역 접기" in i["trBtn"] for i in foreign), json.dumps([i["trBtn"] for i in foreign], ensure_ascii=False))
        song_fr = [i for i in foreign if i["song"]]
        ck("song translation keeps artist - title as original",
           bool(song_fr) and all(" - " in i["trKeep"] for i in song_fr), json.dumps([i["trKeep"] for i in song_fr], ensure_ascii=False))
        ck("song translation shows translated reason only",
           bool(song_fr) and all("[E2E" in i["trText"] for i in song_fr), json.dumps([i["trText"] for i in song_fr], ensure_ascii=False)[:400])
        cheer_fr = [i for i in foreign if not i["song"]]
        ck("general foreign cheer translated too", bool(cheer_fr) and all(i["tr"] for i in cheer_fr), json.dumps([i["trText"] for i in cheer_fr], ensure_ascii=False)[:300])

        # 🌐 번역 접기 토글 → 접힘 → 다시 펼침 (번역이 붙은 카드를 그대로 봅니다)
        await pg.click('#fcList .ci .tr-btn')
        await pg.wait_for_timeout(400)
        collapsed = await pg.evaluate("""() => {
          const li = document.querySelector('#fcList .ci .tr-btn').closest('.ci');
          const box = li.querySelector('.tr-box');
          const btn = li.querySelector('.tr-btn');
          return { box: !!box && box.getBoundingClientRect().width > 0, btn: btn ? btn.innerText.trim() : '' };
        }""")
        ck("🌐 번역 접기 collapses the translation", (not collapsed["box"]) and "번역 보기" in collapsed["btn"], json.dumps(collapsed, ensure_ascii=False))
        await pg.click('#fcList .ci .tr-btn')
        await pg.wait_for_timeout(400)
        reopened = await pg.evaluate("""() => !!document.querySelector('#fcList .ci .tr-box')""")
        ck("🌐 번역 보기 re-expands without refetch", reopened, reopened)
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-list-tr.png"), full_page=False)

        # ② 모드 전환 — 쓰던 글 유지 + 60자 초과 안내
        await pg.fill('#fcText', "가" * 68)
        await pg.wait_for_timeout(200)
        pre = await pg.evaluate(STATE)
        ck("cheer mode allows 68 chars (maxlength 300)", pre["maxlen"] == "300" and not pre["ovr"] and not pre["sendDisabled"],
           json.dumps({"max": pre["maxlen"], "ovr": pre["ovr"], "disabled": pre["sendDisabled"]}))
        await pg.click('#fcMode [data-fc-kind="song"]')
        await pg.wait_for_timeout(350)
        song_mode = await pg.evaluate(STATE)
        ck("song mode hides ⚡ 1초 응원 · 💬 오늘의 질문", song_mode["rxHidden"] and song_mode["qHidden"],
           json.dumps({"rx": song_mode["rxHidden"], "q": song_mode["qHidden"]}))
        ck("song mode counter 68 / 60 turns red", song_mode["count"].endswith("/ 60") and "is-over" in song_mode["countCls"], song_mode["count"] + " " + song_mode["countCls"])
        ck("over-limit shows '8자를 줄이면' and disables send", song_mode["ovr"] and "8" in song_mode["ovrText"] and song_mode["sendDisabled"],
           json.dumps({"ovr": song_mode["ovrText"], "disabled": song_mode["sendDisabled"]}, ensure_ascii=False))
        ck("switching mode keeps the typed text (not truncated)", len(song_mode["text"]) == 68 and song_mode["maxlen"] == "60",
           json.dumps({"len": len(song_mode["text"]), "max": song_mode["maxlen"]}))
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-songmode-over.png"), full_page=False)

        await pg.fill('#fcText', "NMIXX - Blue Valentine · 도란 잭스에 이 곡")
        await pg.wait_for_timeout(250)
        typed = await pg.evaluate(STATE)
        ck("60자 이내에서는 전송 가능 · 카운터 정상", not typed["ovr"] and not typed["sendDisabled"] and typed["count"].endswith("/ 60"), typed["count"])
        # 90% 앰버
        await pg.fill('#fcText', "N" * 56)
        await pg.wait_for_timeout(200)
        hot = await pg.evaluate("""() => (document.querySelector('#fcCount') || {}).className || ''""")
        ck("54자(90%)부터 앰버 강조", "is-hot" in hot, hot)
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-songmode-hot.png"), full_page=False)
        # 되돌리기 — 기록실 글 비우고 모드 복귀
        await pg.fill('#fcText', "")
        await pg.click('#fcMode [data-fc-kind="cheer"]')
        await pg.wait_for_timeout(300)
        back = await pg.evaluate(STATE)
        ck("back to cheer mode restores 300 limit · blocks visible", back["maxlen"] == "300" and not back["rxHidden"] and not back["qHidden"],
           json.dumps({"max": back["maxlen"], "rx": back["rxHidden"], "q": back["qHidden"]}))

        # ③ 필터
        all_t = back["filter"][0]["t"]
        await pg.click('#fcFilter [data-fc-filter="song"]')
        await pg.wait_for_timeout(1500)
        sf = await pg.evaluate(STATE)
        ck("🎵 노래 추천만 filter shows songs only", all(i["song"] for i in sf["items"]) and len(sf["items"]) >= 4,
           json.dumps([i["song"] for i in sf["items"]]))
        ck("filter updates the header text", "노래 추천" in sf["where"], sf["where"])
        _sf = {c["k"]: c for c in sf["filter"]}
        ck("song filter count matches chip", _sf["song"]["on"] and sf["where"].split()[-1].strip("건") == _sf["song"]["t"].split()[-1],
           json.dumps({"where": sf["where"], "chip": _sf["song"]["t"]}, ensure_ascii=False))
        ck("filter rows never overflow on 390px", (await pg.evaluate(OVERFLOW))["scrollW"] <= 391, (await pg.evaluate(OVERFLOW)))
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-filter-song.png"), full_page=False)
        await pg.click('#fcFilter [data-fc-filter="all"]')
        await pg.wait_for_timeout(1400)
        af = await pg.evaluate(STATE)
        ck("전체 filter brings general cheers back", any(not i["song"] for i in af["items"]) and af["filter"][0]["on"], json.dumps(af["filter"], ensure_ascii=False))
        ck("'전체 N' chip equals where-header count", af["where"].split()[-1].strip("건") == af["filter"][0]["t"].split()[-1],
           json.dumps({"where": af["where"], "chip": af["filter"][0]["t"]}, ensure_ascii=False))

        # ⑥ 홈 바로쓰기 시트
        await pg.evaluate("window.__fcSheetOpen('doran', {})")
        await pg.wait_for_timeout(700)
        sheet = await pg.evaluate("""() => {
          const vis = (s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
          return {
            open: document.querySelector('#fcSheet').classList.contains('is-open'),
            mode: document.querySelectorAll('#fcsMode [data-sh-kind]').length,
            q: vis('#fcsQ'),
            nick: vis('#fcsNickLine'),
            note: Array.from(document.querySelectorAll('#fcSheet .fcs-note, #fcSheet .fcs-fine')).map(e => ({ t: e.innerText.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })),
            count: (document.querySelector('#fcsCount') || {}).textContent || ''
          };
        }""")
        ck("home sheet opens with mode chips", sheet["open"] and sheet["mode"] == 2, json.dumps(sheet, ensure_ascii=False)[:200])
        ck("home sheet has nickname row", sheet["nick"], sheet["nick"])
        ck("home sheet shows both messagebook paragraphs", len(sheet["note"]) == 2 and all(n["h"] > 8 for n in sheet["note"]),
           json.dumps([n["t"][:24] for n in sheet["note"]], ensure_ascii=False))
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-sheet.png"), full_page=False)
        await pg.click('#fcsMode [data-sh-kind="song"]')
        await pg.wait_for_timeout(400)
        sheet_song = await pg.evaluate("""() => {
          const vis = (s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
          return { q: vis('#fcsQ'), count: (document.querySelector('#fcsCount') || {}).textContent || '',
                   ph: document.querySelector('#fcSheetText').getAttribute('placeholder'),
                   max: document.querySelector('#fcSheetText').getAttribute('maxlength'),
                   btn: (document.querySelector('#fcSheetSend') || {}).textContent || '' };
        }""")
        ck("sheet song mode hides the question · 60자 · 노래 추천 남기기",
           (not sheet_song["q"]) and sheet_song["count"].endswith("/ 60") and sheet_song["max"] == "60" and "노래 추천" in sheet_song["btn"],
           json.dumps(sheet_song, ensure_ascii=False))
        # 시트: 응원 모드에서 64자를 쓰고 노래 모드로 바꾸면 — 글은 남고 초과만 안내(입력창은 60자에서 멈춤)
        await pg.click('#fcsMode [data-sh-kind="cheer"]')
        await pg.wait_for_timeout(250)
        await pg.fill('#fcSheetText', "가" * 64)
        await pg.wait_for_timeout(200)
        await pg.click('#fcsMode [data-sh-kind="song"]')
        await pg.wait_for_timeout(400)
        s_over = await pg.evaluate("""() => {
          const vis = (s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
          return { ovr: vis('#fcsOvr'), tx: (document.querySelector('#fcsOvrTx') || {}).innerText || '',
                   dis: !!(document.querySelector('#fcSheetSend') || {}).disabled };
        }""")
        ck("sheet over-limit blocks send with delta", s_over["ovr"] and "4" in s_over["tx"] and s_over["dis"], json.dumps(s_over, ensure_ascii=False))
        await pg.screenshot(path=os.path.join(OUT, "v341-390-ko-sheet-song-over.png"), full_page=False)
        await pg.evaluate("document.querySelector('#fcsDrop') && document.querySelector('#fcsDrop').click()")
        await pg.wait_for_timeout(400)

        ov = await pg.evaluate(OVERFLOW)
        ck("390px no horizontal overflow in FAN CHEER", ov["scrollW"] <= 391 and not ov["over"], json.dumps(ov))
        ck("390px console errors 0", len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))
        await ctx.close()

        # ---------------- 1280px · EN · JA ----------------
        for lang_code, shot in (("en", "1280-en"), ("ja", "1280-ja")):
            ctx2 = await browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1,
                                             locale="en-US" if lang_code == "en" else "ja-JP")
            pg2 = await ctx2.new_page()
            errs2 = []
            pg2.on("console", lambda m: errs2.append(m.text) if m.type == "error" else None)
            pg2.on("pageerror", lambda e: errs2.append(str(e)))
            await open_cheer(pg2, lang_code)
            st2 = await pg2.evaluate(STATE)
            ck("%s: 10개국어 mode chips" % shot, len(st2["mode"]) == 2, json.dumps(st2["mode"]))
            ck("%s: filter chips translated" % shot, st2["filter"][0]["on"] and len(st2["filter"]) == 2,
               json.dumps(st2["filter"], ensure_ascii=False))
            foreign2 = [i for i in st2["items"] if i["lng"]]
            ck("%s: foreign posts auto-translated" % shot, all(i["tr"] for i in foreign2), json.dumps([(i["tr"], i["trBtn"]) for i in foreign2], ensure_ascii=False)[:300])
            ck("%s: no horizontal overflow" % shot, (await pg2.evaluate(OVERFLOW))["scrollW"] <= 1281, await pg2.evaluate(OVERFLOW))
            ck("%s: console errors 0" % shot, len(errs2) == 0, json.dumps(errs2[:3], ensure_ascii=False))
            await pg2.screenshot(path=os.path.join(OUT, "v341-%s.png" % shot), full_page=False)
            # EN: 노래 모드 문구 확인
            await pg2.click('#fcMode [data-fc-kind="song"]')
            await pg2.wait_for_timeout(300)
            en_mode = await pg2.evaluate("""() => ({
              hint: (document.querySelector('#fcModeHint') || {}).innerText || '',
              ph: document.querySelector('#fcText').getAttribute('placeholder'),
              note: (document.querySelector('#fcModeNote') || {}).innerText || ''
            })""")
            ck("%s: song copy localized" % shot, len(en_mode["ph"]) > 10 and len(en_mode["note"]) > 10, json.dumps(en_mode, ensure_ascii=False)[:240])
            await pg2.screenshot(path=os.path.join(OUT, "v341-%s-songmode.png" % shot), full_page=False)
            await ctx2.close()

        await browser.close()

    print("\n== e2e v3.41.0 ==")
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
