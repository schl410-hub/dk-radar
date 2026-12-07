"""v3.51.0 로컬 확인 — 메시지북 03 첫인상 vs 현인상 · 오늘의 질문 48문항 · 주간 앙케이트 5안 · 5인 테마.

    tools/with_dev.sh 8792 python3 tools/check_v351_questions.py 8792

 · 390px 모바일(ko)에서 코너 5칸(01~05, 03=첫인상 vs 현인상 NEW · 04 맛집 지도 열림 · 05 준비 중)
 · 03 입력: 두 칸 40자 · 빠른 칩 3+3 · 닉네임 · 안내 한 줄 · 두 칸 다 차야 전송
 · 03 피드: 대비 카드(왼쪽 무채색 / 오른쪽 선수 테마색) · 하트 토글 · 선수 필터 · 더 보기
 · 오늘의 질문: Qn / 48 · 48번 문항까지 키가 있음 · 앙케이트 보기 5개(P5 = 선수 5명)
 · 390·360px 가로 넘침 0 · 스크린샷 /workspace/downloads/dk-signal/
"""
import asyncio
import json
import os
import sys
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8792"
BASE = f"http://127.0.0.1:{PORT}/index.html"
API = f"http://127.0.0.1:{PORT}"
OUT = "/workspace/downloads/dk-signal"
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


SEED = [
    {"player": "doran", "nick": "도토리 3호", "before": "조용하고 묵묵한 선수인 줄 알았어요", "after": "팬들한테 제일 다정하고 웃긴 사람이에요 🐿️"},
    {"player": "showmaker", "nick": "미드지킴이", "before": "무대에서만 빛나는 차가운 천재", "after": "해설만큼 수다스럽고 팬부터 챙겨요"},
    {"player": "smash", "nick": "막내바라기", "before": "그냥 어린 막내인 줄 알았어요", "after": "경기 끝나면 제일 먼저 인사하는 사람"},
    {"player": "kanavi", "nick": "정글의새벽", "before": "표정 안 바뀌는 냉철한 정글러", "after": "이기면 제일 크게 웃는 사람이에요"},
]


async def init_js():
    return """try{
  if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});
}catch(e){}
try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','ko');
  localStorage.setItem('dk.signal.notifReadAt','0');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
  localStorage.setItem('dk.signal.fs','normal');
}catch(e){}
"""


async def click_sel(pg, sel):
    await pg.evaluate("(s)=>{const b=document.querySelector(s); if(b) b.click();}", sel)


async def kill_popups(pg):
    for _ in range(3):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
        await pg.wait_for_timeout(200)


async def main():
    # 03 피드 씨앗 — 기기마다 쿨다운이 따로라 device 를 바꿔 가며 넣습니다.
    seeded = 0
    for i, it in enumerate(SEED):
        try:
            d = post_json("/api/cheer", {"action": "firstimp", "player": it["player"], "nick": it["nick"],
                                         "before": it["before"], "after": it["after"], "lang": "ko",
                                         "device": f"seed-fi-{i}"},
                          {"x-forwarded-for": f"10.0.0.{10 + i}"})
            if d.get("ok"):
                seeded += 1
        except Exception as e:
            print("seed fail", e)
    print("seeded pairs:", seeded)

    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR", timezone_id="Asia/Seoul")
        await ctx.add_init_script(await init_js())
        pg = await ctx.new_page()
        await pg.goto(BASE, wait_until="domcontentloaded")
        await pg.wait_for_timeout(1200)
        await kill_popups(pg)
        await click_sel(pg, '.tab[data-tab="cheer"]')
        await pg.wait_for_timeout(700)
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="book"]')
        await pg.wait_for_timeout(1500)
        await kill_popups(pg)

        # 코너 카드 5칸
        corners = await pg.eval_on_selector_all(".bk-grid .bk-corner", "els=>els.map(e=>({no:e.querySelector('.bc-no').textContent.trim(),t:e.querySelector('b').textContent.trim(),open:e.classList.contains('is-open'),soon:e.classList.contains('is-soon'),isNew:!!e.querySelector('.bc-new')}))")
        ck("corner cards 01~05 in order", [c["no"] for c in corners] == ["01", "02", "03", "04", "05"], corners)
        ck("03 = 첫인상 vs 현인상 (open · NEW)", corners[2]["open"] and corners[2]["isNew"] and "첫인상" in corners[2]["t"] and "현인상" in corners[2]["t"], corners[2])
        ck("04 food map is open · 05 stays 준비 중", corners[3]["open"] and not corners[3]["soon"] and corners[4]["soon"], [corners[3]["t"], corners[4]["t"]])

        # v3.53.0 — 코너는 한 번에 하나만 펼쳐집니다. 03 을 눌러 그 코너만 엽니다.
        await click_sel(pg, '[data-bk-go="first"]')
        await pg.wait_for_timeout(700)
        opened = await pg.evaluate("()=>[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).map(s=>s.getAttribute('data-bk-sec'))")
        ck("one corner at a time: 03 opens alone", opened == ["first"], opened)

        # 03 입력
        fi = await pg.evaluate("""()=>{
          const b=document.querySelector('#bkFiBefore'), a=document.querySelector('#bkFiAfter');
          const bc=document.querySelectorAll('#bkFiBeforeChips button'), ac=document.querySelectorAll('#bkFiAfterChips button');
          const note=document.querySelector('.bk-fi-note');
          return {bMax:b.getAttribute('maxlength'), aMax:a.getAttribute('maxlength'),
                  bc:bc.length, ac:ac.length, bcTxt:[...bc].map(x=>x.textContent.trim()), acTxt:[...ac].map(x=>x.textContent.trim()),
                  note: note?note.textContent.trim():'', sendDisabled: document.querySelector('#bkFiSend').disabled,
                  nick: !!document.querySelector('#bkFiNick'), nickMax: document.querySelector('#bkFiNick').getAttribute('maxlength')};
        }""")
        ck("03 inputs are 40 chars each", fi["bMax"] == "40" and fi["aMax"] == "40", fi)
        ck("03 quick chips 3 + 3", fi["bc"] == 3 and fi["ac"] == 3, [fi["bcTxt"], fi["acTxt"]])
        ck("03 send disabled until both fields", fi["sendDisabled"] is True, fi["sendDisabled"])
        ck("03 note line has no checkbox", "메시지북에 들어갈 수 있어요" in fi["note"] and "익명" in fi["note"] and
           await pg.eval_on_selector_all(".bk-fi-write input[type=checkbox]", "e=>e.length") == 0, fi["note"])
        ck("03 nickname max 10", fi["nick"] and fi["nickMax"] == "10", fi["nickMax"])

        # 빠른 칩 → 칸 채움 + 두 칸 차면 전송 열림
        await pg.click('#bkFiBeforeChips button:nth-child(1)')
        await pg.wait_for_timeout(150)
        filled = await pg.eval_on_selector("#bkFiBefore", "e=>e.value")
        ck("quick chip fills the first field", bool(filled.strip()), filled)
        await pg.fill('#bkFiAfter', '지금은 팬부터 챙기는 사람이에요')
        await pg.wait_for_timeout(200)
        ck("send enabled with both fields", await pg.eval_on_selector('#bkFiSend', 'e=>!e.disabled'))

        # 03 피드
        await pg.evaluate("document.querySelector('#bkFirstSec').scrollIntoView({block:'start'})")
        await pg.wait_for_timeout(600)
        feed = await pg.evaluate("""()=>{
          const cards=[...document.querySelectorAll('#bkFiList .fi-card')];
          const tabs=[...document.querySelectorAll('#bkFiFilter .fi-fc')];
          return {n:cards.length, tabs:tabs.map(t=>t.textContent.trim()),
                  panes: cards.length? cards[0].querySelectorAll('.fi-pane').length:0,
                  acc: cards.length? cards[0].style.getPropertyValue('--fi-acc').trim():'',
                  hearts: cards.length? cards[0].querySelector('.ft-heart').textContent.trim():'',
                  more: !document.querySelector('#bkFiMore').hidden,
                  total: (document.querySelector('#bkFirstTotal')||{}).textContent||''};
        }""")
        ck("03 feed shows seeded pairs", feed["n"] >= 3, feed)
        ck("03 card = before/after panes (2)", feed["panes"] == 2, feed["panes"])
        ck("03 filter chips 전체 + 5 players", len(feed["tabs"]) == 6 and "전체" in feed["tabs"][0] and "딜라이트" in feed["tabs"][-1], feed["tabs"])
        ck("03 card has the player theme accent", feed["acc"].startswith("#"), feed["acc"])
        ck("03 total shows 쌍 count", "쌍" in feed["total"], feed["total"])

        # 하트 토글
        before_heart = await pg.eval_on_selector('#bkFiList .fi-card .ft-heart', 'e=>e.textContent.trim()')
        await pg.click('#bkFiList .fi-card .ft-heart')
        await pg.wait_for_timeout(700)
        after_heart = await pg.eval_on_selector('#bkFiList .fi-card .ft-heart', 'e=>e.textContent.trim()')
        on = await pg.eval_on_selector('#bkFiList .fi-card .ft-heart', 'e=>e.classList.contains("is-on")')
        ck("03 heart toggles on", on and before_heart != after_heart, [before_heart, after_heart])
        await pg.click('#bkFiList .fi-card .ft-heart')
        await pg.wait_for_timeout(700)
        off = await pg.eval_on_selector('#bkFiList .fi-card .ft-heart', 'e=>!e.classList.contains("is-on")')
        ck("03 heart toggles off again", off)

        # 선수 필터
        await pg.click('#bkFiFilter .fi-fc:nth-child(4)')   # 쇼메이커
        await pg.wait_for_timeout(400)
        only = await pg.eval_on_selector_all('#bkFiList .fi-card .ft-pp', 'els=>[...new Set(els.map(e=>e.textContent.trim()))]')
        ck("03 player filter narrows the feed", only == ["쇼메이커"], only)
        await pg.click('#bkFiFilter .fi-fc:nth-child(1)')
        await pg.wait_for_timeout(300)

        await pg.screenshot(path=os.path.join(OUT, "v351-firstimp-390-ko.png"), clip={"x": 0, "y": 0, "width": 390, "height": 900}, full_page=False)
        await pg.evaluate("document.querySelector('#bkFirstSec').scrollIntoView({block:'start'})")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(OUT, "v351-firstimp-feed-390-ko.png"))

        # 02 앙케이트 — 보기 수(서버 opts)와 문구
        poll = await pg.evaluate("""()=>{
          const opts=[...document.querySelectorAll('#bkOpts .bk-opt')];
          return {n:opts.length, labels:opts.map(o=>o.querySelector('.bo-t').textContent.trim()),
                  idx:(window.DK && DK.BK && DK.BK.poll && DK.BK.poll.idx)||null,
                  q:(document.querySelector('#bkPollQ')||{}).textContent||''};
        }""")
        ck("poll renders the server option count (v3.51.1 = 4)", poll["n"] == 4, poll)
        ck("poll question renders in Korean", "?" in poll["q"] and "bk.p" not in poll["q"], poll["q"])

        # v3.51.1 — 02 앙케이트 선수별 완전 분리: 도란 탭에만 표가 쌓이고 카나비 탭은 0
        post_json("/api/cheer", {"action": "bpoll", "player": "doran", "chip": 2, "device": "chk-poll-a"},
                  {"x-forwarded-for": "10.9.9.11"})
        post_json("/api/cheer", {"action": "bpoll", "player": "doran", "chip": 2, "device": "chk-poll-b"},
                  {"x-forwarded-for": "10.9.9.12"})
        sep = {}
        for key in ("doran", "kanavi"):
            d = json.loads(urllib.request.urlopen(API + "/api/cheer?book=1&player=" + key, timeout=10).read().decode())
            sep[key] = d["poll"]
        ck("poll counts are per player (API)", sep["doran"]["total"] == 2 and sep["kanavi"]["total"] == 0 and
           sep["doran"]["counts"][1] == 2, sep)
        if str(sep["doran"]["idx"]) == "5":
            ck("P5 options exclude the player themselves",
               sep["doran"]["options"] == ["kanavi", "showmaker", "smash", "delight"] and
               sep["kanavi"]["options"] == ["doran", "showmaker", "smash", "delight"], sep["doran"]["options"])
        # 화면에서도 선수 칩을 바꾸면 그 선수 표만 보입니다(투표 뒤 새로 열어서 확인)
        await pg.reload(wait_until="domcontentloaded")
        await pg.wait_for_timeout(1400)
        await kill_popups(pg)
        await click_sel(pg, '.tab[data-tab="cheer"]')
        await pg.wait_for_timeout(700)
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="book"]')
        await pg.wait_for_timeout(1600)
        await kill_popups(pg)
        await pg.evaluate("()=>{const b=document.querySelector('[data-bk-player=\"doran\"]');if(b)b.click();}")
        await pg.wait_for_timeout(1600)
        doran_ui = await pg.evaluate("()=>[...document.querySelectorAll('#bkOpts .bk-opt .bo-n')].map(e=>e.textContent.trim())")
        await pg.evaluate("()=>{const b=document.querySelector('[data-bk-player=\"kanavi\"]');if(b)b.click();}")
        await pg.wait_for_timeout(1600)
        kanavi_ui = await pg.evaluate("()=>[...document.querySelectorAll('#bkOpts .bk-opt .bo-n')].map(e=>e.textContent.trim())")
        ck("poll numbers follow the player tab (UI)", doran_ui == ["0", "2", "0", "0"] and kanavi_ui == ["0", "0", "0", "0"],
           [doran_ui, kanavi_ui])
        await pg.evaluate("()=>{const b=document.querySelector('[data-bk-player=\"doran\"]');if(b)b.click();}")
        await pg.wait_for_timeout(900)

        # v3.51.1 — 응원·질문 탭 [🎵 노래 추천]도 3칸(가수·곡명·추천 이유)
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="cheer"]')
        await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{const b=document.querySelector('#fcMode [data-fc-kind=\"song\"]');if(b)b.click();}")
        await pg.wait_for_timeout(500)
        sf = await pg.evaluate("""()=>{
          const f=document.querySelector('#fcSongForm'), c=document.querySelector('#fcFree .cheer-form');
          const ids=['fcSongArtist','fcSongTitle','fcSongReason'];
          return {hidden: !!f && f.hidden, textHidden: !!c && c.hidden,
                  n: ids.filter(i=>document.getElementById(i)).length,
                  max: ids.map(i=>(document.getElementById(i)||{}).maxLength||0),
                  hint: (document.querySelector('#fcModeHint')||{}).textContent||'',
                  cnt: (document.querySelector('#fcCount')||{}).textContent||''};
        }""")
        ck("cheer song mode shows 3 fields", sf["hidden"] is False and sf["n"] == 3 and sf["textHidden"] is True and sf["max"] == [40, 60, 100], sf)
        ck("cheer song mode hint + counter", "가수" in sf["hint"] and "곡명" in sf["hint"] and sf["cnt"].strip().endswith("/ 100"), sf)
        await pg.click('#fcSongArtist')
        await pg.type('#fcSongArtist', '아이유')
        await pg.type('#fcSongTitle', '밤편지')
        await pg.wait_for_timeout(300)
        ck("cheer song send enables with artist + title", await pg.eval_on_selector('#fcSongSend', 'e=>!e.disabled'))
        await pg.evaluate("()=>{const b=document.querySelector('#fcMode [data-fc-kind=\"cheer\"]');if(b)b.click();}")
        await pg.wait_for_timeout(400)
        ck("cheer mode brings back the one-line field", await pg.evaluate("()=>!document.querySelector('#fcFree .cheer-form').hidden && document.querySelector('#fcSongForm').hidden"))

        # 오늘의 질문 — Qn / 48
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="cheer"]')
        await pg.wait_for_timeout(1400)
        await kill_popups(pg)
        q = await pg.evaluate("""()=>{
          const t=(document.querySelector('#fcQText')||{}).textContent||'';
          const c=(document.querySelector('#fcQNo')||{}).textContent||'';
          const chips=[...document.querySelectorAll('#fcQHints .q-chip')].map(b=>b.querySelector('.q-cl').textContent.trim());
          const etc=[...document.querySelectorAll('#fcQHints .q-etc')].map(b=>b.querySelector('.q-cl').textContent.trim());
          return {t:t, c:c, chips:chips, etc:etc};
        }""")
        ck("today's question shows Qn / 48", "/ 48" in q["c"], q["c"])
        ck("today's question renders Korean with the player name", "{name}" not in q["t"] and "도란" in q["t"], q["t"])
        ck("question has 3 chips + 기타", len(q["chips"]) == 3 and len(q["etc"]) == 1, q)
        await pg.screenshot(path=os.path.join(OUT, "v351-question-48-390-ko.png"))

        # 가로 넘침 — 390 / 360, 메시지북·오늘의 질문
        for w in (390, 360):
            await pg.set_viewport_size({"width": w, "height": 900})
            await pg.wait_for_timeout(500)
            over_book = await pg.evaluate("()=>document.documentElement.scrollWidth - document.documentElement.clientWidth")
            await pg.evaluate("document.querySelector('#bkFirstSec').scrollIntoView({block:'start'})")
            await pg.wait_for_timeout(300)
            inner = await pg.evaluate("()=>{const s=document.querySelector('#bkFirstSec');return s.scrollWidth - s.clientWidth;}")
            ck(f"no horizontal overflow at {w}px (book · 03)", over_book <= 1 and inner <= 1, [over_book, inner])

        # 5인 테마 표지 (도란·쇼메이커·스매쉬)
        await pg.set_viewport_size({"width": 390, "height": 900})
        await kill_popups(pg)
        await click_sel(pg, '[data-fc-view="book"]')
        await pg.wait_for_timeout(1000)
        for key in ("doran", "showmaker", "smash"):
            await pg.evaluate("(k)=>{const b=document.querySelector(String.fromCharCode(91)+'data-bk-player=\"'+k+'\"]');if(b)b.click();}", key)
            await pg.wait_for_timeout(800)
            theme = await pg.eval_on_selector('#bkCover', 'e=>e.getAttribute("data-bk-theme")')
            ck(f"book cover theme switches to {key}", theme == key, theme)
            await pg.evaluate("document.querySelector('#bkCover').scrollIntoView({block:'start'})")
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=os.path.join(OUT, f"v351-book-theme-{key}-390.png"))

        # 10개국어 키 노출 없음 (03 코너 라벨) — 새로고침으로 01 이 열렸을 수 있어 03 을 다시 엽니다
        await click_sel(pg, '[data-bk-go="first"]')
        await pg.wait_for_timeout(600)
        for code in ("en", "zh", "ja"):
            await pg.evaluate("code=>window.I18N.setLang(code,{silent:false})", code)
            await pg.wait_for_timeout(500)
            leak = await pg.evaluate("""()=>{
              const t=document.querySelector('#bkFirstSec').innerText||'';
              return /bk\\.fi|\\{n\\}|\\{name\\}/.test(t);
            }""")
            ck(f"03 labels localize without raw keys ({code})", not leak)
        await pg.screenshot(path=os.path.join(OUT, "v351-firstimp-390-zh.png"), full_page=False)
        await pg.evaluate("window.I18N.setLang('ko',{silent:false})")

        await br.close()

    print("\n== check_v351_questions ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
