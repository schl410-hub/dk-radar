"""v3.56.1 라이브 확인 — https://dk-signal.vercel.app (읽기 전용 · 아무것도 쓰지 않음)

    python3 tools/shoot_v356_live.py

 · /api/config version 3.56.0 · games/ticketing.html 200
 · 390px 홈 — 탭 6개(홈·캘린더·팬 응원·영상·전적·기록·게임) · MY PICK 아래 🎟️ 배너 · 가로 넘침 0
 · 390px 게임 탭 — 카드 3장 · 지금 플레이 → 게임 서브화면(iframe) · 닫기
 · 전적·기록 3단 스위치(솔로랭크 | 공식 경기 | 기록실) · ?tab=records 옛 링크
 · PC 1280×800 — 게임 탭 2열 · 게임 화면 넓은 레이아웃
캡처: /workspace/downloads/dk-signal/v3560-live-{home-mobile,game-tab-mobile,game-pc}.png
        (+ v3560-live-game-play-mobile.png · v3560-live-play-pc.png)
"""
import asyncio, json, os, sys, time, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

SITE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:300]) if detail else ""))


def get_json(path):
    with urllib.request.urlopen(SITE + path, timeout=25) as r:
        return json.loads(r.read().decode())


def head_status(path):
    req = urllib.request.Request(SITE + path, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status
    except Exception as e:  # noqa
        return str(e)[:120]


INIT = """try{
  if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});
}catch(e){}
try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.notifReadAt','9999999999999');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
}catch(e){}
"""


async def kill_popups(pg, n=8):
    for _ in range(n):
        await pg.evaluate("""()=>{['supPop','votePop','themeModal','notifHub','bkViewModal','installCard','surveyBn','homeCustom'].forEach(function(id){
            var e=document.getElementById(id); if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}""")
        await pg.wait_for_timeout(260)


async def new_page(p, w, h, mobile=True):
    br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
    ctx = await br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                               is_mobile=mobile, has_touch=mobile, locale="ko-KR", timezone_id="Asia/Seoul")
    await ctx.add_init_script(INIT)
    pg = await ctx.new_page()
    errors = []
    pg.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("pageerror:" + str(e)[:160]))
    return br, pg, errors


async def main():
    cfg = get_json("/api/config?t=" + str(int(time.time())))
    ck("live /api/config version 3.56.1", cfg.get("version") == "3.56.1", cfg.get("version"))
    ck("live games/ticketing.html 200", head_status("/games/ticketing.html") == 200, head_status("/games/ticketing.html"))
    ck("live game.css 200", head_status("/game.css") == 200, head_status("/game.css"))
    ck("live assets/game/ticketing-thumb.webp 200", head_status("/assets/game/ticketing-thumb.webp") == 200, None)

    async with async_playwright() as p:
        # ---------- 390 홈 ----------
        br, pg, errors = await new_page(p, 390, 900)
        await pg.goto(SITE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3200)
        await kill_popups(pg)
        labels = await pg.evaluate("()=>[...document.querySelectorAll('.tabs .tab span')].map(s=>s.textContent.trim())")
        ck("[390] 탭 6개 (…전적·기록·게임)", len(labels) == 6 and labels[4] == '전적·기록' and labels[5] == '게임', labels)
        nav = await pg.evaluate("()=>{const n=document.querySelector('.tabs');return [n.scrollWidth,n.clientWidth];}")
        ck("[390] 탭 한 줄 · 넘침 0", nav[0] <= nav[1], nav)
        bn = await pg.evaluate("""()=>{const b=document.getElementById('gameBn'); if(!b) return null;
            const r=b.getBoundingClientRect(), pk=document.getElementById('pickBanner').getBoundingClientRect();
            return {vis:!b.hidden && r.height>20, below:r.top>pk.top, gap:Math.round(r.top-pk.bottom)};}""")
        ck("[390] MY PICK 아래 티켓팅 배너", bool(bn) and bn['vis'] and bn['below'], bn)
        ovf = await pg.evaluate("()=>document.documentElement.scrollWidth - window.innerWidth")
        ck("[390] 가로 넘침 0", ovf <= 0, ovf)
        await pg.screenshot(path=OUT + "/v3560-live-home-mobile.png")

        # ---------- 390 게임 탭 ----------
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"game\"]').click()")
        await pg.wait_for_timeout(800)
        gp = await pg.evaluate("""()=>{const g=document.getElementById('panel-game');
            return {on:!g.hidden, cards:g.querySelectorAll('.gm-card').length, play:!!g.querySelector('.gm-play'),
                    soon:!!g.querySelector('.gm-soon'), next:!!g.querySelector('.gm-next')};}""")
        ck("[390] 게임 탭 — 티켓팅 카드 한 장 · 지금 플레이", gp['on'] and gp['cards'] == 1 and gp['play'] and not gp['soon'] and not gp['next'], gp)
        await pg.screenshot(path=OUT + "/v3560-live-game-tab-mobile.png")
        await pg.evaluate("()=>document.querySelector('.gm-play').click()")
        await pg.wait_for_timeout(3200)
        op = await pg.evaluate("""()=>{const v=document.getElementById('tkView'); const f=document.getElementById('tkFrame');
            return {shown:!v.hidden, src:(f.getAttribute('src')||'')};}""")
        ck("[390] 지금 플레이 → 게임 서브화면", op['shown'] and 'games/ticketing.html' in op['src'], op)
        fr = None
        for _ in range(15):
            fr = pg.frame(url=lambda u: "/games/ticketing.html" in u)
            if fr:
                break
            await pg.wait_for_timeout(400)
        st = await fr.evaluate("""()=>({book:!!document.querySelector('#scr-book.is-on'),
            theme:document.documentElement.getAttribute('data-theme'),
            clock:(document.querySelector('#serverTime')||{}).textContent,
            prompt:!!document.querySelector('a[href^="prompt:"]')})""") if fr else None
        ck("[390] 라이브 게임 화면이 앱 안에서 뜸", bool(st) and st['book'], st)
        ck("[390] 게임도 앱 테마(dark) · prompt 링크 숨김", bool(st) and st['theme'] == 'dark' and st['prompt'] is False, st)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + "/v3560-live-game-play-mobile.png")
        await pg.evaluate("()=>document.getElementById('tkBack').click()")
        await pg.wait_for_timeout(700)
        ck("[390] ‹ 게임으로 닫힘", await pg.evaluate("()=>document.getElementById('tkView').hidden"), None)

        # ---------- 전적·기록 3단 ----------
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"solo\"]').click()")
        await pg.wait_for_timeout(700)
        sw = await pg.evaluate("()=>[...document.querySelectorAll('#matchSwitch [data-match-view] span:first-child')].map(e=>e.textContent.trim())")
        ck("[390] 전적·기록 3단 스위치", sw == ['솔로랭크', '공식 경기', '기록실'], sw)
        await pg.evaluate("()=>document.querySelector('[data-match-view=\"records\"]').click()")
        await pg.wait_for_timeout(900)
        rec = await pg.evaluate("""()=>({on:!document.getElementById('recordsPane').hidden,
            rows:document.querySelectorAll('#recordsList li').length,
            who:(document.getElementById('recordsWho')||{}).textContent})""")
        ck("[390] 기록실 보기(시즌 카드)", rec['on'] and rec['rows'] >= 4, rec)
        await pg.screenshot(path=OUT + "/v3560-live-records-mobile.png")
        ck("[390] 콘솔 에러 0", not [e for e in errors if "429" not in e and "Failed to load resource" not in e and "ServiceWorkerRegistration" not in e], errors[:3])
        await br.close()

        # ---------- 옛 딥링크 ----------
        br, pg, errors = await new_page(p, 390, 900)
        await pg.goto(SITE + "/index.html?tab=records", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2600)
        await kill_popups(pg, 4)
        deep = await pg.evaluate("""()=>({tab:(document.querySelector('.tab.is-active')||{dataset:{}}).dataset.tab,
            rec:!document.getElementById('recordsPane').hidden})""")
        ck("[390] ?tab=records → 전적·기록 · 기록실 보기", deep['tab'] == 'solo' and deep['rec'] is True, deep)
        await br.close()

        # ---------- PC 1280×800 ----------
        br, pg, errors = await new_page(p, 1280, 800, mobile=False)
        await pg.goto(SITE + "/index.html?tab=game", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3200)
        await kill_popups(pg)
        pc = await pg.evaluate("""()=>{const w=document.querySelector('.gm-wrap'), m=document.querySelector('.gm-main');
            const r=w.getBoundingClientRect(), c=m.getBoundingClientRect();
            return {cardW:Math.round(c.width), centered:Math.abs((r.left+r.right)/2-window.innerWidth/2)<30,
                    ovf:document.documentElement.scrollWidth-window.innerWidth};}""")
        ck("[PC] 게임 탭 카드 한 장 가운데 · 넘침 0", pc['centered'] and pc['cardW'] <= 860 and pc['ovf'] <= 0, pc)
        await pg.screenshot(path=OUT + "/v3560-live-game-pc.png")
        await pg.evaluate("()=>document.querySelector('.gm-play').click()")
        await pg.wait_for_timeout(3600)
        pcf = await pg.evaluate("""()=>{const f=document.getElementById('tkFrame');const r=f.getBoundingClientRect();
            return {shown:!document.getElementById('tkView').hidden, w:Math.round(r.width)};}""")
        ck("[PC] 게임 화면이 넓게 채워짐", pcf['shown'] and pcf['w'] >= 1000, pcf)
        fr = None
        for _ in range(15):
            fr = pg.frame(url=lambda u: "/games/ticketing.html" in u)
            if fr:
                break
            await pg.wait_for_timeout(400)
        wide = await fr.evaluate("()=>Math.round(document.querySelector('.app').getBoundingClientRect().width)") if fr else 0
        ck("[PC] 게임 본체 와이드 레이아웃", wide >= 900, wide)
        await pg.screenshot(path=OUT + "/v3560-live-play-pc.png")
        ck("[PC] 콘솔 에러 0", not [e for e in errors if "429" not in e and "Failed to load resource" not in e and "ServiceWorkerRegistration" not in e], errors[:3])
        await br.close()

    print("\n== v3.56.1 live ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
