"""v3.50.1 로컬 시안 — 플레이리스트 '가수 · 곡명 · 추천 이유' 3칸 입력 + 이유 줄 표시

    tools/with_dev.sh 8797 python3 tools/shoot_v3501_local.py 8797

 · 라이브에 실제로 있는 song:null 레코드(양요섭 - 별 …)를 그대로 시드해 복구를 확인합니다.
 · 390px 모바일 / 1280px PC 두 장을 찍습니다.
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8797"
BASE = "http://127.0.0.1:%s/" % PORT
OUT = "/workspace/downloads/dk-signal"

YANG_TEXT = "양요섭 - 별 네가 힘들때 길을 잃은것같을때 어두워도 밤하늘에 빛나는 별처럼 우리가 항상 빛나고 있을게"

INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
  localStorage.setItem('dk.signal.notifReadAt','0');
}catch(e){}"""


async def seed(pg):
    await pg.evaluate("""async (yang) => {
      const items = [
        { player:'doran', kind:'song', text: yang, nick:'', lang:'ko', date:'2026-12-07' },
        { player:'doran', kind:'song', text:'King Gnu - 雨燦々', lang:'tw', date:'2026-12-06' },
        { player:'doran', kind:'song', text:'잔나비 - 주저하는 연인들을 위해 · 도란 템포에 딱이라 생각했어요', nick:'도토리', lang:'ko', date:'2026-12-05' }
      ];
      for (const it of items) {
        await fetch('/__seed', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ items:[it] }) });
      }
    }""", YANG_TEXT)


async def open_playlist(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(300)
    await pg.evaluate("() => { const b=document.querySelector('.tab[data-tab=\"cheer\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(700)
    await pg.evaluate("() => { const b=document.querySelector('[data-fc-view=\"playlist\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(1600)


async def fill(pg):
    await pg.fill('#plSongArtist', '양요섭')
    await pg.fill('#plSongTitle', '별')
    await pg.fill('#plReason', '네가 힘들때 길을 잃은것같을때 듣고 싶어서')
    await pg.wait_for_timeout(400)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---- 모바일 390px ----
        ctx = await b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                  locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                  service_workers="block")
        await ctx.add_init_script(INIT % "ko")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "?lang=ko", wait_until="networkidle")
        await pg.wait_for_timeout(2000)
        await seed(pg)
        await open_playlist(pg)
        await fill(pg)
        pane = await pg.query_selector('#fcPanePlaylist')
        await pane.screenshot(path=OUT + "/mockup-pl-2inputs.png")
        await pg.screenshot(path=OUT + "/mockup-pl-2inputs-full.png", full_page=True)

        rows = await pg.evaluate("""() => [...document.querySelectorAll('#plList .pl-row')].map(r => ({
            title: r.querySelector('.pl-tx b') ? r.querySelector('.pl-tx b').innerText : '',
            meta: r.querySelector('.pl-tx > span') ? r.querySelector('.pl-tx > span').innerText : '',
            reason: r.querySelector('.pl-rs') ? r.querySelector('.pl-rs').innerText : '',
            h: Math.round(r.getBoundingClientRect().height),
            reasonH: r.querySelector('.pl-rs') ? Math.round(r.querySelector('.pl-rs').getBoundingClientRect().height) : 0
        }))""")
        form = await pg.evaluate("""() => {
            const q = s => document.querySelector(s);
            const send = q('#plSend');
            return {
              artist: q('#plSongArtist').value, title: q('#plSongTitle').value, reason: q('#plReason').value,
              count: q('#plCount').innerText, prev: q('#plPrev') ? q('#plPrev').innerText : '',
              prevHidden: q('#plPrev') ? q('#plPrev').hidden : null,
              sendDisabled: send ? send.disabled : null,
              sendBg: send ? getComputedStyle(send).backgroundImage.slice(0, 30) : '',
              inputs: ['#plSongArtist','#plSongTitle','#plReason'].map(s => Math.round(q(s).getBoundingClientRect().height))
            };
        }""")

        # ---- 전송 직후 바로 반영 확인 ----
        await pg.click('#plSend')
        await pg.wait_for_timeout(900)
        after = await pg.evaluate("""() => ({
            first: document.querySelector('#plList .pl-row .pl-tx b') ? document.querySelector('#plList .pl-row .pl-tx b').innerText : '',
            firstReason: document.querySelector('#plList .pl-row .pl-rs') ? document.querySelector('#plList .pl-row .pl-rs').innerText : '',
            firstArt: !!document.querySelector('#plList .pl-row .pl-th img'),
            total: document.querySelector('#plTotal') ? document.querySelector('#plTotal').innerText : '',
            tabN: document.querySelector('#fcTabPlN') ? document.querySelector('#fcTabPlN').innerText : '',
            msg: document.querySelector('#plMsg') ? document.querySelector('#plMsg').innerText : '',
            artist: document.querySelector('#plSongArtist').value,
            count: document.querySelector('#plCount').innerText
        })""")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=OUT + "/mockup-pl-sent.png", full_page=True)
        await ctx.close()

        # ---- PC 1280 ----
        ctx2 = await b.new_context(viewport={"width": 1280, "height": 1000}, device_scale_factor=2,
                                   locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul",
                                   service_workers="block")
        await ctx2.add_init_script(INIT % "ko")
        pg2 = await ctx2.new_page()
        await pg2.goto(BASE + "?lang=ko", wait_until="networkidle")
        await pg2.wait_for_timeout(2000)
        await open_playlist(pg2)
        await fill(pg2)
        pane2 = await pg2.query_selector('#fcPanePlaylist')
        await pane2.screenshot(path=OUT + "/mockup-pl-2inputs-pc.png")
        await ctx2.close()
        await b.close()

        print("rows:", json.dumps(rows, ensure_ascii=False))
        print("form:", json.dumps(form, ensure_ascii=False))
        print("after send:", json.dumps(after, ensure_ascii=False))
        print("errors:", errs[:5])

asyncio.run(main())
