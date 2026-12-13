"""v3.67.1 로컬 검증 — 팬 응원 진입(기본=📋 자유게시판) · 📖 메시지북(표지 배너) · 응원·질문 · 플레이리스트
   · 390x844 모바일에서 4칸 알약이 '...'로 잘리지 않는지 실제 폭을 잽니다.
   사용: python3 tools/shot_v3671.py [base]   (기본 http://127.0.0.1:8799)
"""
import os
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
import asyncio, json, pathlib, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3671")
PORT = 8799
BASE = sys.argv[1] if len(sys.argv) > 1 else f"http://127.0.0.1:{PORT}"
LOCAL = "127.0.0.1" in BASE

INIT = """
  try {
    localStorage.setItem('dk.signal.lang','ko');
    localStorage.setItem('dk.signal.update.seen','3.67.1');
    var d = new Date();
    var today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.entryPop.closed', today);
    localStorage.setItem('dk.signal.supPop.hide', today);
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.removeItem('dk.signal.cheerView');
  } catch (e) {}
"""


def wait_http(url, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2).read(200)
            return True
        except Exception:
            time.sleep(0.4)
    return False


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if True:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark",
                                      service_workers="block")
            await ctx.add_init_script(INIT)
            page = await ctx.new_page()

            async def shot(url, sel, name, wait=1800):
                await page.goto(BASE + url, wait_until="load", timeout=60000)
                await page.wait_for_selector(sel, timeout=30000)
                await page.evaluate("document.fonts.ready")
                await page.wait_for_timeout(wait)
                await page.screenshot(path=str(OUT / name))
                state = await page.evaluate("""() => {
                  const vis = s => { const e = document.querySelector(s); return !!(e && !e.hidden && e.offsetParent !== null); };
                  const pills = [...document.querySelectorAll('#fcTabs .fp')].map(b => {
                    const t = b.querySelector('.fp-t');
                    return { view: b.getAttribute('data-fc-view'), on: b.classList.contains('is-on'),
                             w: Math.round(b.getBoundingClientRect().width),
                             text: t.textContent, tw: Math.round(t.scrollWidth), cw: Math.round(t.clientWidth),
                             cut: t.scrollWidth > t.clientWidth + 1 };
                  });
                  return {
                    active: (document.querySelector('#fcTabs .fp.is-on') || {}).dataset?.fcView || null,
                    pills,
                    bannerVisible: vis('#bkCover'),
                    boardPane: vis('#fcPaneBoard'), bookPane: vis('#fcPaneBook'),
                    cheerPane: vis('#fcPaneCheer'), plPane: vis('#fcPanePlaylist'),
                    pickbarCheer: vis('#fcPickCheer'), pickbarPl: vis('#fcPickPl'),
                    pickChipsCheer: document.querySelectorAll('#fcPickChipsCheer .bc').length,
                    pickChipsPl: document.querySelectorAll('#fcPickChipsPl .bc').length,
                    coverChips: document.querySelectorAll('#bkChips .bc').length
                  };
                }""")
                print(name, json.dumps(state, ensure_ascii=False))
                return state

            await shot("/?tab=cheer", "#fcPaneBoard:not([hidden])", "local-entry-board.png")
            await shot("/?tab=cheer&sub=book", "#fcPaneBook:not([hidden])", "local-book.png")
            await shot("/?tab=cheer&sub=cheer", "#fcPaneCheer:not([hidden])", "local-cheer.png")
            await shot("/?tab=cheer&sub=playlist", "#fcPanePlaylist:not([hidden])", "local-playlist.png")
            await b.close()

def run():
    OUT.mkdir(parents=True, exist_ok=True)
    proc = None
    if LOCAL:
        env = dict(os.environ, PORT=str(PORT))
        proc = subprocess.Popen(["/workspace/.node/bin/node", "tools/dev_server.js"], cwd=str(ROOT), env=env,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if not wait_http(BASE + "/index.html"):
            print("dev server not ready")
    try:
        asyncio.run(main())
        asyncio.run(extra())
    finally:
        if proc:
            proc.terminate()

# ---- 추가 검증: 10개국어 알약 잘림 · 화이트 테마 · 칸 이동 · 선수 선택 동작 ----
async def extra():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])
        langs = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
        bad = []
        for lg in langs:
            for theme in ["black", "white"]:
                ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                          locale="ko-KR", timezone_id="Asia/Seoul",
                                          color_scheme=("light" if theme == "white" else "dark"),
                                          service_workers="block")
                await ctx.add_init_script(INIT.replace("'dk.signal.lang','ko'", "'dk.signal.lang','%s'" % lg) +
                                          "try{localStorage.setItem('dk.signal.base','%s');}catch(e){}" % theme)
                page = await ctx.new_page()
                await page.goto(BASE + "/?tab=cheer&lang=" + lg, wait_until="load", timeout=60000)
                await page.wait_for_selector("#fcPaneBoard:not([hidden])", timeout=30000)
                await page.evaluate("document.fonts.ready")
                await page.wait_for_timeout(900)
                res = await page.evaluate("""() => {
                  const raw = [];
                  document.querySelectorAll('[data-i18n],[data-i18n-attr]').forEach(e => {
                    const t = (e.textContent || '').trim();
                    if (/^(fc|pl|bd|bk)\\.[a-zA-Z]/.test(t)) raw.push(t);
                    const al = e.getAttribute('aria-label') || '';
                    if (/^(fc|pl|bd|bk)\\.[a-zA-Z]/.test(al)) raw.push('aria:' + al);
                  });
                  const cut = [...document.querySelectorAll('#fcTabs .fp .fp-t')].filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.textContent);
                  const box = document.querySelector('#fcTabs').getBoundingClientRect();
                  return { cut, raw, overflowRight: Math.round(box.right) > 390, span: [Math.round(box.left), Math.round(box.right)] };
                }""")
                if res["cut"] or res["raw"] or res["overflowRight"]:
                    bad.append({"lang": lg, "theme": theme, **res})
                if lg in ("ko", "en") and theme == "white":
                    await page.screenshot(path=str(OUT / ("local-white-%s.png" % lg)))
                await ctx.close()
        print("PILL_CUT", json.dumps(bad, ensure_ascii=False))

        # 칸 이동 · 선수 선택 · 탭 재진입 기본값
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark", service_workers="block")
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        await page.goto(BASE + "/?tab=cheer&sub=book", wait_until="load", timeout=60000)
        await page.wait_for_selector("#fcPaneBook:not([hidden])", timeout=30000)
        # 표지 배너에서 카나비 선택 → 배너·메시지북이 그 선수로
        await page.click('#bkChips [data-bk-player="kanavi"]')
        await page.wait_for_timeout(600)
        after = await page.evaluate("""() => ({
          cover: document.querySelector('#bkCover [data-bk-player].is-on')?.dataset.bkPlayer,
          theme: document.querySelector('#bkCover').getAttribute('data-bk-theme'),
          chips: [...document.querySelectorAll('#fcPickChipsCheer .bc.is-on')].map(b => b.dataset.p)
        })""")
        print("BOOK_PICK", json.dumps(after, ensure_ascii=False))
        # 다른 칸으로 → 응원·질문은 선수 선택 줄이 그 선수를 그대로
        await page.click('#fcTabs [data-fc-view="cheer"]')
        await page.wait_for_selector("#fcPaneCheer:not([hidden])", timeout=15000)
        await page.wait_for_timeout(700)
        ch = await page.evaluate("""() => ({
          on: document.querySelector('#fcPickChipsCheer .bc.is-on')?.dataset.p,
          where: document.querySelector('#fcWhere')?.textContent,
          banner: !document.querySelector('#bkCover').closest('[hidden]')
        })""")
        print("CHEER_AFTER_PICK", json.dumps(ch, ensure_ascii=False))
        # 선수 선택 줄에서 스매쉬로
        await page.click('#fcPickChipsCheer [data-bk-player="smash"]')
        await page.wait_for_timeout(900)
        ch2 = await page.evaluate("""() => ({
          on: document.querySelector('#fcPickChipsCheer .bc.is-on')?.dataset.p,
          where: document.querySelector('#fcWhere')?.textContent,
          plOn: document.querySelector('#fcPickChipsPl .bc.is-on')?.dataset.p,
          coverOn: document.querySelector('#bkChips .bc.is-on')?.dataset.p
        })""")
        print("CHEER_PICK_SMASH", json.dumps(ch2, ensure_ascii=False))
        # 탭을 옮겼다가 다시 팬 응원 → 기본은 자유게시판
        await page.click('.tab[data-tab="feed"]')
        await page.wait_for_timeout(500)
        await page.click('.tab[data-tab="cheer"]')
        await page.wait_for_timeout(900)
        back = await page.evaluate("""() => ({
          active: document.querySelector('#fcTabs .fp.is-on')?.dataset.fcView,
          board: !document.querySelector('#fcPaneBoard').hidden
        })""")
        print("REENTER_TAB", json.dumps(back, ensure_ascii=False))
        await page.screenshot(path=str(OUT / "local-reenter-board.png"))
        await b.close()

if __name__ == "__main__":
    run()
