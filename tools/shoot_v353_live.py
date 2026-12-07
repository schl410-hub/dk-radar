"""v3.53.0 라이브 확인 — https://dk-signal.vercel.app 390px (읽기 전용 · 아무것도 쓰지 않음)

    python3 tools/shoot_v353_live.py

 · /api/config version 3.53.0
 · 메시지북: 테마 배너가 서브탭 위 · .fc-who 숨김 · 코너는 01만 열림 · 테마 배지/한 줄 문구
 · 📖 표지 보기 팝업: 도란 세로 표지 + 다섯 명 이야기 5줄
 · 캡처: /workspace/downloads/dk-signal/v3530-live-doran.png · v3530-live-popup.png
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
    cfg = get_json("/api/config?t=1")
    ck("live /api/config version 3.53.0", cfg.get("version") == "3.53.0", cfg.get("version"))

    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(init_js("ko"))
        pg = await ctx.new_page()
        errors = []
        pg.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(2000)
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"cheer\"]').click()")
        await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"book\"]'); if(b) b.click();}")
        await pg.wait_for_timeout(2000)
        await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true;});}")

        st = await pg.evaluate("""()=>{
          const cover=document.querySelector('#bkCover'), who=document.querySelector('.fc-who'), pills=document.querySelector('#fcTabs');
          const r=e=>e?e.getBoundingClientRect():null;
          return {coverHidden:cover.hidden, whoHidden:who.hidden,
                  order:(r(cover)&&r(pills))?Math.round(r(pills).top-r(cover).bottom):-999,
                  theme:document.querySelector('#bkThemeName').textContent.trim(),
                  title:document.querySelector('#bkTitle').textContent.trim(),
                  sub:document.querySelector('#bkCoverSub').textContent.trim(),
                  line:document.querySelector('#bkLine').textContent.trim(),
                  view:document.querySelector('#bkView').textContent.trim(),
                  open:[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).map(s=>s.getAttribute('data-bk-sec')),
                  ems:[...document.querySelectorAll('[data-bk-go]')].map(b=>b.querySelector('em').textContent.trim()),
                  heroH:Math.round(document.querySelector('.bk-hero').getBoundingClientRect().height),
                  art:getComputedStyle(document.querySelector('.bk-hero'),'::before').backgroundImage,
                  ovf:document.documentElement.scrollWidth-window.innerWidth};}""")
        ck("live banner replaces the player box and sits above the sub tabs",
           not st["coverHidden"] and st["whoHidden"] and st["order"] >= 0, st)
        ck("live doran theme badge · title · line", st["theme"] == "은하수 · 밤의 여정" and
           st["title"] == "다섯 명에게 전할 책" and st["sub"] == "도란에게 전할 이야기" and
           st["line"] == "낭만을 따라 걸어온 빛나는 여정" and "bk-doran.webp" in st["art"], st)
        ck("live only 01 is open · 열림 ▲", st["open"] == ["story"] and st["ems"][0] == "열림 ▲", st)
        ck("live no horizontal overflow (390px)", st["ovf"] <= 0, st["ovf"])
        await pg.screenshot(path=f"{OUT}/v3530-live-doran.png")

        # 코너 교체 — 03 을 누르면 03 만
        await pg.evaluate("()=>document.querySelector('[data-bk-go=\"first\"]').click()")
        await pg.wait_for_timeout(700)
        sw = await pg.evaluate("()=>[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).map(s=>s.getAttribute('data-bk-sec'))")
        ck("live clicking 03 swaps the open corner", sw == ["first"], sw)
        await pg.evaluate("()=>document.querySelector('[data-bk-go=\"story\"]').click()")
        await pg.wait_for_timeout(600)

        # 표지 보기 팝업
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(700)
        pop = await pg.evaluate("""()=>({open:!document.querySelector('#bkViewModal').hidden,
          art:document.querySelector('#bkvArt').style.backgroundImage,
          name:document.querySelector('#bkvName').textContent.trim(),
          head:document.querySelector('#bkViewStoryHead').textContent.trim(),
          lines:[...document.querySelectorAll('#bkvList li')].map(li=>li.textContent.trim()),
          on:[...document.querySelectorAll('#bkvList li.is-on')].length,
          ovf:document.documentElement.scrollWidth-window.innerWidth})""")
        ck("live cover popup: doran vertical cover + 5 story lines", pop["open"] and
           "bk-doran-cover.webp" in pop["art"] and pop["name"] == "도란" and
           len(pop["lines"]) == 5 and pop["on"] == 1 and pop["lines"][0] == "도란 은하수로 출발", pop)
        ck("live popup fits 390px", pop["ovf"] <= 0, pop["ovf"])
        await pg.screenshot(path=f"{OUT}/v3530-live-popup.png")
        await pg.evaluate("()=>document.querySelector('#bkViewClose').click()")
        await pg.wait_for_timeout(300)

        ck("no console errors on live", not [e for e in errors if "429" not in e and "Failed to load resource" not in e], errors[:3])
        await br.close()

    print("\n== v3.53.0 live ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
