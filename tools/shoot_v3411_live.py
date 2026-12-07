"""딮기 시그널 v3.41.1 🎧 라이브 캡처 — dk-signal.vercel.app (390 · 1280 × KO/EN × 02/09/14/20시 목킹)

    python3 tools/shoot_v3411_live.py

- 서비스 워커가 없는 새 컨텍스트로 열어 네트워크에서 바로 받습니다(구버전 캐시 회피).
- 각 컷에서 질문 문구가 4구간에 맞는지 · 말줄임 없이 다 보이는지 · 가로 넘침 0 인지 함께 확인합니다.
- 스크린샷: downloads/dk-signal/live-v3411-…png
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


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
}
SLOT = {2: "dawn", 9: "morning", 14: "day", 20: "evening"}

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
  return {
    text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
    sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight,
    ws: cs.whiteSpace, to: cs.textOverflow, right: Math.round(r.right),
    docW: document.documentElement.scrollWidth, hour: new Date().getHours(),
    build: (window.FC_APP_VERSION || '') || ''
  };
}"""


async def open_records(pg, lang_code):
    await pg.goto(BASE + "/?lang=" + lang_code + "&v=3411", wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1200)
    for _ in range(5):
        await pg.evaluate("""() => {
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
          document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; });
        }""")
        await pg.wait_for_timeout(250)
    await pg.click('.tab[data-tab="records"]')
    await pg.wait_for_timeout(400)
    await pg.click('#recTabs .rt[data-rec-view="cheer"]')
    await pg.wait_for_timeout(1800)


async def run():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        for lang_code, width, scale in (("ko", 390, 2), ("en", 390, 2), ("ko", 1280, 1), ("en", 1280, 1)):
            for hour in (2, 9, 14, 20):
                ctx = await browser.new_context(viewport={"width": width, "height": 900}, device_scale_factor=scale,
                                                locale={"ko": "ko-KR", "en": "en-US"}[lang_code],
                                                timezone_id="Asia/Seoul", service_workers="block")
                pg = await ctx.new_page()
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.add_init_script(CLOCK % hour)
                await open_records(pg, lang_code)
                await pg.click('#fcMode [data-fc-kind="song"]')
                await pg.wait_for_timeout(500)
                st = await pg.evaluate(LABEL)
                want = EXPECT[lang_code][hour]
                tag = "%d-%s-%02d" % (width, lang_code, hour)
                ck("live %s clock mocked" % tag, st and st["hour"] == hour, st and st["hour"])
                ck("live %s (%s) question matches" % (tag, SLOT[hour]), st and st["text"] == want,
                   json.dumps({"got": st and st["text"]}, ensure_ascii=False)[:200])
                ck("live %s not clipped · no overflow" % tag,
                   st and st["ws"] != "nowrap" and st["to"] != "ellipsis" and st["right"] <= width + 1 and st["docW"] <= width + 1,
                   json.dumps({k: st[k] for k in ("sw", "cw", "sh", "ch", "right", "docW")}, ensure_ascii=False))
                ck("live %s console errors 0" % tag, len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))

                if width == 390:
                    await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-%s-%02d.png" % (lang_code, hour)))
                    if lang_code == "ko" and hour == 2:
                        await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-dawn.png"))
                    if lang_code == "ko" and hour == 20:
                        await pg.screenshot(path=os.path.join(OUT, "live-v3411-390-evening.png"))
                if width == 1280 and hour == 20:
                    await pg.screenshot(path=os.path.join(OUT, "live-v3411-1280-%s-songmode.png" % lang_code))
                await ctx.close()

        await browser.close()

    print("\n== live v3.41.1 ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(run())
