"""v3.22.1 시안 — '오늘 요약 카드' 버튼은 그대로, 시트 안 '오늘의 5인 카드' 탭만 제거 (390×844).

    cd work/dk-radar
    python3 tools/shoot_v3221_only_recent.py

- dev_server.js 를 스스로 띄웁니다(DK_FIXTURE=none · DK_MATCH_FIXTURE=1 — 최근에 끝난 공식 경기 4건이 있는 고정 일정).
- 확인: #summaryBtn · #summaryBtn2 살아 있음 / #scSrc(탭 바) 없음 / '오늘의 5인 카드' 글자 없음 /
        시트를 열면 세트 선택 + 최근 경기 결과 카드가 바로 뜸 / 가로 넘침 0 / 콘솔 오류 0.
- 결과물: /workspace/downloads/dk-signal/mockup-v3221-only-recent-home.png
          /workspace/downloads/dk-signal/mockup-v3221-only-recent-modal.png
"""
import os
import pathlib
import subprocess
import time
import urllib.request

from playwright.async_api import async_playwright

PORT = 8774
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

results = []


def node_bin():
    for cand in [os.environ.get("NODE_BIN"), "/workspace/.node/bin/node"]:
        if cand and pathlib.Path(cand).exists():
            return str(cand)
    return "node"


def start_server():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env["DK_INGAME_FAKE"] = "1"
    env["DK_ALLOW_MEMORY_STORE"] = "1"
    env["DK_LIVE_FAKE"] = "1"
    env["DK_FIXTURE"] = "none"
    env["DK_MATCH_FIXTURE"] = "1"
    env["DK_SOLO_FIXTURE"] = "1"
    env["PATH"] = os.path.dirname(node_bin()) + os.pathsep + env.get("PATH", "")
    proc = subprocess.Popen([node_bin(), str(ROOT / "tools" / "dev_server.js")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return proc
        except Exception:
            time.sleep(0.2)
    out = proc.stdout.read() if proc.stdout else b""
    proc.terminate()
    raise SystemExit("dev server did not start: " + out.decode(errors="replace")[:800])


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def main():
    srv = start_server()
    try:
        async with async_playwright() as p:
            opts = {"args": ["--force-color-profile=srgb", "--font-render-hinting=none",
                             "--disable-dev-shm-usage", "--disable-gpu",
                             "--disable-features=Translate,BackForwardCache"]}
            chrome = pathlib.Path("/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome")
            if chrome.exists():
                opts["executable_path"] = str(chrome)
            browser = await p.chromium.launch(**opts)
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                            locale="ko-KR", color_scheme="dark", timezone_id="Asia/Seoul")
            await ctx.add_init_script("""
              try {
                var d = new Date();
                var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
                localStorage.setItem('dk.signal.votePop.hide', t);
                localStorage.setItem('dk.signal.supPop.hide', t);
                localStorage.setItem('dk.signal.lang', 'ko');
              } catch (e) {}
            """)
            page = await ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(2500)

            # ---------- 1) 진입점은 그대로 ----------
            home_btn = page.locator("#summaryBtn")
            check("#summaryBtn 살아 있음(홈 · 5인 라이브 & 공지 헤더)", await home_btn.is_visible())
            await page.click('[data-tab="solo"]')
            await page.wait_for_timeout(1200)
            check("#summaryBtn2 살아 있음(경기로그 상단)", await page.locator("#summaryBtn2").is_visible())
            await page.click('[data-tab="feed"]')
            await page.wait_for_timeout(1200)

            # 홈 캡처: 요약 카드 버튼이 화면에 보이도록
            await page.evaluate("""() => {
                const el = document.querySelector('.hm-sec-board');
                const y = el.getBoundingClientRect().top + window.scrollY;
                window.scrollTo(0, Math.max(0, y - 120));
            }""")
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / "mockup-v3221-only-recent-home.png"))

            # ---------- 2) 시트: 탭 바 없이 최근 경기 카드 바로 ----------
            await page.click("#summaryBtn")
            await page.wait_for_timeout(600)
            modal = page.locator("#summaryModal")
            check("요약 카드 시트 열림", await modal.is_visible())
            check("#scSrc(카드 종류 탭 바) 없음", await page.locator("#scSrc").count() == 0)
            check("data-sc-src 버튼 없음", await page.locator("[data-sc-src]").count() == 0)
            sheet_text = await page.inner_text("#summaryModal")
            check("'오늘의 5인 카드' 글자 없음", "오늘의 5인 카드" not in sheet_text)
            check("'최근 경기 카드' 글자도 없음(탭이 아니라 바로 카드)",
                  "최근 경기 카드" not in sheet_text)
            check("시트 제목 유지", "오늘 요약 카드" in sheet_text, sheet_text.split("\n")[0])

            img = page.locator("#scImg")
            for _ in range(40):
                if await img.is_visible():
                    break
                await page.wait_for_timeout(250)
            check("카드 이미지가 바로 떠 있음", await img.is_visible())
            check("세트 선택(1·2·3) 보임 = 최근 경기 결과 카드",
                  await page.locator("#scSets").is_visible() and await page.locator("#scSets .sc-set").count() >= 1)
            note = await page.inner_text("#scNote")
            check("카드 힌트 문구", "세트를 고르면" in note, note)
            # 탭 바가 없어진 만큼 시트 위쪽이 비지 않는지: set 줄 y 위치
            sets_box = await page.locator("#scSets").bounding_box()
            head_box = await page.locator("#summaryModal .lg-head").bounding_box()
            check("탭 바 자리 여백 없음(헤더→세트 ≤ 28px)", sets_box and head_box and
                  (sets_box["y"] - (head_box["y"] + head_box["height"])) <= 28,
                  (head_box, sets_box))
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("가로 넘침 없음", overflow <= 0, overflow)
            await page.screenshot(path=str(OUT / "mockup-v3221-only-recent-modal.png"))

            # ---------- 3) 10개국어: 탭 문구가 화면에 다시 그려지지 않음 ----------
            await page.evaluate("() => { document.getElementById('summaryClose').click(); }")
            for code, title, daily, hint in [
                ("en", "Today's summary card", "Today\u2019s 5-player card", "Pick a set"),
                ("ja", "今日のまとめカード", "5人カード", "セットを選ぶ"),
                ("zh", "今日摘要卡", "5人卡片", "选择一局"),
                ("tw", "今日摘要卡", "5人卡片", "選擇一局"),
                ("vi", "Thẻ tổng kết hôm nay", "5 người", "Chọn một ván"),
                ("es", "Resumen de hoy", "5 jugadores", "Elige una partida"),
                ("pt", "Resumo de hoje", "5 jogadores", "Escolha uma partida"),
                ("th", "การ์ดสรุปวันนี้", "5 คน", "เลือกเกม"),
                ("id", "Ringkasan hari ini", "5 pemain", "Pilih game"),
            ]:
                await page.evaluate("(c) => window.I18N.setLang(c)", code)
                await page.wait_for_timeout(200)
                await page.click("#summaryBtn")
                await page.wait_for_timeout(900)
                txt = await page.inner_text("#summaryModal")
                check(f"[{code}] 탭 없이 카드 바로 · 제목 번역", (daily.lower() not in txt.lower()) and (title in txt),
                      txt.split(chr(10))[:3])
                check(f"[{code}] 세트 힌트 번역", hint in txt, [l for l in txt.split(chr(10)) if hint in l][:1])
                overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(f"[{code}] 가로 넘침 없음", overflow <= 0, overflow)
                await page.evaluate("() => { document.getElementById('summaryClose').click(); }")
                await page.wait_for_timeout(200)
            await page.evaluate("() => window.I18N.setLang('ko')")

            # ---------- 4) 경기로그 상단 버튼(#summaryBtn2)으로도 같은 시트 ----------
            await page.click('[data-tab="solo"]')
            await page.wait_for_timeout(1000)
            await page.click("#summaryBtn2")
            await page.wait_for_timeout(1500)
            check("#summaryBtn2 → 시트 열림 · 탭 없음",
                  await page.locator("#summaryModal").is_visible() and await page.locator("#scSrc").count() == 0)
            check("#summaryBtn2 → 카드 바로 그려짐", await page.locator("#scImg").is_visible())

            check("콘솔·페이지 오류 0", len(errors) == 0, errors[:4])
            await browser.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
    bad = [n for n, ok, _ in results if not ok]
    print("\n== summary == %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        print("FAILED: " + ", ".join(bad))
        raise SystemExit(1)
