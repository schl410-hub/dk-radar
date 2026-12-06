"""딮기 시그널 v3.41.1 🎧 시간대별 4구간 노래 추천 질문 — 로컬 E2E (390 · 1280 × KO/EN/JA × 02/09/14/20시)

    python3 tools/e2e_v3411.py

검증
  ① 브라우저 로컬 시각(new Date().getHours())으로 4구간 질문이 바뀐다 — 00~05 새벽 · 06~11 아침 · 12~17 낮 · 18~23 저녁
  ② 질문 문구가 10개국어 중 KO/EN/JA 에서 그 언어 문장으로 나오고 선수 이름이 {name} 자리에 들어간다
  ③ 질문 라벨이 말줄임(…)으로 잘리지 않는다 — scrollWidth/scrollHeight == clientWidth/clientHeight, 전체 문장 보존
  ④ 기록실 작성창(#fcCmpTx)과 홈 바로쓰기 시트(#fcsTo)가 같은 질문을 보여 준다
  ⑤ 💬 응원 모드로 돌아오면 기존 '{선수}에게 남기기' 그대로
  ⑥ 390px 가로 넘침 0 · 콘솔 오류 0 · 스크린샷(downloads/dk-signal/live-v3411-…)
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
                         stdout=open("/tmp/dev8765-v3411.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


# 4구간 기대 문장 — 2026-12-07 02·09·14·20시 (화면 언어별)
PICK = "doran"
NAME = {"ko": "도란", "en": "Doran", "ja": "ドラン"}
EXPECT = {
    "ko": {
        2: "🌌 잠 못 드는 새벽, 도란에게 들려주고 싶은 노래는?",
        9: "🌅 좋은 아침! 오늘 하루를 시작하는 도란에게 들었으면 하는 노래는?",
        14: "☀️ 오늘 도란하고 같이 듣고 싶은 노래는?",
        20: "🌇 오늘 하루를 마무리하는 도란에게 들려주고 싶은 노래는?",
    },
    "en": {
        2: "🌌 A sleepless night — what song would you play for Doran?",
        9: "🌅 Good morning! What song would you like Doran to start the day with?",
        14: "☀️ What song do you want to listen to with Doran today?",
        20: "🌇 What song would you play for Doran to wrap up the day?",
    },
    "ja": {
        2: "🌌 眠れない夜、ドランに聴かせたい曲は？",
        9: "🌅 おはよう！今日、ドランが一日を始めるときに聴いてほしい曲は？",
        14: "☀️ 今日 ドランと一緒に聴きたい曲は？",
        20: "🌇 一日を締めくくる ドランに聴かせたい曲は？",
    },
}
SLOT = {2: "dawn", 9: "morning", 14: "day", 20: "evening"}

# 브라우저 로컬 시각 목킹 — init script 는 IIFE 로 써야 실제로 실행됩니다(화살표 함수는 정의만 되고 끝).
CLOCK = """(function () {
  var RealDate = Date;
  var fixed = new RealDate(2026, 11, 7, %d, 30, 0, 0).getTime();
  function FakeDate() {
    if (!(this instanceof FakeDate)) return new RealDate(fixed).toString();
    if (arguments.length === 0) return new RealDate(fixed);
    return new (Function.prototype.bind.apply(RealDate, [null].concat([].slice.call(arguments))))();
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = function () { return fixed; };
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  window.Date = FakeDate;
})();"""

LABEL = """() => {
  const el = document.querySelector('#fcCmpTx');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || 12;
  const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
  return {
    text, inner: (el.innerText || '').replace(/\\s+/g, ' ').trim(),
    sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight,
    ws: cs.whiteSpace, ov: cs.overflow, to: cs.textOverflow,
    lines: Math.round(r.height / lh), right: Math.round(r.right),
    docW: document.documentElement.scrollWidth, docCw: document.documentElement.clientWidth,
    song: el.classList.contains('is-song'),
    hour: new Date().getHours()
  };
}"""

SHEET = """() => {
  const el = document.querySelector('#fcsTo');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
  return {
    text, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight,
    right: Math.round(r.right), song: el.classList.contains('is-song'),
    open: document.querySelector('#fcSheet').classList.contains('is-open'),
    q: (() => { const q = document.querySelector('#fcsQ'); return !!q && !q.hidden && q.getBoundingClientRect().width > 0; })()
  };
}"""


async def open_records(pg, lang_code):
    await pg.goto(BASE + "/?lang=" + lang_code, wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1000)
    for _ in range(4):
        await pg.evaluate("""() => {
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
          document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; });
        }""")
        await pg.wait_for_timeout(200)
    await pg.click('.tab[data-tab="records"]')
    await pg.wait_for_timeout(300)
    await pg.click('#recTabs .rt[data-rec-view="cheer"]')
    await pg.wait_for_timeout(1200)


async def run():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------------- 390px · KO/EN/JA × 02·09·14·20 ----------------
        for lang_code in ("ko", "en", "ja"):
            for hour in (2, 9, 14, 20):
                ctx = await browser.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                                locale={"ko": "ko-KR", "en": "en-US", "ja": "ja-JP"}[lang_code],
                                                timezone_id="Asia/Seoul")
                pg = await ctx.new_page()
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.add_init_script(CLOCK % hour)
                await open_records(pg, lang_code)

                # 💬 응원 모드 — 기존 라벨 그대로
                cheer = await pg.evaluate(LABEL)
                cheer_ok = bool(cheer) and not cheer["song"] and NAME[lang_code] in cheer["text"]
                if lang_code == "ko":
                    cheer_ok = cheer_ok and cheer["text"].endswith("남기기")
                ck("390 %s %02d시 cheer label stays the old one" % (lang_code, hour), cheer_ok,
                   json.dumps(cheer, ensure_ascii=False)[:200])
                ck("390 %s %02d시 clock is mocked" % (lang_code, hour), cheer and cheer["hour"] == hour,
                   cheer and cheer["hour"])

                # 🎵 노래 추천 모드
                await pg.click('#fcMode [data-fc-kind="song"]')
                await pg.wait_for_timeout(400)
                st = await pg.evaluate(LABEL)
                want = EXPECT[lang_code][hour]
                ck("390 %s %02d시(%s) song question matches" % (lang_code, hour, SLOT[hour]),
                   st and st["text"] == want, json.dumps({"got": st and st["text"], "want": want}, ensure_ascii=False)[:300])
                ck("390 %s %02d시 question not clipped (ellipsis off)" % (lang_code, hour),
                   st and st["ws"] != "nowrap" and st["to"] != "ellipsis" and st["sh"] <= st["ch"] + 1 and st["sw"] <= st["cw"] + 1,
                   json.dumps({k: st[k] for k in ("sw", "cw", "sh", "ch", "ws", "to", "lines")}, ensure_ascii=False))
                ck("390 %s %02d시 no horizontal overflow" % (lang_code, hour),
                   st and st["docW"] <= 391 and st["right"] <= 391,
                   json.dumps({"docW": st and st["docW"], "right": st and st["right"]}))

                # 홈 바로쓰기 시트 — 같은 질문
                await pg.evaluate("window.__fcSheetOpen('doran', {kind:'song'})")
                await pg.wait_for_timeout(600)
                sh = await pg.evaluate(SHEET)
                ck("390 %s %02d시 sheet shows the same question" % (lang_code, hour),
                   sh and sh["open"] and sh["song"] and sh["text"] == want and not sh["q"],
                   json.dumps(sh, ensure_ascii=False)[:300])
                ck("390 %s %02d시 sheet label not clipped / no overflow" % (lang_code, hour),
                   sh and sh["sh"] <= sh["ch"] + 1 and sh["sw"] <= sh["cw"] + 1 and sh["right"] <= 391,
                   json.dumps({k: sh[k] for k in ("sw", "cw", "sh", "ch", "right")}, ensure_ascii=False))
                if hour == 9:
                    await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-%s-sheet.png" % lang_code))
                await pg.click('#fcsMode [data-sh-kind="cheer"]')
                await pg.wait_for_timeout(300)
                sh2 = await pg.evaluate(SHEET)
                ck("390 %s %02d시 sheet cheer mode restores the old label" % (lang_code, hour),
                   sh2 and not sh2["song"] and NAME[lang_code] in sh2["text"],
                   json.dumps(sh2, ensure_ascii=False)[:200])
                await pg.evaluate("document.querySelector('#fcsDrop') && document.querySelector('#fcsDrop').click()")
                await pg.wait_for_timeout(250)

                ck("390 %s %02d시 console errors 0" % (lang_code, hour), len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))
                await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-%s-%02d.png" % (lang_code, hour)))
                if lang_code == "ko" and hour == 2:
                    await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-dawn.png"))
                await ctx.close()

        # ---------------- 1280px · KO/EN/JA × 09·20 ----------------
        for lang_code, shot in (("ko", "1280-ko"), ("en", "1280-en"), ("ja", "1280-ja")):
            for hour in (9, 20):
                ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1,
                                                locale={"ko": "ko-KR", "en": "en-US", "ja": "ja-JP"}[lang_code],
                                                timezone_id="Asia/Seoul")
                pg = await ctx.new_page()
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.add_init_script(CLOCK % hour)
                await open_records(pg, lang_code)
                await pg.click('#fcMode [data-fc-kind="song"]')
                await pg.wait_for_timeout(400)
                st = await pg.evaluate(LABEL)
                want = EXPECT[lang_code][hour]
                ck("%s %02d시 desktop song question matches" % (shot, hour), st and st["text"] == want,
                   json.dumps({"got": st and st["text"]}, ensure_ascii=False)[:240])
                ck("%s %02d시 desktop label not clipped · no overflow" % (shot, hour),
                   st and st["sh"] <= st["ch"] + 1 and st["sw"] <= st["cw"] + 1 and st["docW"] <= 1281,
                   json.dumps({k: st[k] for k in ("sw", "cw", "sh", "ch", "lines", "docW")}, ensure_ascii=False))
                ck("%s %02d시 desktop console errors 0" % (shot, hour), len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))
                if hour == 20:
                    await pg.screenshot(path=os.path.join(OUT, "live-v3411-%s-songmode.png" % shot))
                await ctx.close()

        await browser.close()

    print("\n== e2e v3.41.1 ==")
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
