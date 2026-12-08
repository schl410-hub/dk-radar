"""🚗 딮붕이1 배지가 실제 화면에서 어떻게 보이는지 — 로컬(메모리 저장소)만 사용

    python3 tools/shoot_v3570_badge.py 8801
"""
import asyncio, json, os, sys, urllib.request, pathlib
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8801'
BASE = 'http://127.0.0.1:' + PORT
OUT = pathlib.Path('/workspace/downloads/dk-signal')


def api(path, body=None):
    req = urllib.request.Request(BASE + path, method='POST' if body else 'GET')
    data = None
    if body:
        data = json.dumps(body).encode()
        req.add_header('Content-Type', 'application/json')
        req.add_header('X-App-Version', '3.57.0')
    with urllib.request.urlopen(req, data=data, timeout=10) as r:
        return json.loads(r.read().decode())


async def main():
    # 배지 있는 응원 글 1개 · 티켓팅 기록 1개 (로컬 메모리 저장소)
    api('/api/cheer', {'action': 'post', 'player': 'doran', 'nick': '딮붕이팬', 'text': '7종 다 모았다! 🚗 딮붕이1 배지 확인용', 'lang': 'ko', 'badge': 'dkb1', 'device': 'v3570badge0001'})
    api('/api/ticketing', {'mode': 'normal', 'success': True, 'durationMs': 18234, 'lang': 'ko', 'nickname': '딮붕이팬', 'badge': 'dkb1', 'ts': 1})

    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ko-KR')

        pg = await ctx.new_page()
        await pg.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        for _ in range(2):
            await pg.evaluate("""() => { ['supPop','votePop','installModal'].forEach(id=>{const e=document.getElementById(id); if(e){e.hidden=true;e.style.display='none';}}); document.body.style.overflow=''; }""")
            await pg.wait_for_timeout(400)
        await pg.wait_for_timeout(1500)
        n = await pg.eval_on_selector_all('#fcList .ann.dkb1', 'els => els.length')
        print('cheer badge chips:', n)
        if n:
            el = await pg.query_selector('#fcList .ci:has(.ann.dkb1)')
            await el.scroll_into_view_if_needed()
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / 'v3570-badge-cheer.png'))

        pg2 = await ctx.new_page()
        await pg2.add_init_script("""try{ const got={}; ['doran','kanavi','showmaker','smash','delight','car','fan'].forEach(k=>got[k]={at:new Date().toISOString(),fast:0}); localStorage.setItem('dk.signal.dex', JSON.stringify({got,spawn:false,title:true,doneAt:1759999999000})); }catch(e){}""")
        await pg2.goto(BASE + '/games/ticketing.html?embed=1&theme=dark&lang=ko', wait_until='networkidle')
        await pg2.wait_for_timeout(2200)
        nb = await pg2.eval_on_selector_all('#lbList .lb-badge', 'els => els.length')
        print('ticketing badge chips:', nb)
        el2 = await pg2.query_selector('#lbList')
        if el2:
            await el2.scroll_into_view_if_needed()
            await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=str(OUT / 'v3570-badge-ticketing.png'))
        await b.close()

asyncio.run(main())
