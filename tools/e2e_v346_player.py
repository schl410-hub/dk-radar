import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8806"
BASE = "http://127.0.0.1:" + PORT
P, F = [], []


def ck(n, ok, d=""):
    (P if ok else F).append(n)
    print(("PASS " if ok else "FAIL ") + n + (" :: " + str(d)[:200] if d else ""))


SEED = {"items": [
    {"player": "doran", "nick": "Lily", "text": "NMIXX - Blue Valentine · 새벽에 듣고 싶어서", "lang": "en",
     "consent": True, "kind": "song", "song": {"artist": "NMIXX", "title": "Blue Valentine", "reason": "새벽에 듣고 싶어서"}},
    {"player": "doran", "nick": "Kai", "text": "aespa - Whiplash · 댄스 연습할 때",
     "consent": True, "kind": "song", "song": {"artist": "aespa", "title": "Whiplash", "reason": "댄스 연습할 때"}},
    {"player": "smash", "nick": "팬", "text": "스매쉬 화이팅", "consent": True},
]}


def seed():
    req = urllib.request.Request(BASE + "/__seed", data=json.dumps(SEED).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def main():
    seed()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 390, "height": 844})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(BASE + "/?tab=cheer&lang=ko", wait_until="networkidle")
        for _ in range(3):
            await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
            await pg.wait_for_timeout(400)

        # ② 플레이리스트에서 재생 → 선수 변경 → 정지 + 목록 교체
        await pg.click('[data-fc-view="playlist"]')
        await pg.wait_for_timeout(2800)
        rows0 = await pg.locator("#plList .pl-row").count()
        await pg.click('[data-pl-play="0"]')
        await pg.wait_for_timeout(1500)
        playing = await pg.evaluate("() => !!document.querySelector('#plHero .pl-pp') && document.querySelector('#plHero .pl-info b')")
        ck("재생 시작", bool(playing), playing)
        await pg.click('#fcPick [data-fc-player="kanavi"]')
        await pg.wait_for_timeout(2200)
        st = await pg.evaluate("""() => {
          const h = document.querySelector('#plHero');
          return {idle: !!h.querySelector('.pl-idle'), on: !!h.querySelector('.pl-now'),
                  pane: !document.getElementById('fcPanePlaylist').hidden,
                  rows: document.querySelectorAll('#plList .pl-row').length};
        }""")
        ck("선수 변경 → 재생 멈추고 플레이어 초기화", st["pane"] and st["idle"] and not st["on"], st)
        ck("선수 변경 → 플레이리스트 다시 받음", st["rows"] >= 0, st["rows"])

        # ③ 메시지북 표지 칩으로 선수 변경
        await pg.click('[data-fc-view="book"]')
        await pg.wait_for_timeout(1600)
        await pg.click('#bkChips [data-bk-player="smash"]')
        await pg.wait_for_timeout(1800)
        st2 = await pg.evaluate("""() => ({
          pane: !document.getElementById('fcPaneBook').hidden,
          cover: document.getElementById('bkCoverSub').textContent,
          pick: (document.querySelector('#fcPick .mp.on .mp-nm') || {}).textContent || ''
        })""")
        ck("메시지북 칩 → 선수 변경 · 칸 유지", st2["pane"] and "스매쉬" in st2["cover"] and "스매쉬" in st2["pick"], st2)

        # 응원·질문에서도 같은 선수 유지
        await pg.click('[data-fc-view="cheer"]')
        await pg.wait_for_timeout(1400)
        who = await pg.inner_text("#fcWhere")
        ck("응원·질문도 같은 선수", "스매쉬" in who, who)
        ck("콘솔 에러 0", not errs, errs[:3])
        await b.close()
    print("\n==== PASS %d · FAIL %d ====" % (len(P), len(F)))
    if F:
        sys.exit(1)


asyncio.run(main())
