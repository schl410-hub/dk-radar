import asyncio, json
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

APP = "https://dk-signal.vercel.app"
ADMIN = "https://dk-signal-admin.vercel.app"
OUT = "/workspace/downloads/dk-signal"

HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{if(e){e.style.display='none';}}); }"""


async def main():
    out = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # ---------- 홈: 배너 Q4/50 이 잘리지 않게
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        await pg.goto(APP, wait_until="networkidle", timeout=90000)
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(1500)
        await pg.evaluate(HIDE)
        await pg.wait_for_selector("#cheerBn .cb-qno", timeout=30000)
        await pg.wait_for_timeout(1200)
        info = await pg.evaluate("""() => {
          const el=document.getElementById('cheerBn');
          const r=el.getBoundingClientRect();
          const top=r.top+scrollY;
          window.scrollTo(0, Math.max(0, top-150));
          return {top, h:r.height, scrollY:window.scrollY};
        }""")
        await pg.wait_for_timeout(800)
        out["home_scroll"] = info
        out["home_qno_visible"] = await pg.evaluate("""() => {
          const e=document.querySelector('#cheerBn .cb-qno'); if(!e) return null;
          const r=e.getBoundingClientRect();
          return {text:e.textContent.trim(), top:r.top, bottom:r.bottom, inView: r.top>=0 && r.bottom<=innerHeight};
        }""")
        await pg.screenshot(path=f"{OUT}/live-v3340-home-390.png")
        await ctx.close()

        # ---------- 관리자: 날짜별 기록 · 하루하루 내보내기 (두 화면을 이어 붙임)
        ctx = await b.new_context(viewport={"width": 1280, "height": 1000}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul")
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(ADMIN, wait_until="networkidle", timeout=90000)
        for k in ["1", "2", "1", "5"]:
            await pg.click(f'.key[data-key="{k}"]')
            await pg.wait_for_timeout(180)
        await pg.wait_for_timeout(2600)
        await pg.click('#tab-cheer')
        await pg.wait_for_timeout(3200)

        # 하단 고정 탭바를 잠시 숨겨 캡처에 겹치지 않게 (화면 상태는 그대로)
        await pg.evaluate("() => { const n=document.querySelector('.tabbar, .tabs, nav.tabbar'); if(n) n.style.visibility='hidden'; }")
        for sel in ['.tabbar', '.tabs']:
            await pg.evaluate(f"() => {{ document.querySelectorAll('{sel}').forEach(n=>n.style.visibility='hidden'); }}")

        a = await pg.evaluate("""() => { const s=document.getElementById('dailyTitle').closest('section');
          const t=s.getBoundingClientRect().top+scrollY; window.scrollTo(0, t-24); return {top:t, h:s.getBoundingClientRect().height}; }""")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/_admin_a.png")

        c = await pg.evaluate("""() => { const s=document.getElementById('dailyBookTitle').closest('section');
          const t=s.getBoundingClientRect().top+scrollY; window.scrollTo(0, t-24); return {top:t, h:s.getBoundingClientRect().height}; }""")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/_admin_b.png")
        out["admin"] = {"daily": a, "book": c, "errors": errs}
        await ctx.close()
        await b.close()

    ia = Image.open(f"{OUT}/_admin_a.png")
    ib = Image.open(f"{OUT}/_admin_b.png")
    gap = 24
    W = ia.width
    im = Image.new("RGB", (W, ia.height + gap + ib.height), (8, 10, 12))
    im.paste(ia, (0, 0))
    im.paste(ib, (0, ia.height + gap))
    # 2배 캡처 → 절반으로 줄여 1280 CSS 폭에 맞춤
    im = im.resize((W // 2, im.height // 2), Image.LANCZOS)
    im.save(f"{OUT}/live-admin-v27-daily-book.png")
    out["size"] = im.size
    print(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
