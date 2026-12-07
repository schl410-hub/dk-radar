"""v3.50.0 라이브 검증 — 390px(ko/es/pt/id/th) · 1280px(ko) 캡처 + 실측 + JS 오류

    python3 tools/verify_v350_live.py
"""
import asyncio, os
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
BASE = "https://dk-signal.vercel.app/"
OUT = "/workspace/downloads/dk-signal"

INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
}catch(e){}"""

MEASURE = """() => {
  const q = (s) => document.querySelector(s);
  const r = {};
  const t = q('#nfTitle');
  if (t) r.nfTitle = { w: Math.round(t.clientWidth), sw: Math.round(t.scrollWidth), txt: t.innerText,
                       head: q('.nf-head') ? q('.nf-head').className : '' };
  r.nm = [...document.querySelectorAll('.mp-nm, #bkChips .bc b')].map(e => e.innerText + ':' + e.clientWidth + '/' + e.scrollWidth);
  const b = q('.rx-t b'), s = q('.rx-t em');
  if (b) r.rx = { t: b.innerText, th: Math.round(b.getBoundingClientRect().height), sh: s ? Math.round(s.getBoundingClientRect().height) : 0 };
  r.rxBtns = [...document.querySelectorAll('.rx-btn')].map(x => Math.round(x.getBoundingClientRect().height));
  const ta = q('#bkText'), c = q('#bkCount');
  if (ta && c) r.bkCount = { below: c.getBoundingClientRect().top >= ta.getBoundingClientRect().bottom - 2, text: c.innerText };
  r.entrySec = !!q('#bkEntrySec');
  r.cover = [q('#bkTitle') ? q('#bkTitle').innerText : '', q('#bkCoverSub') ? q('#bkCoverSub').innerText : ''];
  r.plMeta = q('#plMeta') ? q('#plMeta').innerText : '';
  r.plTotal = q('#plTotal') ? q('#plTotal').innerText : '';
  r.plFew = q('#plFew') ? { hidden: q('#plFew').hidden, h: Math.round(q('#plFew').getBoundingClientRect().height) } : null;
  r.plNote = [...document.querySelectorAll('#fcPanePlaylist .note')].map(e => e.innerText);
  r.recFirst = [...document.querySelectorAll('.rec-row, .rec-line, .pw-line')].slice(0, 3).map(e => e.innerText.replace(/\\n/g, ' '));
  return r;
}"""


async def snap(pg, path, full=True):
    await pg.screenshot(path=path, full_page=full)


async def run(b, lang, width):
    tag = "%s-%s" % (width, lang)
    ctx = await b.new_context(viewport={"width": width, "height": 900}, device_scale_factor=2,
                              locale=("ko-KR" if lang == "ko" else "en-US"), color_scheme="dark",
                              timezone_id="Asia/Seoul", service_workers="block")
    await ctx.add_init_script(INIT % lang)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    await pg.goto(BASE + "?lang=" + lang, wait_until="networkidle")
    await pg.wait_for_timeout(2500)
    ver = await pg.evaluate("() => fetch('/api/config').then(r=>r.json()).then(d=>d.version)")
    swv = await pg.evaluate("() => fetch('/sw.js').then(r=>r.text()).then(t=>(t.match(/dk-signal-v(\\d+)/)||[])[1])")

    await pg.evaluate('() => { document.querySelector(".tab[data-tab=cheer]").click(); }')
    await pg.wait_for_timeout(1400)
    await snap(pg, "%s/v3500-%s-cheer.png" % (OUT, tag))
    m1 = await pg.evaluate(MEASURE)

    await pg.evaluate("() => document.getElementById('notifBell').click()")
    await pg.wait_for_timeout(1600)
    await snap(pg, "%s/v3500-%s-notif.png" % (OUT, tag), full=False)
    m2 = await pg.evaluate(MEASURE)
    await pg.evaluate("() => document.getElementById('nfClose').click()")
    await pg.wait_for_timeout(500)

    await pg.evaluate('() => { const b=document.querySelector("[data-fc-view=playlist]"); if (b) b.click(); }')
    await pg.wait_for_timeout(1600)
    await snap(pg, "%s/v3500-%s-playlist.png" % (OUT, tag))
    m3 = await pg.evaluate(MEASURE)

    await pg.evaluate('() => { const b=document.querySelector("[data-fc-view=book]"); if (b) b.click(); }')
    await pg.wait_for_timeout(1600)
    await snap(pg, "%s/v3500-%s-book.png" % (OUT, tag))
    m4 = await pg.evaluate(MEASURE)

    await pg.evaluate('() => { const b=document.querySelector(".tab[data-tab=video]"); if (b) b.click(); }')
    await pg.wait_for_timeout(1400)
    await snap(pg, "%s/v3500-%s-video.png" % (OUT, tag))
    m6 = await pg.evaluate("() => [...document.querySelectorAll('.hl-card, .hl-t, .hl-point, .vid-title')].slice(0,4).map(e => e.innerText.replace(/\\n/g,' '))")
    print("   video:", m6)
    await pg.evaluate('() => { const b=document.querySelector(".tab[data-tab=records]"); if (b) b.click(); }')
    await pg.wait_for_timeout(1200)
    await snap(pg, "%s/v3500-%s-records.png" % (OUT, tag))
    m5 = await pg.evaluate(MEASURE)

    print("[%s] version=%s sw=%s errors=%d" % (tag, ver, swv, len(errs)))
    print("   nf:", m2.get("nfTitle"))
    print("   names:", m1.get("nm"))
    print("   rx:", m1.get("rx"), m1.get("rxBtns"))
    print("   book:", m4.get("cover"), m4.get("bkCount"), "entrySec:", m4.get("entrySec"))
    print("   pl:", m3.get("plMeta"), m3.get("plTotal"), m3.get("plFew"), "| note:", m3.get("plNote"))
    print("   rec:", m5.get("recFirst"))
    if errs:
        print("   ERR:", errs[:3])
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lg in ("ko", "es", "pt", "id", "th"):
            await run(b, lg, 390)
        await run(b, "ko", 1280)
        await b.close()

asyncio.run(main())
