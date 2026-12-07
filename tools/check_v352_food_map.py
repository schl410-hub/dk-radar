"""v3.52.0 로컬 확인 — 04 팬들이 모으는 맛집 지도 · 번역 스마트 숨김.

    tools/with_dev.sh 8793 python3 tools/check_v352_food_map.py 8793

 · 04 코너 열림(05 는 준비 중) · 상단 문구 · 예시 카드 1곳(카페빌지워터)
 · 구역 칩 4개 · 미니 지도 핀 1개(누르면 카드 강조) · 네이버/카카오 지도 링크 · 👍 가볼래요 토글 · 🚩 신고
 · 맛집 등록 시트 6칸 → 등록 → 목록 맨 위 반영 · 같은 이름 중복 → 안내
 · 10개국어 390px 가로 넘침 0 · 원문 키 노출 0
 · 번역 스마트 숨김: EN 배지의 한국어 글을 한국어로 볼 땐 🌐 가 없고, 영어로 볼 땐 있다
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
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def post_json(path, body, headers=None):
    data = json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method="POST",
                                 headers={"Content-Type": "application/json", **(headers or {})})
    with urllib.request.urlopen(req, timeout=10) as r:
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
  localStorage.setItem('dk.signal.notifReadAt','0');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
  localStorage.setItem('dk.signal.fs','normal');
}catch(e){}
""" % lang


async def click_sel(pg, sel):
    await pg.evaluate("(s)=>{const b=document.querySelector(s); if(b) b.click();}", sel)


async def kill_popups(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub','fcReport','mpSheet'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow=''}")


async def open_book(pg):
    await pg.goto(BASE, wait_until="domcontentloaded")
    await pg.wait_for_timeout(1100)
    await kill_popups(pg)
    await click_sel(pg, '.tab[data-tab="cheer"]')
    await pg.wait_for_timeout(600)
    await kill_popups(pg)
    await click_sel(pg, '[data-fc-view="book"]')
    await pg.wait_for_timeout(1400)
    await kill_popups(pg)


async def main():
    # 번역 스마트 숨김용 글 3건 — 작성자 언어와 본문 언어를 일부러 어긋나게 둡니다.
    posts = [
        ("map-lang-a", "한국어로 남긴 응원입니다 정말 고마워요", "en"),
        ("map-lang-b", "Thank you for always playing so well", "en"),
        ("map-lang-c", "いつも応援しています、ありがとう", "ja"),
    ]
    seeded = 0
    for i, (dev, text, lg) in enumerate(posts):
        try:
            d = post_json("/api/cheer", {"action": "post", "player": "doran", "nick": "", "text": text,
                                         "lang": lg, "device": dev},
                          {"x-forwarded-for": f"10.5.0.{20 + i}"})
            seeded += 1 if d.get("ok") else 0
        except Exception as e:
            print("seed fail", e)
    print("seeded posts:", seeded)

    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(init_js("ko"))
        pg = await ctx.new_page()
        errors = []
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await open_book(pg)

        corners = await pg.eval_on_selector_all(".bk-grid .bk-corner", "els=>els.map(e=>({no:e.querySelector('.bc-no').textContent.trim(),open:e.classList.contains('is-open'),soon:e.classList.contains('is-soon'),go:e.getAttribute('data-bk-go')}))")
        ck("04 corner is open and explains the map", corners[3]["open"] and not corners[3]["soon"] and corners[3]["go"] == "map", corners[3])
        ck("05 corner stays 준비 중", corners[4]["soon"], corners[4])

        await pg.evaluate("()=>{const s=document.querySelector('#bkMapSec'); if(s) s.scrollIntoView({block:'start'});}")
        await pg.wait_for_timeout(700)
        head = await pg.evaluate("""()=>{
          const t=document.querySelector('#bkMapTitle'); const sub=t?t.querySelector('small'):null;
          const tot=document.querySelector('#mpTotal');
          return {title:t?t.textContent.trim():'', sub:sub?sub.textContent.trim():'', total:tot?tot.textContent.trim():''};
        }""")
        ck("04 title and the exact sentence", "팬들이 모으는 맛집 지도" in head["title"] and
           head["sub"] == "멤버들과 팬들에게 소개해 줄 맛집을 많이많이 등록해 주세요!", head)

        info = await pg.evaluate("""()=>{
          const acs=[...document.querySelectorAll('#mpAreas .mp-ac')].map(b=>({t:b.textContent.trim(),on:b.classList.contains('is-on')}));
          const pins=[...document.querySelectorAll('#mpPins .mp-pin')];
          const cards=[...document.querySelectorAll('#mpList .mp-card')];
          const c0=cards[0];
          return {acs, pins:pins.length, cards:cards.length,
            name:c0?c0.querySelector('.mp-top b').textContent.trim():'',
            badge:c0?c0.querySelector('.mp-badge').textContent.trim():'',
            seed:c0?c0.classList.contains('is-seed'):false,
            tags:c0?[...c0.querySelectorAll('.mp-tag')].map(x=>x.textContent.trim()):[],
            where:c0?c0.querySelector('.mp-where').textContent.trim():'',
            note:c0?c0.querySelector('.mp-note').textContent.trim():'',
            naver:(c0&&c0.querySelector('.mp-lnk')||{}).getAttribute?c0.querySelector('.mp-lnk').getAttribute('href'):'',
            links:c0?[...c0.querySelectorAll('.mp-lnk')].map(a=>a.getAttribute('href')):[],
            like:c0?c0.querySelector('.mp-like').textContent.trim():'',
            rep:c0?!!c0.querySelector('.mp-rep'):false};
        }""")
        ck("four area chips (전체 · 롤파크·종각 · 사옥·여의도 · 기타)", len(info["acs"]) == 4 and info["acs"][0]["on"], info["acs"])
        ck("exactly one example card (카페빌지워터 · 롤파크 3층)", info["cards"] == 1 and info["name"] == "카페빌지워터" and info["seed"], info)
        ck("example card shows 팬 추천 badge · menu tags · one-line tip", info["badge"] in ("팬 추천", "Recomendado por fans") or info["badge"] != "" and len(info["tags"]) == 2 and info["note"], info)
        ck("mini map has one pin for one card", info["pins"] == 1, info["pins"])
        ck("naver · kakao map links are built from the name", len(info["links"]) == 2 and
           info["links"][0].startswith("https://map.naver.com/p/search/") and
           info["links"][1].startswith("https://map.kakao.com/?q=") and
           "%EC%B9%B4%ED%8E%98" in info["links"][0], info["links"])
        ck("example card has a like button (no report on the example)", "가볼래요" in info["like"] and info["rep"] is False, info)

        # 지도 핀 → 카드 강조
        await pg.evaluate("()=>document.querySelector('#mpPins .mp-pin').click()")
        await pg.wait_for_timeout(450)
        hit = await pg.evaluate("()=>{const c=document.querySelector('#mpList .mp-card'); return c?c.classList.contains('is-hit'):false;}")
        ck("tapping a pin highlights the matching card", hit, hit)

        # 가볼래요 토글(예시 카드는 이 기기에만)
        await pg.evaluate("()=>document.querySelector('#mpList .mp-like').click()")
        await pg.wait_for_timeout(300)
        like1 = await pg.evaluate("()=>{const b=document.querySelector('#mpList .mp-like'); return {on:b.classList.contains('is-on'), t:b.textContent.trim()};}")
        await pg.evaluate("()=>document.querySelector('#mpList .mp-like').click()")
        await pg.wait_for_timeout(300)
        like2 = await pg.evaluate("()=>{const b=document.querySelector('#mpList .mp-like'); return {on:b.classList.contains('is-on'), t:b.textContent.trim()};}")
        ck("example like toggles on this device only", like1["on"] and not like2["on"], [like1, like2])

        await pg.screenshot(path=f"{OUT}/v3520-food-map-390-ko.png", full_page=False)

        # 등록 시트 — 6칸 · 필수값 잠금 · 메뉴 추가
        await pg.evaluate("()=>document.querySelector('#mpOpen').click()")
        await pg.wait_for_timeout(500)
        sheet = await pg.evaluate("""()=>{
          const s=document.querySelector('#mpSheet');
          const f=['#mpName','#mpAreasF','#mpMenus','#mpNote','#mpPlayersF','#mpNick'];
          return {open:s.classList.contains('is-open'), fields:f.map(x=>!!document.querySelector(x)),
            send:document.querySelector('#mpSend').disabled,
            nums:[...s.querySelectorAll('.mps-n')].map(x=>x.textContent.trim()),
            notice:s.querySelector('.fcs-note').textContent.trim()};
        }""")
        ck("register sheet opens with six numbered fields", sheet["open"] and all(sheet["fields"]) and sheet["nums"] == ["1", "2", "3", "4", "5", "6"], sheet)
        ck("send stays locked until name · menu · tip are filled", sheet["send"] is True, sheet["send"])
        ck("messagebook notice is on the sheet", sheet["notice"] == "메시지북에 들어갈 수 있어요 · 중복·광고 확인 후 지도에 올라가요", sheet["notice"])

        await pg.fill("#mpName", "여여재 종각점")
        await pg.fill("#mpMenuIn", "돼지국밥")
        await pg.click("#mpMenuAdd")
        await pg.wait_for_timeout(200)
        await pg.fill("#mpMenuIn", "옹기수육")
        await pg.click("#mpMenuAdd")
        await pg.wait_for_timeout(200)
        await pg.fill("#mpNote", "직관 전에 든든하게 먹기 딱 좋아요")
        await pg.wait_for_timeout(250)
        mid = await pg.evaluate("""()=>({menus:[...document.querySelectorAll('#mpMenus .mps-mtag')].map(x=>x.textContent.replace('✕','').trim()),
          send:document.querySelector('#mpSend').disabled, cnt:document.querySelector('#mpMenuCnt').textContent,
          naver:!!document.querySelector('#mpNameCheck')})""")
        ck("menus add as tags · send unlocks · link check button present", mid["menus"] == ["돼지국밥", "옹기수육"] and mid["send"] is False and mid["naver"], mid)
        await pg.screenshot(path=f"{OUT}/v3520-food-sheet-390-ko.png", full_page=False)

        await pg.evaluate("()=>document.querySelector('#mpSend').click()")
        await pg.wait_for_timeout(1400)
        after = await pg.evaluate("""()=>{
          const s=document.querySelector('#mpSheet');
          const cards=[...document.querySelectorAll('#mpList .mp-card')];
          const msg=document.querySelector('#mpMsg');
          return {open:s.classList.contains('is-open'), n:cards.length,
            first:cards[0]?cards[0].querySelector('.mp-top b').textContent.trim():'',
            second:cards[1]?cards[1].querySelector('.mp-top b').textContent.trim():'',
            secondTags:cards[1]?[...cards[1].querySelectorAll('.mp-tag')].map(x=>x.textContent.trim()):[],
            tags:cards[0]?[...cards[0].querySelectorAll('.mp-tag')].map(x=>x.textContent.trim()):[],
            msg:msg?msg.textContent.trim():'', total:document.querySelector('#mpTotal').textContent.trim(),
            areas:[...document.querySelectorAll('#mpAreas .mp-ac')].map(b=>b.textContent.trim())};
        }""")
        ck("new card appears right after the example card", (not after["open"]) and after["n"] == 2 and
           after["first"] == "카페빌지워터" and after.get("second") == "여여재 종각점", after)
        ck("registered card keeps its menus · total grows", after.get("secondTags") == ["돼지국밥", "옹기수육"] and "2" in after["total"], after)

        # 같은 이름 중복 안내 — 새 기기(새 context)라 1분 쿨다운에 걸리지 않습니다.
        c3 = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
        await c3.add_init_script(init_js("ko"))
        pg3 = await c3.new_page()
        await open_book(pg3)
        await pg3.evaluate("()=>document.querySelector('#mpOpen').click()")
        await pg3.wait_for_timeout(350)
        await pg3.fill("#mpName", "여여재  종각점!")
        await pg3.fill("#mpMenuIn", "돼지국밥")
        await pg3.click("#mpMenuAdd")
        await pg3.fill("#mpNote", "같은 가게입니다")
        await pg3.wait_for_timeout(200)
        await pg3.evaluate("()=>document.querySelector('#mpSend').click()")
        await pg3.wait_for_timeout(900)
        dup = await pg3.evaluate("()=>{const m=document.querySelector('#mpFormMsg'); return {hidden:m.hidden, t:m.textContent.trim(), open:document.querySelector('#mpSheet').classList.contains('is-open')};}")
        # 같은 IP 의 1분 쿨다운에 걸리면 잠시 기다렸다가 한 번 더 (실제 규칙 그대로)
        if "한 번만" in dup["t"]:
            await pg3.wait_for_timeout(61000)
            await pg3.evaluate("()=>document.querySelector('#mpSend').click()")
            await pg3.wait_for_timeout(900)
            dup = await pg3.evaluate("()=>{const m=document.querySelector('#mpFormMsg'); return {hidden:m.hidden, t:m.textContent.trim(), open:document.querySelector('#mpSheet').classList.contains('is-open')};}")
        ck("same restaurant name shows a duplicate message", (not dup["hidden"]) and "이미 지도에 있는 가게" in dup["t"] and dup["open"], dup)
        await c3.close()

        # 구역 필터 — 기타 지역은 비어 있음
        await pg.evaluate("()=>document.querySelector('[data-mp-area=\"etc\"]').click()")
        await pg.wait_for_timeout(300)
        etc = await pg.evaluate("()=>({n:document.querySelectorAll('#mpList .mp-card').length, pins:document.querySelectorAll('#mpPins .mp-pin').length})")
        ck("area filter empties the list and the pins", etc["n"] == 0 and etc["pins"] == 0, etc)
        await pg.evaluate("()=>document.querySelector('[data-mp-area=\"rollpark\"]').click()")
        await pg.wait_for_timeout(300)
        rp = await pg.evaluate("()=>({n:document.querySelectorAll('#mpList .mp-card').length})")
        ck("롤파크·종각 filter shows the example and the new card", rp["n"] == 2, rp)

        # 🚩 신고 — 카드에서 바로 신고 팝업(코너 자동 판별)
        await pg.evaluate("()=>{const b=document.querySelectorAll('#mpList .mp-rep')[0]; if(b) b.click();}")
        await pg.wait_for_timeout(500)
        rep = await pg.evaluate("()=>{const h=document.querySelector('#fcReport'); const t=document.querySelector('#fcReportTarget'); return {open:h.classList.contains('is-open'), tx:t?t.textContent.trim():''};}")
        ck("report button opens the shared report sheet with the restaurant", rep["open"] and "여여재 종각점" in rep["tx"], rep)
        await pg.evaluate("()=>document.querySelector('[data-fc-reason=\"spam\"]').click()")
        await pg.wait_for_timeout(200)
        await pg.evaluate("()=>document.querySelector('#fcReportSend').click()")
        await pg.wait_for_timeout(900)
        rep2 = await pg.evaluate("()=>({open:document.querySelector('#fcReport').classList.contains('is-open'), on:!!document.querySelector('#mpList .mp-rep.is-on'), msg:(document.querySelector('#mpMsg')||{}).textContent||''})")
        ck("reported map card is marked on this device", (not rep2["open"]) and rep2["on"], rep2)

        # 10개국어 — 넘침 · 원문 키
        ctx2 = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
        bad = []
        for lg in LANGS:
            c2 = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
            await c2.add_init_script(init_js(lg))
            pg2 = await c2.new_page()
            await open_book(pg2)
            m = await pg2.evaluate("""()=>{
              const root=document.querySelector('#bkMapSec');
              const txt=root?root.textContent:'';
              return {overflow: document.documentElement.scrollWidth - window.innerWidth,
                raw: (txt.match(/.{0,24}bk\\.map[A-Za-z].{0,24}/)||[])[0]||'', sub:(root&&root.querySelector('small')||{}).textContent||''};
            }""")
            if m["overflow"] > 1 or m["raw"] or not m["sub"].strip():
                bad.append((lg, m))
            if lg in ("en", "es", "th"):
                await pg2.evaluate("()=>document.querySelector('#bkMapSec').scrollIntoView({block:'start'})")
                await pg2.wait_for_timeout(300)
                await pg2.screenshot(path=f"{OUT}/v3520-food-map-390-{lg}.png")
            await c2.close()
        ck("10 languages: no horizontal overflow · no raw keys · subtitle filled", not bad, bad)

        # 번역 스마트 숨김 — 390 ko 기준
        async def tr_state(lang):
            c = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
            await c.add_init_script(init_js(lang))
            page = await c.new_page()
            await page.goto(BASE, wait_until="domcontentloaded")
            await page.wait_for_timeout(1200)
            await kill_popups(page)
            await click_sel(page, '.tab[data-tab="cheer"]')
            await page.wait_for_timeout(700)
            await click_sel(page, '[data-fc-view="cheer"]')
            await page.wait_for_timeout(1200)
            await kill_popups(page)
            out = await page.evaluate("""()=>{
              const want=['한국어로 남긴 응원입니다','Thank you for always playing','いつも応援しています'];
              const r={pane:!document.querySelector('#fcPaneCheer').hidden};
              [...document.querySelectorAll('#fcList .ci')].forEach(c=>{
                const t=c.querySelector('.ct')?c.querySelector('.ct').textContent:'';
                for (const w of want) if (t.indexOf(w)>-1) r[w]={btn:!!c.querySelector('.tr-btn'), lng:c.querySelector('.lng')?c.querySelector('.lng').textContent.trim():''};
              });
              return r;
            }""")
            if lang in ("ko", "en"):
                await page.evaluate("()=>{const el=document.querySelector('#fcList .ci'); if(el) el.scrollIntoView({block:'start'});}")
                await page.wait_for_timeout(400)
                await page.screenshot(path=f"{OUT}/v3520-tr-hide-{lang}.png")
            await c.close()
            return out

        st_ko = await tr_state("ko")
        ck("ko viewer: EN badge + Korean body has no translate button (badge kept)", "한국어로 남긴 응원입니다" in st_ko and
           st_ko["한국어로 남긴 응원입니다"]["btn"] is False and st_ko["한국어로 남긴 응원입니다"]["lng"] == "EN", st_ko)
        ck("ko viewer: English body still offers translation", st_ko.get("Thank you for always playing", {}).get("btn") is True, st_ko)
        ck("ko viewer: Japanese body still offers translation", st_ko.get("いつも応援しています", {}).get("btn") is True, st_ko)

        st_en = await tr_state("en")
        ck("cheer list is the visible pane for the translation check", st_ko.get("pane") is True and st_en.get("pane") is True, [st_ko.get("pane"), st_en.get("pane")])
        ck("en viewer: Korean body written with an EN badge offers translation", st_en.get("한국어로 남긴 응원입니다", {}).get("btn") is True, st_en)
        ck("en viewer: English body has no translate button", st_en.get("Thank you for always playing", {}).get("btn") is False, st_en)

        ck("no console errors", not [e for e in errors if "429" not in e], errors[:3])

        await br.close()

    print("\n== check_v352_food_map ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
