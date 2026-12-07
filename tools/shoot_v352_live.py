"""v3.52.0 라이브 확인 — https://dk-signal.vercel.app 390px (읽기 전용 · 아무것도 쓰지 않음)

    python3 tools/shoot_v352_live.py

 · /api/config version 3.52.0 · book=1 map 에 예시 1곳(카페빌지워터)
 · 04 코너 '참여하기' · 문구 · 구역 칩 · 핀 · 카드(링크·가볼래요·신고)
 · 등록 시트 6칸(열기만 · 전송하지 않음)
 · 캡처: /workspace/downloads/dk-signal/v3520-live-04-map.png · v3520-live-04-sheet.png
"""
import asyncio, json, os, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app/index.html"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def get_json(path):
    with urllib.request.urlopen("https://dk-signal.vercel.app" + path, timeout=15) as r:
        return json.loads(r.read().decode())


def init_js(lang="ko"):
    return """try{
  if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});
}catch(e){}
try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
  localStorage.setItem('dk.signal.cheerView','book');
  localStorage.setItem('dk.signal.notifReadAt','0');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
}catch(e){}
""" % lang


async def main():
    cfg = get_json("/api/config")
    ck("live /api/config version 3.52.0", cfg.get("version") == "3.52.0", cfg.get("version"))
    book = get_json("/api/cheer?book=1&player=doran&device=live-shoot")
    m = book.get("map") or {}
    ck("live book=1 carries map with only the example card", m.get("total") == 1 and
       (m.get("items") or [{}])[0].get("id") == "seed-bilgewater" and
       m.get("counts") == {"all": 1, "rollpark": 1, "office": 0, "etc": 0}, m.get("counts"))

    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(init_js("ko"))
        pg = await ctx.new_page()
        errors = []
        pg.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(1800)
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
        await pg.evaluate("()=>{document.querySelector('.tab[data-tab=\"cheer\"]').click();}")
        await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"book\"]'); if(b) b.click();}")
        await pg.wait_for_timeout(1800)
        await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true;});}")
        await pg.evaluate("()=>{const s=document.querySelector('#bkMapSec'); if(s) s.scrollIntoView({block:'start'});}")
        await pg.wait_for_timeout(900)

        ver = await pg.evaluate("()=>window.I18N? (window.I18N.t('bk.mapTitle')) : ''")
        ck("live app has the 04 map strings", ver == "팬들이 모으는 맛집 지도", ver)
        st = await pg.evaluate("""()=>{
          const sec=document.querySelector('#bkMapSec');
          const corners=[...document.querySelectorAll('.bk-grid .bk-corner')].map(e=>({no:e.querySelector('.bc-no').textContent.trim(),open:e.classList.contains('is-open'),soon:e.classList.contains('is-soon')}));
          const cards=[...document.querySelectorAll('#mpList .mp-card')];
          return {sec:!!sec, corners:corners, chips:[...document.querySelectorAll('#mpAreas .mp-ac')].map(x=>x.textContent.trim()),
            pins:document.querySelectorAll('#mpPins .mp-pin').length, cards:cards.length,
            name:cards[0]?cards[0].querySelector('.mp-top b').textContent.trim():'',
            total:document.querySelector('#mpTotal').textContent.trim(),
            sub:sec?sec.querySelector('small').textContent.trim():''};
        }""")
        ck("live 04 corner is open · 05 is 준비 중", st["corners"][3]["open"] and not st["corners"][3]["soon"] and st["corners"][4]["soon"], st["corners"])
        ck("live sentence · chips · pin · example card", st["sub"] == "멤버들과 팬들에게 소개해 줄 맛집을 많이많이 등록해 주세요!" and
           len(st["chips"]) == 4 and st["pins"] == 1 and st["cards"] == 1 and st["name"] == "카페빌지워터" and st["total"] == "1곳", st)
        await pg.screenshot(path=f"{OUT}/v3520-live-04-map.png")

        await pg.evaluate("()=>document.querySelector('#mpOpen').click()")
        await pg.wait_for_timeout(700)
        sh = await pg.evaluate("""()=>{const s=document.querySelector('#mpSheet');
          return {open:s.classList.contains('is-open'), nums:[...s.querySelectorAll('.mps-n')].map(x=>x.textContent.trim()),
            send:document.querySelector('#mpSend').disabled,
            notice:s.querySelector('.fcs-note').textContent.trim()};}""")
        ck("live register sheet opens with six fields (nothing sent)", sh["open"] and sh["nums"] == ["1", "2", "3", "4", "5", "6"] and sh["send"] and
           sh["notice"] == "메시지북에 들어갈 수 있어요 · 중복·광고 확인 후 지도에 올라가요", sh)
        await pg.screenshot(path=f"{OUT}/v3520-live-04-sheet.png")
        await pg.evaluate("()=>document.querySelector('#mpSheetX').click()")
        await pg.wait_for_timeout(300)

        ck("no console errors on live", not [e for e in errors if "429" not in e and "Failed to load resource" not in e], errors[:3])
        await br.close()

    print("\n== v3.52.0 live ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
