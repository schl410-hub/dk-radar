"""v3.50.0 전 언어 점검 — 10개국어 390px · JS 오류 · 번역 키 누락(키 문자열 노출) 스캔

    tools/with_dev.sh 8796 python3 tools/verify_v350_all.py 8796
"""
import asyncio, os, sys, re
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8796"
BASE = "http://127.0.0.1:%s/" % PORT
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

INIT = """try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
}catch(e){}"""

SCAN = """() => {
  const bad = [];
  const re = /\\b(?:fc|bk|pl|cal|nf|hl|an|mt|theme|notify|install|banner|solo|video|foot)\\.[A-Za-z0-9]+\\b/;
  const walk = (n) => {
    if (n.nodeType === 3) { const t = n.nodeValue.trim(); if (t && re.test(t)) bad.push(t.slice(0, 60)); return; }
    if (n.nodeType === 1) {
      const tag = n.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      if (n.hasAttribute('placeholder') && re.test(n.getAttribute('placeholder'))) bad.push('[ph] ' + n.getAttribute('placeholder'));
      if (n.hasAttribute('aria-label') && re.test(n.getAttribute('aria-label'))) bad.push('[aria] ' + n.getAttribute('aria-label'));
      for (const c of n.childNodes) walk(c);
    }
  };
  walk(document.body);
  return bad;
}"""


async def run(b, lang):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              locale=("ko-KR" if lang == "ko" else "en-US"), color_scheme="dark",
                              timezone_id="Asia/Seoul", service_workers="block")
    await ctx.add_init_script(INIT % lang)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    await pg.goto(BASE + "?lang=" + lang, wait_until="networkidle")
    await pg.wait_for_timeout(1800)
    seen = []
    # 홈 · 캘린더 · 팬 응원(3칸) · 영상 · 경기로그 · 기록실
    await pg.evaluate('() => { document.querySelector(".tab[data-tab=cheer]").click(); }')
    await pg.wait_for_timeout(900)
    for view in ("cheer", "playlist", "book"):
        await pg.evaluate('(v) => { const b=document.querySelector("[data-fc-view=" + v + "]"); if(b) b.click(); }', view)
        await pg.wait_for_timeout(900)
        seen += await pg.evaluate(SCAN)
    await pg.evaluate("() => { document.getElementById('notifBell').click(); }")
    await pg.wait_for_timeout(900)
    seen += await pg.evaluate(SCAN)
    await pg.evaluate("() => { document.getElementById('nfClose').click(); }")
    await pg.wait_for_timeout(300)
    for tab in ("feed", "official", "video", "solo", "records"):
        await pg.evaluate('(t) => { const b=document.querySelector(".tab[data-tab=" + t + "]"); if(b) b.click(); }', tab)
        await pg.wait_for_timeout(700)
        seen += await pg.evaluate(SCAN)
    await pg.screenshot(path="/workspace/downloads/dk-signal/v3500-sweep-%s.png" % lang)
    print("%-3s errors=%d keyLeaks=%d %s" % (lang, len(errs), len(set(seen)),
          ("| " + "; ".join(sorted(set(seen))[:3]) if seen else "")))
    for e in errs[:3]:
        print("     ", e[:160])
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lg in LANGS:
            await run(b, lg)
        await b.close()

asyncio.run(main())
