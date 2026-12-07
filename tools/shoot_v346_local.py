"""v3.46.0 로컬 화면 점검 — 팬 응원 3칸(응원·질문 / 플레이리스트 / 메시지북) 390·1280 캡처

    python3 tools/shoot_v346_local.py [port]
"""
import asyncio, os, sys, json
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8790"
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
KEEP = "localStorage.setItem('dk.signal.supPop.hide','2099-01-01');localStorage.setItem('dk.signal.votePop.hide','2099-01-01');"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h, tag in [(390, 844, "m"), (1280, 900, "pc")]:
            pg = await b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
            await pg.goto(BASE + "/?tab=cheer", wait_until="networkidle")
            await pg.wait_for_timeout(1400)
            # 진입 팝업(서포트 → 투표)은 화면 점검용으로 잠시 숨깁니다(앱 코드는 그대로).
            for _ in range(3):
                await pg.evaluate("""() => {
                  ['supPop','votePop','notifHub','themeModal'].forEach(id => {
                    const el = document.getElementById(id); if (el) el.hidden = true;
                  });
                  document.body.style.overflow = '';
                }""")
                await pg.wait_for_timeout(700)
            print(tag, "errors:", errs[:5])
            tabs = await pg.eval_on_selector_all(".tab span", "els => els.map(e => e.textContent)")
            print(tag, "tabs:", tabs)
            bar = await pg.evaluate("""() => {
              const out=[];
              document.querySelectorAll('.tab').forEach(t=>{const r=t.getBoundingClientRect();const s=t.querySelector('span');out.push([s.textContent, Math.round(r.width), Math.round(s.scrollWidth), s.scrollWidth<=Math.ceil(s.clientWidth)+1]);});
              return out;
            }""")
            print(tag, "tab widths:", bar)
            for view in ["cheer", "playlist", "book"]:
                await pg.click('[data-fc-view="%s"]' % view)
                await pg.wait_for_timeout(2500)
                await pg.screenshot(path="%s/local-v346-%s-%s.png" % (OUT, tag, view), full_page=True)
            print(tag, "errors after:", errs[:8])
            await pg.close()
        await b.close()

asyncio.run(main())
