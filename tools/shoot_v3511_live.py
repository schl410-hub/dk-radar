"""v3.51.1 라이브 확인 캡처 (읽기 전용 · GET 만) — https://dk-signal.vercel.app

    python3 tools/shoot_v3511_live.py

 · 메시지북 02 앙케이트: 도란 탭 · 카나비 탭을 나란히 찍어 선수별로 따로 집계되는지 확인
   (P5 는 그 선수의 책에서 본인을 뺀 나머지 4명이 보기)
 · 응원·질문 탭 [🎵 노래 추천] 모드: 가수 · 곡명 · 추천 이유 3칸
 · 쓰기(POST)·투표는 하지 않습니다. 화면 캡처만.
"""
import asyncio, os, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://dk-signal.vercel.app/"
OUT = "/workspace/downloads/dk-signal"
INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
  localStorage.setItem('dk.signal.fs','normal');
  localStorage.setItem('dk.signal.nfSeen', String(Date.now()));
}catch(e){}
"""

async def kill(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub','langPop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(150)

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(2200)
        await kill(pg)
        await pg.evaluate("()=>{const b=document.querySelector('.tab[data-tab=\"cheer\"]');if(b)b.click();}")
        await pg.wait_for_timeout(900)
        await kill(pg)
        await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"book\"]');if(b)b.click();}")
        await pg.wait_for_timeout(2000)
        await kill(pg)

        for key in ("doran", "kanavi"):
            await pg.evaluate("(k)=>{const b=document.querySelector('[data-bk-player=\"'+k+'\"]');if(b)b.click();}", key)
            await pg.wait_for_timeout(1600)
            await kill(pg)
            info = await pg.evaluate("""()=>{
              const opts=[...document.querySelectorAll('#bkOpts .bk-opt')];
              return {n:opts.length, labels:opts.map(o=>o.querySelector('.bo-t').textContent.trim()),
                      nums:opts.map(o=>o.querySelector('.bo-n').textContent.trim()),
                      q:(document.querySelector('#bkPollQ')||{}).textContent||'',
                      total:(document.querySelector('#bkPollTotal')||{}).textContent||''};
            }""")
            print("LIVE poll", key, info)
            await pg.evaluate("()=>{const e=document.getElementById('bkPollSec');if(e)e.scrollIntoView({block:'center'});}")
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=f"{OUT}/v3511-live-poll-{key}-390.png")

        # 응원·질문 탭 [🎵 노래 추천] 3칸
        await kill(pg)
        await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"cheer\"]');if(b)b.click();}")
        await pg.wait_for_timeout(1200)
        await kill(pg)
        await pg.evaluate("()=>{const b=document.querySelector('#fcMode [data-fc-kind=\"song\"]');if(b)b.click();}")
        await pg.wait_for_timeout(700)
        song = await pg.evaluate("""()=>{
          const f=document.getElementById('fcSongForm');
          const c=document.querySelector('#fcFree .cheer-form');
          return {formHidden: f?f.hidden:null, fields:['fcSongArtist','fcSongTitle','fcSongReason'].map(id=>{
            const e=document.getElementById(id); return e?{id:id, ph:e.getAttribute('placeholder'), max:e.getAttribute('maxlength')}:null; }),
            textHidden: c?c.hidden:null,
            hint:(document.querySelector('#fcModeHint')||{}).textContent||'',
            cnt:(document.querySelector('#fcCount')||{}).textContent||''};
        }""")
        print("LIVE song form:", song)
        await pg.evaluate("()=>{const e=document.getElementById('fcSongForm');if(e)e.scrollIntoView({block:'center'});}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/v3511-live-cheer-song-3fields-390.png")
        print("pageerrors:", errs[:3])
        await br.close()

asyncio.run(main())
