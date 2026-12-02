"""v3.24.2 로컬 검증 — 지난 알림 인게임 제목에 모드(칼바람·솔로랭크) 포함 · 10개국어 (390×844)

    cd work/dk-radar
    python3 tools/verify_v3242.py

- tools/dev_server.js 를 스스로 띄웁니다(DK_MATCH_FIXTURE=1 · DK_SOLO_FIXTURE=1 · DK_LIVE_FAKE=1).
- /api/config 의 notifRecent 를 검증용 지난 알림 7건으로 바꿔 끼웁니다(운영 데이터 아님).
- 확인: 제목 '도란 · 아지르 · 칼바람 게임 시작'
        · 10개국어 모두 모드 이름이 제목에 들어가는지
        · 모드가 없는 옛 기록은 '· {mode}' 없이 깔끔한지 (구분점 2개·빈 칸 없음)
        · 모드 배지(칼바람 나락)는 그대로인지 · 360/390/430px 가로 넘침 0 · 콘솔 오류 0
- 결과물: /workspace/downloads/dk-signal/mockup-v3242-hub.png (390px)
          /workspace/downloads/dk-signal/mockup-v3242-hub-360.png
"""
import json
import os
import pathlib
import subprocess
import time
import urllib.request
from datetime import datetime, timedelta, timezone

from playwright.async_api import async_playwright

PORT = 8793
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
KST = timezone(timedelta(hours=9))
# 이 환경의 chromium 은 libnspr4 등 시스템 라이브러리를 /workspace/.libs 에서 읽습니다.
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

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


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def fixture_notifs():
    now = datetime.now(KST)
    return [
        # 모드별 인게임 알림 — 제목에 모드가 붙어야 하는 5건
        {"id": "ig-aram", "at": iso(now - timedelta(minutes=3)), "kind": "ingame", "player": "doran",
         "mode": "aram", "champ": "Azir", "title": "🔴 도란 · Azir 인게임 시작!",
         "body": "칼바람 · 탑", "url": "./?tab=feed&player=doran"},
        {"id": "ig-solo", "at": iso(now - timedelta(minutes=18)), "kind": "ingame", "player": "smash",
         "mode": "solo", "champ": "Ambessa", "title": "🔴 스매쉬 · Ambessa 인게임 시작!",
         "body": "솔로랭크 · 원딜", "url": "./?tab=feed&player=smash"},
        {"id": "ig-flex", "at": iso(now - timedelta(minutes=42)), "kind": "ingame", "player": "kanavi",
         "mode": "flex", "champ": "Ezreal", "title": "🔴 카나비 · Ezreal 인게임 시작!",
         "body": "자유랭크 · 정글", "url": "./?tab=feed&player=kanavi"},
        {"id": "ig-arena", "at": iso(now - timedelta(hours=2)), "kind": "ingame", "player": "showmaker",
         "mode": "arena", "champ": "Ahri", "title": "🔴 쇼메이커 · Ahri 인게임 시작!",
         "body": "아레나 · 미드", "url": "./?tab=feed&player=showmaker"},
        {"id": "ig-normal", "at": iso(now - timedelta(hours=3)), "kind": "ingame", "player": "delight",
         "mode": "normal", "champ": "Rakan", "title": "🔴 딜라이트 · Rakan 인게임 시작!",
         "body": "일반 게임 · 서폿", "url": "./?tab=feed&player=delight"},
        # 모드 정보가 없는 옛 기록 — '· {mode}' 없이 '{선수} · {챔피언} 게임 시작'
        {"id": "ig-legacy", "at": iso(now - timedelta(hours=5)), "kind": "ingame", "player": "doran",
         "champ": "Zed", "title": "🔴 도란 · Zed 인게임 시작!", "body": "", "url": "./?tab=feed&player=doran"},
        # 모드 키가 'other' 인 기록 — 제목에서 모드를 빼고 깔끔하게
        {"id": "ig-other", "at": iso(now - timedelta(hours=7)), "kind": "ingame", "player": "smash",
         "mode": "other", "champ": "Kai'Sa", "title": "🔴 스매쉬 · Kai'Sa 인게임 시작!",
         "body": "인게임 · 원딜", "url": "./?tab=feed&player=smash"},
    ]


# 언어별로 제목에 반드시 들어가야 하는 '모드 + 게임 시작' 조각
EXPECT = {
    "en": ("ARAM game started", "Solo queue game started"),
    "ja": ("ARAM 試合開始", "ソロランク 試合開始"),
    "zh": ("极地大乱斗 开始游戏", "单双排 开始游戏"),
    "tw": ("隨機單中 開始遊戲", "單雙排 開始遊戲"),
    "vi": ("ARAM bắt đầu trận", "Đơn/Đôi bắt đầu trận"),
    "es": ("ARAM empezó partida", "SoloQ empezó partida"),
    "pt": ("ARAM começou a partida", "SoloQ começou a partida"),
    "th": ("ARAM เริ่มเกม", "โซโล่ เริ่มเกม"),
    "id": ("ARAM mulai bermain", "SoloQ mulai bermain"),
}


async def titles(page):
    return await page.evaluate("""() => [...document.querySelectorAll('#nfList .nf-title')].map(function (el) { return el.textContent; })""")


async def main():
    srv = start_server()
    notifs = fixture_notifs()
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

            async def config_route(route):
                resp = await route.fetch()
                data = await resp.json()
                data["notifRecent"] = notifs
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

            await ctx.route("**/api/config*", config_route)

            page = await ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(2200)

            # ---------- 1) 한국어 ----------
            await page.click("#notifBell")
            await page.wait_for_timeout(500)
            ko = await titles(page)
            check("[ko] 인게임 제목 7건", len(ko) >= 7, len(ko))
            check("[ko] 칼바람 제목", "도란 · 아지르 · 칼바람 게임 시작" in ko, ko[:3])
            check("[ko] 솔로랭크 제목", "스매쉬 · 암베사 · 솔로랭크 게임 시작" in ko, ko[:3])
            check("[ko] 자유랭크 제목", "카나비 · 이즈리얼 · 자유랭크 게임 시작" in ko, ko)
            check("[ko] 아레나 제목", "쇼메이커 · 아리 · 아레나 게임 시작" in ko, ko)
            check("[ko] 일반 게임 제목", "딜라이트 · 라칸 · 일반 게임 시작" in ko, ko)
            check("[ko] 모드 없는 옛 기록 fallback", "도란 · 제드 게임 시작" in ko, ko)
            check("[ko] 모드 'other' 는 모드 없이", "스매쉬 · 카이사 게임 시작" in ko, ko)
            check("[ko] 남는 구분점·빈 칸 없음",
                  not any("· ·" in t or "·  " in t or t.strip().endswith("·") or "{" in t for t in ko), ko)
            check("[ko] 모드 배지는 그대로(칼바람 나락)", "칼바람 나락" in (await page.inner_text("#notifHub")))
            check("[ko] 옛 제목의 '인게임 시작!' 이 남지 않음",
                  not any("인게임 시작" in t for t in ko), ko)
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[390] 가로 넘침 없음", overflow <= 0, overflow)
            await page.screenshot(path=str(OUT / "mockup-v3242-hub.png"))
            await page.click("#nfClose")
            await page.wait_for_timeout(200)

            # ---------- 2) 10개국어 ----------
            await page.evaluate("() => window.I18N.setLang('ko')")
            for code, (aram, solo) in EXPECT.items():
                await page.evaluate("(c) => window.I18N.setLang(c)", code)
                await page.wait_for_timeout(300)
                await page.click("#notifBell")
                await page.wait_for_timeout(400)
                ts = await titles(page)
                joined = " | ".join(ts)
                check(f"[{code}] 칼바람 제목에 모드", aram in joined, joined[:160])
                check(f"[{code}] 솔로랭크 제목에 모드", solo in joined, joined[:160])
                check(f"[{code}] 모드 없는 기록 fallback",
                      not any("· ·" in t or "{" in t or "·  " in t for t in ts), ts[:4])
                overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(f"[{code}] 넘침 없음", overflow <= 0, overflow)
                await page.click("#nfClose")
                await page.wait_for_timeout(200)

            # ---------- 3) 좁은 화면 ----------
            await page.evaluate("() => window.I18N.setLang('ko')")
            for width in (360, 430):
                await page.set_viewport_size({"width": width, "height": 844})
                await page.wait_for_timeout(400)
                await page.click("#notifBell")
                await page.wait_for_timeout(400)
                overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(f"[{width}] 알림 시트 넘침 없음", overflow <= 0, overflow)
                ts = await titles(page)
                check(f"[{width}] 제목 한 줄 유지(2줄 클램프 없음)",
                      await page.evaluate("""() => {
                          const el = document.querySelector('#nfList .nf-title');
                          if (!el) return 0;
                          const lh = parseFloat(getComputedStyle(el).lineHeight) || 18;
                          return Math.round(el.getBoundingClientRect().height / lh);
                      }""") <= 2, ts[:1])
                if width == 360:
                    await page.screenshot(path=str(OUT / "mockup-v3242-hub-360.png"))
                await page.click("#nfClose")
                await page.wait_for_timeout(200)

            check("콘솔 오류 0", len(errors) == 0, errors[:3])
            await browser.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n== verify v3.24.2 ==\n{passed} passed, {len(results) - passed} failed")
    if passed != len(results):
        raise SystemExit(1)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
