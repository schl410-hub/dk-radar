"""v3.37.0 로컬 화면 점검 — 완전 블랙(amoled)에서 남는 #0B1117 면 찾기.

    python3 tools/shoot_v3370_local.py     (로컬 dev 서버를 직접 띄우고 내립니다)
"""
import asyncio, os, socket, subprocess, time
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
OUT = "/workspace/scratch/v3370"
os.makedirs(OUT, exist_ok=True)


def port_open():
    s = socket.socket(); s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", 8765)); return True
    except Exception:
        return False
    finally:
        s.close()


def start():
    if port_open():
        return None
    env = dict(os.environ, DK_SEED="1", PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-shoot.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("no server")


SET_BASE = "(b) => { localStorage.setItem('dk.signal.base', b); }"
HIDE = """
  (function () {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var t = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t);
          sessionStorage.setItem('dk.signal.onboard', '1'); } catch (e) {}
  })();
"""


async def main():
    srv = start()
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=["--no-sandbox"])
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                       locale="ko-KR", timezone_id="Asia/Seoul")
            pg = await ctx.new_page()
            await pg.goto(BASE + "/", wait_until="domcontentloaded")
            await pg.evaluate(SET_BASE, "amoled")
            await pg.add_init_script(HIDE)
            await pg.goto(BASE + "/", wait_until="networkidle")
            await pg.wait_for_timeout(2500)

            # 남는 밝은/어두운 비-검정 면 찾기 (amoled 인데 #0B1117 계열 배경이 남은 요소)
            left = await pg.evaluate("""() => {
              const out = [];
              document.querySelectorAll('body *').forEach(e => {
                const cs = getComputedStyle(e);
                const bg = cs.backgroundColor;
                const bi = cs.backgroundImage;
                const m = bg.match(/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);
                if (m) {
                  const [r, g, b] = [ +m[1], +m[2], +m[3] ];
                  // #0B1117 계열(짙은 남색)이 배경에 남아 있으면 표시
                  if (b > r + 4 && b >= 18 && b <= 60 && r <= 30) out.push((e.className || e.id || e.tagName) + ' → ' + bg);
                }
                if (/rgb\\(1[0-9], 2[0-9], 3[0-9]\\)/.test(bi)) out.push((e.className || e.id || e.tagName) + ' → ' + bi.slice(0, 60));
              });
              return [...new Set(out)].slice(0, 40);
            }""")
            print("남은 #0B1117 계열 면:", left)

            await pg.screenshot(path=os.path.join(OUT, "home-amoled-fold.png"))
            await pg.screenshot(path=os.path.join(OUT, "home-amoled-full.png"), full_page=True)

            # 캘린더
            await pg.evaluate("() => document.querySelector('nav [aria-controls], nav button:nth-child(2)').click()")
            await pg.wait_for_timeout(1800)
            await pg.screenshot(path=os.path.join(OUT, "cal-amoled.png"))

            # 기록실 → 팬 응원
            await pg.evaluate("() => { const t=[...document.querySelectorAll('nav .tab, nav button')].find(b=>/기록실/.test(b.textContent)); if(t) t.click(); }")
            await pg.wait_for_timeout(1600)
            await pg.evaluate("() => { const b=[...document.querySelectorAll('.rec-tabs .rt')].find(x=>/팬 응원/.test(x.textContent)); if(b) b.click(); }")
            await pg.wait_for_timeout(2200)
            await pg.screenshot(path=os.path.join(OUT, "cheer-amoled.png"))

            # 블랙 베이스 비교(홈)
            await pg.evaluate(SET_BASE, "black")
            await pg.reload(wait_until="networkidle")
            await pg.wait_for_timeout(2200)
            await pg.screenshot(path=os.path.join(OUT, "home-black-fold.png"))
            await ctx.close()

            # 진입 팝업(숨김 없이)
            ctx2 = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", timezone_id="Asia/Seoul")
            pg2 = await ctx2.new_page()
            await pg2.goto(BASE + "/", wait_until="domcontentloaded")
            await pg2.evaluate(SET_BASE, "amoled")
            await pg2.goto(BASE + "/", wait_until="networkidle")
            await pg2.wait_for_timeout(2600)
            await pg2.screenshot(path=os.path.join(OUT, "popup-amoled.png"))
            await ctx2.close()
            await br.close()
    finally:
        if srv:
            srv.terminate()


asyncio.run(main())
