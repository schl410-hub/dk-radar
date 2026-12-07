"""v3.50.0 로컬 검증 — 390px/1280px 레이아웃 · 10개국어 문구 · JS 오류

    tools/with_dev.sh 8795 python3 tools/shoot_v350_local.py 8795
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8795"
BASE = "http://127.0.0.1:%s/" % PORT
OUT = "/workspace/downloads/dk-signal"

INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
  localStorage.setItem('dk.signal.notifReadAt','0');
}catch(e){}"""

MEASURE = """() => {
  const r = {};
  const q = (s) => document.querySelector(s);
  const t = q('#nfTitle');
  if (t) r.nfTitle = { w: Math.round(t.clientWidth), sw: Math.round(t.scrollWidth), txt: t.innerText,
                       rows: q('.nf-head') ? q('.nf-head').className : '' };
  const nm = [...document.querySelectorAll('.mp-nm')].map(e => ({ txt: e.innerText, w: e.clientWidth, sw: e.scrollWidth }));
  r.mpNm = nm;
  const rxh = q('.rx-t b'), rxs = q('.rx-t em');
  if (rxh) r.rxHead = { title: rxh.innerText, th: Math.round(rxh.getBoundingClientRect().height),
                        sub: rxs ? rxs.innerText : '', sh: rxs ? Math.round(rxs.getBoundingClientRect().height) : 0 };
  const btns = [...document.querySelectorAll('.rx-btn')].map(b => Math.round(b.getBoundingClientRect().height));
  r.rxBtns = btns;
  const ta = q('#bkText'), cnt = q('#bkCount');
  if (ta && cnt) {
    const a = ta.getBoundingClientRect(), b = cnt.getBoundingClientRect();
    r.bkCount = { below: b.top >= a.bottom - 2, right: Math.round(b.right - a.right), text: cnt.innerText };
  }
  r.entrySec = !!q('#bkEntrySec');
  r.tabBk = !!q('#fcTabBkN');
  r.coverSub = q('#bkCoverSub') ? q('#bkCoverSub').innerText : '';
  r.coverTitle = q('#bkTitle') ? q('#bkTitle').innerText : '';
  r.coverChips = [...document.querySelectorAll('#bkChips .bc b')].map(e => ({ t: e.innerText, w: e.clientWidth, sw: e.scrollWidth }));
  const few = q('#plFew');
  r.plFew = few ? { hidden: few.hidden, h: Math.round(few.getBoundingClientRect().height), txt: few.innerText } : null;
  const pn = [...document.querySelectorAll('#fcPanePlaylist .note')].map(e => e.innerText);
  r.plNote = pn;
  const src = q('#plWhere') ? q('#plWhere').parentElement.querySelector('.pl-src') : null;
  r.srcMeas = src ? { w: Math.round(src.clientWidth), sw: Math.round(src.scrollWidth), h: Math.round(src.getBoundingClientRect().height), t: src.innerText } : null;
  return r;
}"""


async def go(pg, view, player=None):
    await pg.evaluate("(v) => { const b = document.querySelector('[data-fc-view=\"' + v + '\"]'); if (b) b.click(); }", view)
    await pg.wait_for_timeout(1200)
    if player:
        await pg.evaluate("(p) => { const b = document.querySelector('[data-fc-player=\"' + p + '\"]'); if (b) b.click(); }", player)
        await pg.wait_for_timeout(1200)


async def shot(b, lang, tag, width):
    ctx = await b.new_context(viewport={"width": width, "height": 900}, device_scale_factor=2,
                              locale=("ko-KR" if lang == "ko" else "en-US"), color_scheme="dark",
                              timezone_id="Asia/Seoul", service_workers="block")
    await ctx.add_init_script(INIT % lang)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "?lang=" + lang, wait_until="networkidle")
    await pg.wait_for_timeout(2200)
    ver = await pg.evaluate("() => (window.APP_VERSION || '') + ' / sw ' + (window.SW_VERSION || '')")

    # 1) 홈 MY PICK 이름 + 1초 응원 머리말
    await pg.evaluate("() => { const b=document.querySelector('.tab[data-tab=\"cheer\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(900)
    await go(pg, "cheer")
    await pg.screenshot(path="%s/v3500-%s-%s-cheer.png" % (OUT, width, tag))
    m1 = await pg.evaluate(MEASURE)

    # 2) 지난 알림 머리말
    await pg.evaluate("() => document.getElementById('notifBell').click()")
    await pg.wait_for_timeout(1600)
    await pg.screenshot(path="%s/v3500-%s-%s-notif.png" % (OUT, width, tag))
    m2 = await pg.evaluate(MEASURE)
    await pg.evaluate("() => document.getElementById('nfClose').click()")
    await pg.wait_for_timeout(400)

    # 3) 플레이리스트 — 곡 1개일 때(PC 오른쪽 빈 자리 안내 확인)를 위해 한 곡 남깁니다
    await pg.evaluate("""async () => {
      for (const t of ['IU - 밤편지 · 새벽에 듣고 싶어서']) {
        await fetch('/api/cheer', {method:'POST', headers:{'content-type':'application/json'},
          body: JSON.stringify({action:'post', player:'doran', text: t, kind:'song', lang:'ko'})});
      }
    }""")
    await pg.wait_for_timeout(600)
    await go(pg, "playlist")
    await pg.evaluate("() => { const b=document.querySelector('[data-fc-view=\"playlist\"]'); if (b) b.click(); }")
    await pg.wait_for_timeout(1400)
    await pg.screenshot(path="%s/v3500-%s-%s-playlist.png" % (OUT, width, tag), full_page=True)
    m3 = await pg.evaluate(MEASURE)

    # 4) 메시지북
    await go(pg, "book")
    await pg.screenshot(path="%s/v3500-%s-%s-book.png" % (OUT, width, tag), full_page=True)
    m4 = await pg.evaluate(MEASURE)

    print("[%s %s] version=%s" % (width, lang, ver))
    print("   nfTitle:", m2.get("nfTitle"), "| rx:", m1.get("rxHead"), "| rx buttons:", m1.get("rxBtns"))
    print("   mpNm:", m1.get("mpNm"))
    print("   bkCount:", m4.get("bkCount"), "| entrySec:", m4.get("entrySec"), "| tabBk:", m4.get("tabBk"))
    print("   cover:", m4.get("coverTitle"), "|", m4.get("coverSub"), "| chips:", m4.get("coverChips"))
    print("   plFew:", m3.get("plFew"), "| plNote:", m3.get("plNote"), "| src:", m3.get("srcMeas"), "| errors:", errs[:3])
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ("ko", "pt", "id", "th"):
            await shot(b, lang, lang, 390)
        await shot(b, "ko", "ko", 1280)
        await b.close()

asyncio.run(main())
