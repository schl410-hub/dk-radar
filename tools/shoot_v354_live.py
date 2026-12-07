"""v3.54.0 라이브 확인 — https://dk-signal.vercel.app 390px (읽기 전용 · 아무것도 쓰지 않음)

    python3 tools/shoot_v354_live.py

 · /api/config version 3.54.0
 · 세 탭(응원·질문 | 플레이리스트 | 메시지북) 모두 위쪽 5인 테마 배너 · 부제만 탭에 맞게
 · 배너 큰 제목 = 다섯 개의 빛, 하나의 도착지
 · 📖 표지 보기 팝업 오른쪽 = 다섯 개의 밤이 이어지는 이야기 + 클로드 5줄
 · 캡처: /workspace/downloads/dk-signal/v3540-live-cheer.png · v3540-live-popup.png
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
  localStorage.setItem('dk.signal.cheerView','cheer');
  localStorage.setItem('dk.signal.notifReadAt','0');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
}catch(e){}
""" % lang


async def open_live(p, lang):
    br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
    ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                               locale="ko-KR" if lang == "ko" else "en-US", timezone_id="Asia/Seoul")
    await ctx.add_init_script(init_js(lang))
    pg = await ctx.new_page()
    errors = []
    pg.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    await pg.goto(BASE, wait_until="domcontentloaded")
    await pg.wait_for_timeout(2200)
    await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
    await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"cheer\"]').click()")
    await pg.wait_for_timeout(1200)
    return br, pg, errors


async def banner_state(pg):
    return await pg.evaluate("""()=>{const c=document.querySelector('#bkCover'),p=document.querySelector('#fcTabs');
      const r=e=>e?e.getBoundingClientRect():null;const cr=r(c),pr=r(p);
      return {hidden:c.hidden, top:Math.round(cr.top), ptop:Math.round(pr.top),
        title:document.querySelector('#bkTitle').textContent.trim(),
        sub:document.querySelector('#bkCoverSub').textContent.trim(),
        theme:document.querySelector('#bkCoverSub')?document.querySelector('#bkThemeName').textContent.trim():'',
        chips:document.querySelectorAll('#bkChips .bc').length,
        ovf:document.documentElement.scrollWidth-window.innerWidth,
        view:document.querySelector('#bkView').textContent.trim()};}""")


async def main():
    cfg = get_json("/api/config?t=" + str(int(__import__("time").time())))
    ck("live /api/config version 3.54.0", cfg.get("version") == "3.54.0", cfg.get("version"))

    want = [("cheer", "도란에게 남기는 응원"), ("playlist", "도란에게 추천할 곡"), ("book", "도란에게 전할 이야기")]

    async with async_playwright() as p:
        br, pg, errors = await open_live(p, "ko")
        heights = []
        for view, sub in want:
            await pg.evaluate("()=>document.querySelector('[data-fc-view=\"%s\"]').click()" % view)
            await pg.wait_for_timeout(1100)
            st = await banner_state(pg)
            heights.append(st["top"] - st["ptop"])
            ck("[%s] live banner above the sub tabs · subtitle · title" % view,
               st["hidden"] is False and st["top"] < st["ptop"] and st["sub"] == sub and
               st["title"] == "다섯 개의 빛, 하나의 도착지" and st["chips"] == 5 and st["ovf"] <= 0, st)
            if view == "cheer":
                await pg.evaluate("()=>window.scrollTo(0,0)")
                await pg.wait_for_timeout(400)
                await pg.screenshot(path=f"{OUT}/v3540-live-cheer.png")
        ck("live banner keeps its place when tabs move", len(set(heights)) == 1, heights)

        # 메시지북 → 📖 표지 보기 팝업 (오른쪽 스토리)
        await pg.evaluate("()=>document.querySelector('[data-fc-view=\"book\"]').click()")
        await pg.wait_for_timeout(1200)
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(900)
        pop = await pg.evaluate("""()=>{const m=document.querySelector('#bkViewModal');
          const st=document.querySelector('.bkv-story');
          return {open:!m.hidden,
            head:document.querySelector('#bkViewStoryHead').textContent.trim(),
            lines:[...document.querySelectorAll('#bkvList li')].map(li=>li.textContent.trim()),
            on:[...document.querySelectorAll('#bkvList li')].filter(li=>li.classList.contains('is-on')).map(li=>li.textContent.trim()),
            clip:[...document.querySelectorAll('#bkvList li')].map(li=>li.scrollWidth-li.clientWidth).filter(v=>v>1),
            storyOv:Math.round(st.scrollWidth-st.clientWidth),
            name:document.querySelector('#bkvName').textContent.trim(),
            art:document.querySelector('#bkvArt').style.backgroundImage,
            docW:document.documentElement.scrollWidth};}""")
        ck("live cover popup opens with the doran cover", pop["open"] and pop["name"] == "도란" and
           "bk-doran-cover.webp" in pop["art"], {k: pop[k] for k in ("open", "name", "art")})
        ck("live popup head + Claude 5 lines",
           pop["head"] == "다섯 개의 밤이 이어지는 이야기" and pop["lines"] == [
               "도란, 은하수 너머에서 시작해요", "카나비가 나침반으로 길을 열면",
               "쇼메이커의 북극성이 방향을 잡고", "스매쉬의 불꽃이 밤하늘을 밝히면",
               "딜라이트의 모닥불 곁, 트로피 앞에서"] and pop["on"] == ["도란, 은하수 너머에서 시작해요"],
           (pop["head"], pop["lines"], pop["on"]))
        ck("live popup 5 lines fit the right column · 390px", not pop["clip"] and pop["storyOv"] <= 1 and
           pop["docW"] <= 391, {k: pop[k] for k in ("clip", "storyOv", "docW")})
        await pg.screenshot(path=f"{OUT}/v3540-live-popup.png")
        ck("live no console errors", not [e for e in errors if "429" not in e and "Failed to load resource" not in e], errors[:3])
        await br.close()

        br, pg, err_en = await open_live(p, "en")
        en = await banner_state(pg)
        ck("live en banner title = Five Lights, One Destination", en["title"] == "Five Lights, One Destination", en["title"])
        ck("live en cheer subtitle = A cheer for Doran", en["sub"] == "A cheer for Doran", en["sub"])
        await pg.evaluate("()=>document.querySelector('[data-fc-view=\"book\"]').click()")
        await pg.wait_for_timeout(1100)
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(800)
        pen = await pg.evaluate("""()=>({head:document.querySelector('#bkViewStoryHead').textContent.trim(),
          lines:[...document.querySelectorAll('#bkvList li')].map(li=>li.textContent.trim()),
          clip:[...document.querySelectorAll('#bkvList li')].map(li=>li.scrollWidth-li.clientWidth).filter(v=>v>1),
          docW:document.documentElement.scrollWidth})""")
        ck("live en popup story localized · fits", pen["head"].startswith("Five nights") and len(pen["lines"]) == 5 and
           not pen["clip"] and pen["docW"] <= 391, pen)
        await br.close()

    print("\n== v3.54.0 live ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
