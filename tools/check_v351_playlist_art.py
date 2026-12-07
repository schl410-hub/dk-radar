"""v3.51.0 플레이리스트 앨범 표지 — 한국 곡(KR/US/JP 스토어 + 유튜브 썸네일 폴백) 로컬 확인.

    tools/with_dev.sh 8793 python3 tools/check_v351_playlist_art.py 8793

 · '양요섭 - 별' 을 실제로 등록한 뒤, 첫 곡 행의 표지 <img src> 가
   mzstatic(iTunes 표지) 또는 ytimg(유튜브 오피셜 썸네일) 로 채워지는지 봅니다.
 · 음표(♪) 아이콘만 남으면 실패입니다.
"""
import asyncio
import json
import os
import sys
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8793"
BASE = f"http://127.0.0.1:{PORT}/index.html"
API = f"http://127.0.0.1:{PORT}"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def post_json(path, body, headers=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", **(headers or {})})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
}catch(e){}
try{ localStorage.removeItem('dk.signal.itunes.v2'); }catch(e){}
"""


async def kill_popups(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(180)


async def main():
    d = post_json("/api/cheer", {"action": "post", "player": "doran", "nick": "노래추천팬", "kind": "song",
                                 "text": "양요섭 - 별 · 새벽에 듣기 좋아서", "lang": "ko", "device": "pl-art-seed"},
                  {"x-forwarded-for": "10.9.9.9"})
    print("seed song:", d.get("ok"), (d.get("item") or {}).get("song"))

    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(1200)
        await kill_popups(pg)
        await pg.evaluate("()=>{const b=document.querySelector('.tab[data-tab=\"cheer\"]');if(b)b.click();}")
        await pg.wait_for_timeout(600)
        await kill_popups(pg)
        await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"playlist\"]');if(b)b.click();}")
        await pg.wait_for_timeout(1200)
        await kill_popups(pg)

        # 표지 조회는 한 곡씩(220ms 간격) — 최대 25초 기다립니다.
        src = ""
        for _ in range(50):
            info = await pg.evaluate("""()=>{
              const row=document.querySelector('#plList .pl-row') || document.querySelector('.pl-row');
              if(!row) return null;
              const img=row.querySelector('img');
              const note=row.querySelector('.pl-th span, .pl-note');
              const title=(row.querySelector('.pl-name, .pl-t, b, strong')||{}).textContent||row.innerText;
              return {src: img? img.getAttribute('src'):'', note: note? note.textContent.trim():'', title: title.slice(0,60)};
            }""")
            if info and info["src"]:
                src = info["src"]
                break
            await pg.wait_for_timeout(500)

        row_txt = await pg.evaluate("""()=>{const r=document.querySelector('.pl-row');return r? r.innerText.replace(/\\s+/g,' ').slice(0,120):'';}""")
        ck("playlist row for 양요섭 - 별 exists", "양요섭" in (row_txt or "") and "별" in (row_txt or ""), row_txt)
        ck("album art filled (iTunes artwork or YouTube thumbnail)", bool(src) and ("mzstatic.com" in src or "ytimg.com" in src), src)
        ck("no empty note icon left", not (src == "" and "♪" in (row_txt or "")), row_txt)

        await pg.evaluate("()=>{const r=document.querySelector('.pl-row');if(r)r.scrollIntoView({block:'center'});}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(OUT, "v351-playlist-art-390-ko.png"))
        await br.close()

    print("\n== check_v351_playlist_art ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
