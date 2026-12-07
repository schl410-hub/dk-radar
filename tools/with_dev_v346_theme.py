"""v3.46.0 테마·글씨 크기 점검 — 화이트 베이스 · 크게(+15%) 에서 3칸이 깨지지 않는지 확인

    sh tools/with_dev.sh 8796 python3 tools/with_dev_v346_theme.py
"""
import asyncio, os, sys, json, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8796"
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(n, ok, d=""):
    (PASS if ok else FAIL).append(n)
    print(("PASS " if ok else "FAIL ") + n + (" :: " + str(d)[:200] if d else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for base, fs in [("white", "normal"), ("black", "big"), ("amoled", "big")]:
            pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
            await pg.add_init_script(
                "localStorage.setItem('dk.signal.base','%s');localStorage.setItem('dk.signal.fs','%s');" % (base, fs))
            await pg.goto(BASE + "/?tab=cheer&lang=ko", wait_until="networkidle")
            for _ in range(3):
                await pg.evaluate("""() => { ['supPop','votePop','notifHub','themeModal'].forEach(id=>{
                  const el=document.getElementById(id); if(el) el.hidden=true;}); document.body.style.overflow='';}""")
                await pg.wait_for_timeout(500)
            for view in ("cheer", "playlist", "book"):
                await pg.click('[data-fc-view="%s"]' % view)
                await pg.wait_for_timeout(1500)
                bad = await pg.evaluate("""() => {
                  const out=[];
                  document.querySelectorAll('#fcTabs .fp').forEach(b=>{
                    const t=b.querySelector('.fp-t'), n=b.querySelector('.fp-n');
                    if(!t||!n) return;
                    if(t.scrollWidth>t.clientWidth+1) out.push(['pill',t.textContent]);
                    const tr=t.getBoundingClientRect(), nr=n.getBoundingClientRect();
                    if(nr.width>0 && tr.right-0.5>nr.left) out.push(['overlap',t.textContent]);
                  });
                  document.querySelectorAll('.tab').forEach(t=>{
                    const s=t.querySelector('span');
                    if(s && s.scrollWidth>s.clientWidth+1) out.push(['tab',s.textContent]);
                  });
                  if (document.documentElement.scrollWidth - window.innerWidth > 1) out.push(['hscroll']);
                  return out;
                }""")
                ck("테마 %s/%s · %s 깨짐 없음" % (base, fs, view), not bad, bad)
                await pg.screenshot(path="%s/theme-v346-%s-%s-%s.png" % (OUT, base, fs, view), full_page=True)
            ck("콘솔 에러 0 (%s/%s)" % (base, fs), not errs, errs[:3])
            await pg.close()
        await b.close()
    print("\n==== PASS %d · FAIL %d ====" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


asyncio.run(main())
