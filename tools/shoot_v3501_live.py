"""v3.50.1 라이브 확인 — https://dk-signal.vercel.app 플레이리스트 (390px · 1280px)

    python3 tools/shoot_v3501_live.py [out_dir]

 · 라이브 doran 플레이리스트에서 '양요섭 - 별'이 곡명·가수·추천 이유까지 보이는지,
 · 3칸 입력(가수·곡명·추천 이유)과 '이렇게 담겨요' 미리보기가 실제로 그려지는지 확인합니다.
 · 쓰기(POST)는 하지 않습니다 — 팬 게시판에 검수용 글이 남지 않게 GET 만 씁니다.
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/dk-signal"
BASE = "https://dk-signal.vercel.app/"

INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.notifReadAt','0');
}catch(e){}"""


async def open_playlist(pg):
    for _ in range(4):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(300)
    await pg.evaluate("() => { const b=document.querySelector('.tab[data-tab=\"cheer\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(900)
    await pg.evaluate("() => { const b=document.querySelector('[data-fc-view=\"playlist\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(2200)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---------- 모바일 390 ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                  locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                  service_workers="block")
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "?lang=ko", wait_until="networkidle", timeout=60000)
        await pg.wait_for_timeout(2500)
        ver = await pg.evaluate("() => (document.querySelector('.ver') ? document.querySelector('.ver').innerText : '')")
        await open_playlist(pg)
        await pg.fill('#plSongArtist', '양요섭')
        await pg.fill('#plSongTitle', '별')
        await pg.fill('#plReason', '네가 힘들때 길을 잃은것같을때 듣고 싶어서')
        await pg.wait_for_timeout(1800)
        pane = await pg.query_selector('#fcPanePlaylist')
        await pane.screenshot(path=OUT + "/v3501-pl-live.png")
        await pg.screenshot(path=OUT + "/v3501-pl-live-full.png", full_page=True)

        info = await pg.evaluate("""() => {
          const q = s => document.querySelector(s);
          const rows = [...document.querySelectorAll('#plList .pl-row')].map(r => ({
            title: r.querySelector('.pl-tx b') ? r.querySelector('.pl-tx b').innerText : '',
            meta: r.querySelector('.pl-tx > span') ? r.querySelector('.pl-tx > span').innerText : '',
            reason: r.querySelector('.pl-rs') ? r.querySelector('.pl-rs').innerText : '',
            art: !!r.querySelector('.pl-th img'),
            h: Math.round(r.getBoundingClientRect().height)
          }));
          return {
            ver: q('.ver') ? q('.ver').innerText : '',
            rows,
            count: q('#plCount') ? q('#plCount').innerText : '',
            prev: q('#plPrev') ? q('#plPrev').innerText : '',
            prevHidden: q('#plPrev') ? q('#plPrev').hidden : null,
            inputs: ['#plSongArtist','#plSongTitle','#plReason'].map(s => Math.round(q(s).getBoundingClientRect().height)),
            sendDisabled: q('#plSend') ? q('#plSend').disabled : null,
            pick: [...document.querySelectorAll('#fcPick .mp')].map(e => e.innerText.replace(/\\n/g,' '))
          };
        }""")
        await ctx.close()

        # ---------- PC 1280 ----------
        ctx2 = await b.new_context(viewport={"width": 1280, "height": 1000}, device_scale_factor=2,
                                   locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                   service_workers="block")
        await ctx2.add_init_script(INIT)
        pg2 = await ctx2.new_page()
        await pg2.goto(BASE + "?lang=ko", wait_until="networkidle", timeout=60000)
        await pg2.wait_for_timeout(2500)
        await open_playlist(pg2)
        await pg2.fill('#plSongArtist', '양요섭')
        await pg2.fill('#plSongTitle', '별')
        await pg2.fill('#plReason', '네가 힘들때 길을 잃은것같을때 듣고 싶어서')
        await pg2.wait_for_timeout(1500)
        pane2 = await pg2.query_selector('#fcPanePlaylist')
        await pane2.screenshot(path=OUT + "/v3501-pl-live-pc.png")
        await ctx2.close()
        await b.close()
        print("info:", json.dumps(info, ensure_ascii=False))
        print("errors:", errs[:5])

asyncio.run(main())
