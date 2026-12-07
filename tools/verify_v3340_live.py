import asyncio, json, sys
from playwright.async_api import async_playwright
from PIL import Image

APP = "https://dk-signal.vercel.app"
ADMIN = "https://dk-signal-admin.vercel.app"
OUT = "/workspace/downloads/dk-signal"

HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{if(e){e.style.display='none';}}); }"""


def watch(pg, label, bag):
    def on_console(m):
        if m.type == "error":
            bag.append("console-error: " + m.text[:300])
    def on_pageerror(e):
        bag.append("pageerror: " + str(e)[:300])
    def on_request(r):
        if "/api/cheer" in r.url and r.method != "GET":
            bag.append("NON-GET-REQUEST: " + r.method + " " + r.url)
    pg.on("console", on_console)
    pg.on("pageerror", on_pageerror)
    pg.on("request", on_request)


async def app_checks(b):
    res = {}
    errs = []
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
    pg = await ctx.new_page()
    watch(pg, "app", errs)
    await pg.goto(APP, wait_until="networkidle", timeout=90000)
    await pg.evaluate(HIDE)
    await pg.wait_for_timeout(1800)
    await pg.evaluate(HIDE)

    # ---- 홈 FAN CHEER 배너
    await pg.wait_for_selector("#cheerBn .cb-card", timeout=30000)
    home = await pg.evaluate("""() => {
      const el = document.getElementById('cheerBn');
      const card = el && el.querySelector('.cb-card');
      const chips = el ? [...el.querySelectorAll('.cb-chip')] : [];
      return {
        hidden: el ? el.hidden : null,
        qno: el && el.querySelector('.cb-qno') ? el.querySelector('.cb-qno').textContent.trim() : null,
        qtext: el && el.querySelector('.cb-qt') ? el.querySelector('.cb-qt').textContent.trim() : null,
        chips: chips.map(c => c.textContent.trim()),
        chipCounts: chips.map(c => (c.getAttribute('aria-label')||'')),
        book: el && el.querySelector('.cb-book') ? el.querySelector('.cb-book').textContent.trim() : null,
        cardRect: card ? card.getBoundingClientRect().toJSON() : null
      };
    }""")
    res["home"] = home
    # 폭 넘침
    res["home_overflow"] = await pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

    await pg.evaluate("() => { const e=document.getElementById('cheerBn'); e.scrollIntoView({block:'start'}); window.scrollBy(0,-70); }")
    await pg.wait_for_timeout(700)
    await pg.screenshot(path=f"{OUT}/live-v3340-home-390.png")

    # ---- 기록실 팬 응원
    await pg.click('.tab[data-tab="records"]')
    await pg.wait_for_timeout(600)
    await pg.click('[data-rec-view="cheer"]')
    await pg.wait_for_timeout(2600)
    cheer = await pg.evaluate("""() => {
      const qno = document.getElementById('fcQNo');
      const hints = document.getElementById('fcQHints');
      const etc = hints && hints.querySelector('.q-etc');
      const enc = document.querySelector('.book-encourage');
      const note = document.getElementById('fcQNote');
      return {
        viewHidden: document.getElementById('recCheer').hidden,
        qno: qno ? qno.textContent.trim() : null,
        qtext: document.getElementById('fcQText').textContent.trim(),
        chips: hints ? [...hints.children].map(c => c.textContent.replace(/\\s+/g,' ').trim()) : [],
        chipN: hints ? [...hints.querySelectorAll('.q-chip')].length : 0,
        etcText: etc ? etc.textContent.replace(/\\s+/g,' ').trim() : null,
        note: note ? note.textContent.trim() : null,
        encourage: enc ? enc.textContent.trim() : null
      };
    }""")
    res["cheer"] = cheer
    res["cheer_overflow"] = await pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    await ctx.close()

    # ---- 기록실 화면 캡처 (390 폭 · 질문 카드 ~ 메시지북 안내가 한 장에)
    ctx2 = await b.new_context(viewport={"width": 390, "height": 1500}, device_scale_factor=2,
                               is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
    pg2 = await ctx2.new_page()
    watch(pg2, "app-cap", errs)
    await pg2.goto(APP, wait_until="networkidle", timeout=90000)
    await pg2.evaluate(HIDE)
    await pg2.wait_for_timeout(1200)
    await pg2.click('.tab[data-tab="records"]')
    await pg2.wait_for_timeout(500)
    await pg2.click('[data-rec-view="cheer"]')
    await pg2.wait_for_timeout(2600)
    await pg2.evaluate("""() => { const q=document.getElementById('fcQ'); if(!q) return;
      q.scrollIntoView({block:'start'}); window.scrollBy(0,-14);
      const b=document.querySelector('.book-encourage'); document.title='ok'; }""")
    await pg2.wait_for_timeout(500)
    box = await pg2.evaluate("""() => {
      const q=document.getElementById('fcQ').getBoundingClientRect();
      const b=document.querySelector('.book-encourage').getBoundingClientRect();
      return {q:q.toJSON(), b:b.toJSON(), vh:innerHeight, sy:scrollY};
    }""")
    res["cheer_boxes"] = box
    await pg2.screenshot(path=f"{OUT}/live-v3340-cheer-390.png")
    res["cheer_cap_overflow"] = await pg2.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    await ctx2.close()

    res["errors"] = errs
    return res


async def admin_checks(b):
    res = {}
    errs = []
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2,
                              locale="ko-KR", timezone_id="Asia/Seoul")
    pg = await ctx.new_page()
    watch(pg, "admin", errs)
    await pg.goto(ADMIN, wait_until="networkidle", timeout=90000)
    # PIN 1 2 1 5
    for k in ["1", "2", "1", "5"]:
        await pg.click(f'.key[data-key="{k}"]')
        await pg.wait_for_timeout(200)
    await pg.wait_for_timeout(2800)
    res["locked"] = await pg.evaluate("() => { const l=document.getElementById('lock'); return l ? !l.hidden && getComputedStyle(l).display!=='none' : null; }")
    res["version"] = await pg.evaluate("() => { const s=document.querySelector('.brand small'); return s?s.textContent.trim():null; }")
    await pg.click('#tab-cheer')
    await pg.wait_for_timeout(3000)
    daily = await pg.evaluate("""() => {
      const today = document.getElementById('dailyToday');
      const list = document.getElementById('dailyList');
      const rows = list ? [...list.querySelectorAll('.dd')] : [];
      const open = list ? list.querySelector('.dd.is-open') : null;
      return {
        range: document.getElementById('dailyRange') ? document.getElementById('dailyRange').textContent.trim() : null,
        today: today ? today.textContent.replace(/\\s+/g,' ').trim() : null,
        days: rows.length,
        openDay: open ? open.getAttribute('data-day') : null,
        openText: open ? open.textContent.replace(/\\s+/g,' ').trim().slice(0,220) : null,
        bookCount: document.getElementById('dailyBookCount') ? document.getElementById('dailyBookCount').textContent.trim() : null,
        bookTag: document.getElementById('dailyBookTag') ? document.getElementById('dailyBookTag').textContent.trim() : null,
        preview: document.getElementById('dailyPreview') ? document.getElementById('dailyPreview').textContent.replace(/\\s+/g,' ').trim().slice(0,160) : null,
        csvBtn: document.getElementById('dailyBookCsv') ? !document.getElementById('dailyBookCsv').disabled : null,
        pngBtn: document.getElementById('dailyBookPng') ? !document.getElementById('dailyBookPng').disabled : null
      };
    }""")
    res["daily"] = daily
    res["overflow"] = await pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

    # 캡처: 날짜별 기록 카드 ~ 하루하루 기록 내보내기 카드
    rects = await pg.evaluate("""() => {
      const a = document.getElementById('dailyTitle').closest('section');
      const b = document.getElementById('dailyBookTitle').closest('section');
      const top = a.getBoundingClientRect().top + scrollY;
      const bot = b.getBoundingClientRect().bottom + scrollY;
      return {top, bot, w: document.documentElement.scrollWidth};
    }""")
    res["rects"] = rects
    await pg.screenshot(path=f"{OUT}/_admin_full.png", full_page=True)
    await ctx.close()

    im = Image.open(f"{OUT}/_admin_full.png")
    sc = im.width / (rects["w"] or 1)  # device pixel ratio 배율
    crop = im.crop((0, int(rects["top"] * sc) - 20, im.width, int(rects["bot"] * sc) + 20))
    crop.save(f"{OUT}/live-admin-v27-daily-book.png")
    res["cap_size"] = crop.size
    res["errors"] = errs
    return res


async def main():
    out = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        out["app"] = await app_checks(b)
        out["admin"] = await admin_checks(b)
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
