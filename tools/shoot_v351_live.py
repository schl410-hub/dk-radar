"""v3.51.0 라이브 확인 캡처 (읽기 전용 · GET 만) — https://dk-signal.vercel.app

    python3 tools/shoot_v351_live.py

 · 390px 모바일(ko): 메시지북 5인 테마 표지(도란·쇼메이커·스매쉬) · 03 첫인상 vs 현인상 ·
   오늘의 질문(Qn / 48) · 주간 앙케이트(P5 선수 5보기) · 플레이리스트 '양요섭 - 별' 표지
 · 쓰기(POST)·하트·투표는 하지 않습니다. 화면 캡처만.
"""
import asyncio
import os
import sys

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


async def kill_popups(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub','langPop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(200)


async def click_sel(pg, sel):
    await pg.evaluate("(s)=>{const b=document.querySelector(s); if(b) b.click();}", sel)


async def tab_cheer(pg):
    await kill_popups(pg)
    await click_sel(pg, '.tab[data-tab="cheer"]')
    await pg.wait_for_timeout(900)
    await kill_popups(pg)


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
        await tab_cheer(pg)

        # ---------- 오늘의 질문 ----------
        await click_sel(pg, '[data-fc-view="cheer"]')
        await pg.wait_for_timeout(1600)
        await kill_popups(pg)
        await pg.evaluate("()=>{const e=document.getElementById('fcQ');if(e)e.scrollIntoView({block:'center'});}")
        await pg.wait_for_timeout(500)
        q = await pg.evaluate("""()=>{
          const t=(document.querySelector('#fcQText')||{}).textContent||'';
          const c=(document.querySelector('#fcQNo')||{}).textContent||'';
          const chips=[...document.querySelectorAll('#fcQHints .q-chip .q-cl')].map(e=>e.textContent.trim());
          return {t:t,c:c,chipN:chips.length,chips:chips};
        }""")
        print("LIVE question:", q)
        await pg.screenshot(path=f"{OUT}/v351-live-question-390-ko.png")

        # ---------- 메시지북 · 03 · 앙케이트 · 5인 테마 ----------
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="book"]')
        await pg.wait_for_timeout(2000)
        await kill_popups(pg)

        poll = await pg.evaluate("""()=>{
          const opts=[...document.querySelectorAll('#bkOpts .bk-opt')];
          return {n:opts.length, labels:opts.map(o=>o.querySelector('.bo-t').textContent.trim()),
                  q:(document.querySelector('#bkPollQ')||{}).textContent||''};
        }""")
        print("LIVE poll:", poll)
        await pg.evaluate("()=>{const e=document.getElementById('bkPollSec');if(e)e.scrollIntoView({block:'center'});}")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/v351-live-poll-390-ko.png")

        fi = await pg.evaluate("""()=>{
          const cards=[...document.querySelectorAll('#bkFiList .fi-card')];
          const bar=[...document.querySelectorAll('#bkFiFilter .fi-fc')].map(b=>b.textContent.trim());
          return {cards:cards.length, bar:bar,
                  empty:(document.querySelector('#bkFiEmpty')||{}).textContent||'',
                  total:(document.querySelector('#bkFirstTotal')||{}).textContent||''};
        }""")
        print("LIVE 03:", fi)
        await pg.evaluate("()=>{const e=document.getElementById('bkFirstSec');if(e)e.scrollIntoView({block:'start'});}")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{OUT}/v351-live-firstimp-390-ko.png")

        for key in ("doran", "showmaker", "smash"):
            await pg.evaluate("(k)=>{const b=document.querySelector('[data-bk-player=\"'+k+'\"]');if(b)b.click();}", key)
            await pg.wait_for_timeout(1400)
            await kill_popups(pg)
            theme = await pg.eval_on_selector("#bkCover", "e=>e.getAttribute('data-bk-theme')")
            print("LIVE book theme", key, "->", theme)
            await pg.evaluate("()=>{const e=document.getElementById('bkCover');if(e)e.scrollIntoView({block:'center'});}")
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=f"{OUT}/v351-live-book-theme-{key}-390.png")

        # ---------- 플레이리스트 '양요섭 - 별' 표지 (도란 목록으로 돌아와서) ----------
        await pg.evaluate("()=>{const b=document.querySelector('[data-bk-player=\"doran\"]');if(b)b.click();}")
        await pg.wait_for_timeout(1200)
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="playlist"]')
        await pg.wait_for_timeout(1200)
        await kill_popups(pg)
        # 표지 조회는 한 곡씩(220ms 간격) + 첫 곡은 스크롤 뒤에 시작합니다.
        await pg.evaluate("""()=>{const rows=[...document.querySelectorAll('.pl-row')];
          for (const r of rows) { if ((r.innerText||'').indexOf('양요섭')>-1) { r.scrollIntoView({block:'center'}); return; } }}""")
        await pg.wait_for_timeout(400)
        src = ""
        for _ in range(60):
            info = await pg.evaluate("""()=>{
              const rows=[...document.querySelectorAll('.pl-row')];
              for (const r of rows) {
                const txt=r.innerText||'';
                if (txt.indexOf('양요섭')>-1 || txt.indexOf('별')>-1) {
                  const img=r.querySelector('img');
                  return {src: img? img.getAttribute('src'):'', txt: txt.replace(/\\s+/g,' ').slice(0,80)};
                }
              }
              return null;
            }""")
            if info and info.get("src"):
                src = info["src"]
                print("LIVE playlist art:", info)
                break
            await pg.wait_for_timeout(500)
        if not src:
            dump = await pg.evaluate("""()=>({rows:[...document.querySelectorAll('.pl-row')].map(r=>({t:(r.innerText||'').replace(/\\s+/g,' ').slice(0,40),i:(r.querySelector('img')||{getAttribute:()=>null}).getAttribute('src')})), ls:(localStorage.getItem('dk.signal.itunes.v2')||'').slice(0,300)})""")
            print("LIVE playlist art: (still empty)", dump)
        await pg.evaluate("""()=>{const rows=[...document.querySelectorAll('.pl-row')];
          for (const r of rows) { if ((r.innerText||'').indexOf('양요섭')>-1) { r.scrollIntoView({block:'center'}); return; } }}""")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/v351-live-playlist-390-ko.png")

        print("pageerrors:", errs[:3])
        await br.close()


asyncio.run(main())
