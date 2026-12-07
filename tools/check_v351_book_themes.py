"""v3.51.0 로컬 확인 — 메시지북 표지 5인 테마 상단 카드.

  node tools/dev_server.js   (8765 포트 · 메모리 저장소)
  python3 tools/check_v351_book_themes.py

 · 선수를 고르면 카드의 data-bk-theme·표지 원화·배지·칩 색이 그 선수 것으로 바뀌는지
 · 라이트(화이트) 모드에서도 카드 안 글자가 밝은 톤으로 읽히는지(대비 4.5:1 이상)
 · 390·360px 에서 가로 넘침이 없는지, 기존 메시지북 기능(입덕 계기 작성·앙케이트 보기)이 그대로인지
"""
import asyncio, os, sys, json, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PLAYERS = ["doran", "kanavi", "showmaker", "smash", "delight"]
# v3.53.0 — 카나비는 새벽 블루(#6EA8FE), 쇼메이커는 DK 민트(#88DBE1 · bg #061A20)로 확정됐습니다.
ACC = {"doran": "243, 201, 123", "kanavi": "110, 168, 254", "showmaker": "136, 219, 225",
       "smash": "255, 143, 114", "delight": "255, 181, 101"}
BG = {"doran": "#0A1226", "kanavi": "#0B1B33", "showmaker": "#061A20", "smash": "#170F16", "delight": "#17100C"}

PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def rgb(s):
    """계산된 색(rgb() · rgba() · color(srgb 0~1)) → (r,g,b)"""
    s = s.strip()
    if s.startswith("#"):
        h = s.lstrip("#")
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    body = s[s.find("(") + 1:s.find(")")].replace("/", " ").replace("srgb", " ")
    nums = [x for x in body.replace(",", " ").split() if x]
    vals = [float(x) for x in nums[:4]]
    if s.startswith("color("):
        vals = [v * 255 for v in vals[:3]]
    return tuple(int(round(v)) for v in vals[:3])


def cssstr(c):
    return "%d, %d, %d" % c


def lum(c):
    def f(v):
        v = v / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = [f(x) for x in c]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


async def open_book(pg):
    for _ in range(4):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(200)
    await pg.click('[data-tab="cheer"]')
    await pg.wait_for_timeout(600)
    await pg.click('[data-fc-view="book"]')
    await pg.wait_for_timeout(900)


async def run_base(br, base, width):
    ctx = await br.new_context(viewport={"width": width, "height": 900}, device_scale_factor=1,
                               locale="ko-KR", color_scheme="dark" if base == "black" else "light",
                               timezone_id="Asia/Seoul")
    await ctx.add_init_script(
        "try{localStorage.setItem('dk.signal.lang','ko');"
        "localStorage.setItem('dk.signal.base','%s');localStorage.setItem('dk.signal.point','signal');"
        "localStorage.setItem('dk.signal.supPop.hide','2026-12-08');"
        "localStorage.setItem('dk.signal.votePop.hide','2026-12-08');}catch(e){}" % base)
    pg = await ctx.new_page()
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    await pg.goto(API + "/index.html", wait_until="load")
    await pg.wait_for_timeout(1800)
    await open_book(pg)

    tag = "%s-%d" % (base, width)
    # v3.53.0 — 440px 이하에서는 'DK SIGNAL · ' 을 접고 테마 배지를 온전히 보여 줍니다.
    vol = (await pg.locator("#bkCover .bk-vol").inner_text()).strip()
    ck("[%s] badge is MESSAGE BOOK · VOL.1" % tag,
       vol in ("DK SIGNAL · MESSAGE BOOK · VOL.1", "MESSAGE BOOK · VOL.1"), vol)

    for key in PLAYERS:
        await pg.click('[data-bk-player="%s"]' % key)
        await pg.wait_for_timeout(700)
        info = await pg.evaluate("""(k)=>{
          const c=document.getElementById('bkCover');
          const cs=getComputedStyle(c), be=getComputedStyle(c.querySelector('.bk-hero'),'::before');
          const on=document.querySelector('.bk-chips .bc.is-on');
          const oncs=getComputedStyle(on);
          return {theme:c.getAttribute('data-bk-theme'), art:be.backgroundImage,
                  badge:getComputedStyle(c.querySelector('.bk-vol')).color,
                  title:cs.color, sub:getComputedStyle(c.querySelector('.bk-sub')).color,
                  onBorder:oncs.borderTopColor, onKey:on.getAttribute('data-bk-player'),
                  bg:cs.getPropertyValue('--bk-bg').trim(),
                  overflow:document.documentElement.scrollWidth-window.innerWidth};
        }""", key)
        ck("[%s] %s · data-bk-theme" % (tag, key), info["theme"] == key, info["theme"])
        ck("[%s] %s · 표지 원화 bk-%s.webp" % (tag, key, key), ("bk-%s.webp" % key) in info["art"], info["art"][:70])
        ck("[%s] %s · 선택 칩이 그 선수 색" % (tag, key),
           info["onKey"] == key and ACC[key] in cssstr(rgb(info["onBorder"])), info["onBorder"])
        ck("[%s] %s · 배지가 그 선수 색" % (tag, key), ACC[key] in cssstr(rgb(info["badge"])), info["badge"])
        ck("[%s] %s · 팔레트 --bk-bg" % (tag, key), info["bg"].lower() == BG[key].lower(), info["bg"])
        # 카드 안 글자는 라이트 모드에서도 밝은 톤 + 대비 4.5:1 이상 (배경은 그 선수 팔레트 바탕)
        cardbg = rgb(BG[key])
        ck("[%s] %s · 제목 대비 %.2f:1" % (tag, key, ratio(rgb(info["title"]), cardbg)),
           ratio(rgb(info["title"]), cardbg) >= 4.5, info["title"])
        ck("[%s] %s · 부제 대비 %.2f:1" % (tag, key, ratio(rgb(info["sub"]), cardbg)),
           ratio(rgb(info["sub"]), cardbg) >= 4.5, info["sub"])
        ck("[%s] %s · 가로 넘침 없음" % (tag, key), info["overflow"] <= 0, info["overflow"])

    # 기존 기능: 입덕 계기 작성 · 앙케이트 보기
    txt = "테마 확인용 한 줄 — %s" % tag
    await pg.fill("#bkText", txt)
    await pg.click("#bkSend")
    await pg.wait_for_timeout(1500)
    stories = await pg.locator("#bkStoryList .bk-story").count()
    ck("[%s] 입덕 계기 작성 후 목록에 남음" % tag, stories >= 1, stories)
    opts = await pg.locator("#bkOpts .bk-opt").count()
    # v3.51.0 — 보기 수는 서버가 정합니다(4개 · 선수 문항만 5개)
    ck("[%s] 앙케이트 보기 4~5칸" % tag, opts in (4, 5), opts)
    # 1분 쿨다운(429)은 앱이 의도한 동작 — 같은 서버로 세 번 연속 글을 남길 때만 뜹니다.
    real = [e for e in errors if "429" not in e]
    ck("[%s] 콘솔 오류 없음(1분 쿨다운 429 제외)" % tag, len(real) == 0, real[:3])
    await ctx.close()


async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        await run_base(br, "black", 390)
        await run_base(br, "white", 390)
        await run_base(br, "black", 360)
        await br.close()
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
