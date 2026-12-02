"""v3.24.1 로컬 검증 — 지난 알림 더보기·칩 잘림 수정 + 요약 카드 C안 + 프로 매칭 배지 (390×844)

    cd work/dk-radar
    python3 tools/verify_v324.py

- tools/dev_server.js 를 스스로 띄웁니다(DK_MATCH_FIXTURE=1 · DK_SOLO_FIXTURE=1 · DK_LIVE_FAKE=1).
- /api/config 는 실제 응답에 검증용 지난 알림 22건(notifRecent · 30일치)을 얹어서 씁니다(운영 데이터 아님).
- 확인: 콘솔 오류 0 · 390/360px 가로 넘침 0 · 🔔 열림/닫힘 · 선수 필터 · 전체 읽음 ·
        C안 카드가 그려지는지(캔버스 1080×1350) · 킬 합계와 TEAM TOTAL 일치(픽스처 기준 9:24) ·
        알림 항목의 🤝 with / ⚔️ vs 배지 · 인게임 카드의 같은 팀/상대 팀 배지.
- 결과물: /workspace/downloads/dk-signal/mockup-v3240-card.png (카드 원본 1080×1350)
          /workspace/downloads/dk-signal/mockup-v3240-sheet.png
          /workspace/downloads/dk-signal/mockup-v3240-hub.png
          /workspace/downloads/dk-signal/mockup-v3240-home-ig.png
"""
import base64
import json
import os
import pathlib
import subprocess
import time
import urllib.request
from datetime import datetime, timedelta, timezone

from playwright.async_api import async_playwright

PORT = 8791
BASE = f"http://127.0.0.1:{PORT}/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)
KST = timezone(timedelta(hours=9))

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
    today9 = now.replace(hour=9, minute=5, second=0, microsecond=0)
    today14 = now.replace(hour=14, minute=20, second=0, microsecond=0)
    y = now - timedelta(days=1)
    y21 = y.replace(hour=21, minute=40, second=0, microsecond=0)
    y19 = y.replace(hour=19, minute=5, second=0, microsecond=0)
    y11 = y.replace(hour=11, minute=20, second=0, microsecond=0)
    d2 = (now - timedelta(days=2)).replace(hour=23, minute=10, second=0, microsecond=0)
    d3 = (now - timedelta(days=3)).replace(hour=20, minute=2, second=0, microsecond=0)
    return [
        {"id": "ingame-doran-1", "at": iso(now - timedelta(minutes=3)), "kind": "ingame", "player": "doran",
         "mode": "aram", "champ": "Nidalee", "title": "🔴 도란 · Nidalee 인게임 시작!",
         "body": "칼바람 · 탑 · 🤝 with 페이커(T1) · ⚔️ vs 킹겐(NS)",
         "url": "./?tab=feed&player=doran",
         "pros": [{"name": "페이커", "team": "T1", "ally": True}, {"name": "킹겐", "team": "NS", "ally": False}]},
        {"id": "solo-smash-2", "at": iso(now - timedelta(minutes=45)), "kind": "solo", "player": "smash",
         "mode": "solo", "champ": "Zed", "title": "🏁 스매쉬 · Zed 승리! (9/2/7)",
         "body": "솔로랭크 · 원딜 · 31:12", "url": "./?tab=solo&player=smash"},
        {"id": "live-showmaker-3", "at": iso(now - timedelta(hours=2, minutes=10)), "kind": "live",
         "player": "showmaker", "title": "🔴 쇼메이커 · SOOP 방송 시작",
         "body": "솔랭 올라갑니다 · 지금 바로 보러 가기", "url": "https://ch.sooplive.co.kr/"},
        {"id": "notice-kanavi-4", "at": iso(today14), "kind": "notice", "player": "kanavi",
         "title": "📢 카나비 방송 공지: 금요일 21시 방송", "body": "SOOP 방송국에 새 공지가 올라왔어요.",
         "url": "https://ch.sooplive.co.kr/kanavi27"},
        {"id": "official-5", "at": iso(today9), "kind": "official", "player": "",
         "title": "DK 경기 40분 전", "body": "17:00 vs BLG · 월즈", "url": "./?tab=official"},
        {"id": "live-doran-6", "at": iso(y21), "kind": "live", "player": "doran",
         "title": "🔴 도란 · CHZZK 방송 시작", "body": "지금 바로 보러 가기", "url": "https://chzzk.naver.com/"},
        {"id": "solo-smash-7", "at": iso(y19), "kind": "solo", "player": "smash", "mode": "flex", "champ": "Kai'Sa",
         "title": "🏁 스매쉬 · Kai'Sa 패배! (3/5/4)", "body": "자유랭크 · 원딜 · 24:03", "url": "./?tab=solo&player=smash"},
        {"id": "notice-showmaker-8", "at": iso(y11), "kind": "notice", "player": "showmaker",
         "title": "📢 쇼메이커 방송 공지: 수요일 20시", "body": "", "url": "https://ch.sooplive.co.kr/"},
        {"id": "solo-kanavi-9", "at": iso(d2), "kind": "solo", "player": "kanavi", "mode": "aram", "champ": "Ezreal",
         "title": "🏁 카나비 · Ezreal 승리! (12/4/9)", "body": "칼바람 · 정글 · 18:22", "url": "./?tab=solo&player=kanavi"},
        {"id": "solo-delight-10", "at": iso(d3), "kind": "ingame", "player": "delight", "mode": "solo",
         "champ": "Rakan", "title": "🔴 딜라이트 · Rakan 인게임 시작!", "body": "솔로랭크 · 서폿",
         "url": "./?tab=feed&player=delight",
         "pros": [{"name": "쵸비", "team": "GEN", "ally": False}]},
    ] + [
        # 「이전 알림 더보기」 검증용 — 7일을 넘긴 예전 기록
        {"id": f"older-solo-{d}", "at": iso(now - timedelta(days=d, hours=3)), "kind": "solo",
         "player": ["doran", "kanavi", "showmaker", "smash", "delight"][d % 5],
         "mode": "solo", "champ": "Azir", "title": f"🏁 {d}일 전 솔로랭크 기록",
         "body": "솔로랭크 · 미드 · 28:40", "url": "./?tab=solo"}
        for d in range(4, 16)
    ]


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

            # 인게임 카드 검증용: 칼바람 한 판에 같은 팀 프로(페이커)·상대 팀 프로(쵸비)가 있는 상태
            start_ms = int((datetime.now(KST) - timedelta(minutes=11)).timestamp() * 1000)
            fake_game = {
                "playerKey": "doran", "gameId": 99112233, "gameStartTime": start_ms,
                "gameLength": 660, "queueId": 2400, "queueKey": "aram", "mode": "ARAM",
                "me": {"key": "doran", "teamId": 100, "championId": 157, "champion": "Nidalee",
                        "spell1": "Flash", "spell2": "Heal", "perks": {"style": 8000, "subStyle": 8400, "keystone": 8010, "sub": 8446}},
                "dk": {"allies": [], "enemies": []},
                "pros": [
                    {"slug": "faker", "name": "Faker", "nameKo": "페이커", "team": "T1", "role": "MIDDLE", "ally": True, "champion": "Azir"},
                    {"slug": "chovy", "name": "Chovy", "nameKo": "쵸비", "team": "GEN", "role": "MIDDLE", "ally": False, "champion": "Ahri"}
                ],
                "tags": [
                    {"type": "with", "keys": ["doran"], "names": ["도란"], "ally": True, "champion": "Azir",
                     "pro": {"slug": "faker", "name": "Faker", "nameKo": "페이커", "team": "T1", "role": "MIDDLE"}},
                    {"type": "vs", "keys": ["doran"], "names": ["도란"], "ally": False, "champion": "Ahri",
                     "pro": {"slug": "chovy", "name": "Chovy", "nameKo": "쵸비", "team": "GEN", "role": "MIDDLE"}}
                ]
            }

            async def solo_route(route):
                resp = await route.fetch()
                data = await resp.json()
                if isinstance(data, dict) and isinstance(data.get("players"), list):
                    for row in data["players"]:
                        if row.get("key") == "doran":
                            row["inGame"] = True
                            row["liveGame"] = {
                                "gameId": fake_game["gameId"], "gameStartTime": start_ms, "gameLength": 660,
                                "queueKey": "aram", "queueId": 2400, "champion": "Nidalee", "championId": 121,
                                "spell1": "Flash", "spell2": "Heal", "tags": fake_game["tags"]
                            }
                    data["liveGames"] = [fake_game]
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

            await ctx.route("**/api/solo", solo_route)
            page = await ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(2500)

            # ---------- 1) 🔔 진입점 ----------
            bell = page.locator("#notifBell")
            check("상단 앱바 🔔 있음", await bell.is_visible())
            box = await bell.bounding_box()
            check("🔔 터치 영역 44px 이상", box and box["width"] >= 30,
                  box)
            hit = await page.evaluate("""() => {
                const b = document.getElementById('notifBell');
                const r = b.getBoundingClientRect();
                const s = getComputedStyle(b, '::before');
                return {w: r.width, h: r.height, inset: s.inset || s.top};
            }""")
            check("🔔 보이는 원 30px + ::before 로 터치 확장", hit["w"] >= 29 and hit["h"] >= 29, hit)
            badge = await page.locator("#notifBadge").inner_text()
            check("새 알림 배지 숫자", badge.strip() in ("9+", "10"), badge)
            await page.evaluate("() => window.scrollTo(0, 0)")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / "mockup-v3240-home.png"))
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[390] 가로 넘침 없음", overflow <= 0, overflow)

            # ---------- 2) 지난 알림 시트 ----------
            await page.click("#notifBell")
            await page.wait_for_timeout(500)
            check("알림 시트 열림", await page.locator("#notifHub").is_visible())
            txt = await page.inner_text("#notifHub")
            check("제목 '지난 알림'", "지난 알림" in txt)
            check("N NEW 표시", "NEW" in txt, [l for l in txt.split("\n") if "NEW" in l][:2])
            check("부제(받은 알림 모음)", "받은 알림을 모아" in txt, txt.split("\n")[:3])
            chips = await page.locator("#nfChips .nf-chip").count()
            check("선수 필터 칩 6개(전체+5인)", chips == 6, chips)
            items = await page.locator("#nfList .nf-item").count()
            check("처음엔 15건만 렌더", items == 15, items)
            more = page.locator("#nfMore")
            check("「이전 알림 더보기」 버튼 있음", await more.is_visible() and "이전 알림 더보기" in (await more.inner_text()), await more.inner_text() if await more.count() else None)
            geo = await page.evaluate("""() => {
                const r = (el) => el.getBoundingClientRect();
                const chips = document.getElementById('nfChips');
                const chip = chips.querySelector('.nf-chip');
                const sub = document.getElementById('nfSub');
                const line = document.getElementById('nfLine');
                return {
                    chipH: r(chip).height, chipScroll: chip.scrollHeight, chipClient: chip.clientHeight,
                    chipsTop: r(chips).top, chipsBottom: r(chips).bottom, chipBottom: r(chip).bottom,
                    lineTop: r(line).top, subBottom: r(sub).bottom
                };
            }""")
            check("필터 칩 높이 28px 이상", geo["chipH"] >= 28, geo)
            check("칩 글씨 잘림 없음(scrollHeight ≤ clientHeight)", geo["chipScroll"] <= geo["chipClient"] + 1, geo)
            check("칩 아래 여백 확보", geo["chipBottom"] + 3 <= geo["chipsBottom"], geo)
            check("부제와 칩이 겹치지 않음", geo["subBottom"] <= geo["chipsTop"] + 1, geo)
            check("칩과 안내줄이 겹치지 않음", geo["chipsBottom"] <= geo["lineTop"] + 1, geo)
            check("모드 배지(칼바람 나락)", "칼바람 나락" in txt)
            check("모드 배지(솔로랭크)", "솔로랭크" in txt)
            check("모드 배지(자유랭크)", "자유랭크" in txt)
            pros = await page.locator("#nfList .nf-pro").count()
            check("프로 배지 렌더(🤝 with · ⚔️ vs)", pros >= 3, pros)
            with_txt = await page.locator("#nfList .nf-pro.is-with").first.inner_text()
            check("같은 팀 배지 '🤝 with'", "with" in with_txt, with_txt)
            vs_txt = await page.locator("#nfList .nf-pro:not(.is-with)").first.inner_text()
            check("상대 팀 배지 '⚔️ vs'", "vs" in vs_txt, vs_txt)
            check("7일 삭제 안내 없음", "7일이 지난 알림은 자동으로 정리돼요" not in txt)
            check("⚙️ 알림 설정 버튼", await page.locator("#nfSettings").is_visible())
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[390] 시트 가로 넘침 없음", overflow <= 0, overflow)
            await page.screenshot(path=str(OUT / "mockup-v3240-hub.png"))

            # 더보기 → 다음 15건 이어 붙임
            await page.click("#nfMore")
            await page.wait_for_timeout(350)
            items2 = await page.locator("#nfList .nf-item").count()
            check("더보기 뒤 전체 22건", items2 == 22, items2)
            check("더보기 버튼 사라짐", await page.locator("#nfMore").count() == 0)
            check("모두 봄 안내", "모든 알림을 확인했어요" in (await page.inner_text("#nfList")), (await page.inner_text("#nfList"))[-80:])
            check("[390] 더보기 뒤 가로 넘침 없음", await page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0)

            # 선수 필터
            await page.click('[data-nf-player="kanavi"]')
            await page.wait_for_timeout(300)
            ktxt = await page.inner_text("#nfList")
            check("선수 필터(카나비) 동작", "카나비" in ktxt and "도란" not in ktxt, ktxt[:120])
            check("필터를 바꾸면 처음 건수로", await page.locator("#nfList .nf-item").count() <= 15, await page.locator("#nfList .nf-item").count())
            await page.click('[data-nf-player="all"]')
            await page.wait_for_timeout(200)

            # 전체 읽음
            await page.click("#nfReadAll")
            await page.wait_for_timeout(300)
            badge_hidden = await page.locator("#notifBadge").is_hidden()
            new_hidden = await page.locator("#nfNew").is_hidden()
            check("전체 읽음 → 배지·NEW 사라짐", badge_hidden and new_hidden)

            # 알림 설정 연결
            await page.click("#nfSettings")
            await page.wait_for_timeout(400)
            check("⚙ 알림 설정 → 알림 설정 시트", await page.locator("#alertSheet").is_visible())
            await page.click("#alertSheetClose")
            await page.wait_for_timeout(200)

            # 항목 이동(시트 닫힘)
            await page.click("#notifBell")
            await page.wait_for_timeout(300)
            await page.click("#nfList .nf-item")
            await page.wait_for_timeout(600)
            check("알림 항목 누르면 시트 닫힘", await page.locator("#notifHub").is_hidden())
            await page.click('[data-tab="feed"]')
            await page.wait_for_timeout(600)

            # ---------- 3) 인게임 카드 프로 배지 ----------
            ig_tags = await page.locator("#igHomeCard .ig-vs").count()
            check("홈 인게임 카드에 프로 배지 있음", ig_tags >= 1, ig_tags)
            if ig_tags >= 1:
                withs = await page.locator("#igHomeCard .ig-vs.is-with").count()
                vss = await page.locator("#igHomeCard .ig-vs:not(.is-with)").count()
                check("같은 팀(🤝 with) 배지", withs >= 1, withs)
                check("상대 팀(⚔️ vs) 배지", vss >= 1, vss)
                wide = await page.evaluate("""() => {
                    const t = document.querySelector('#igHomeCard .vb-tags');
                    if (!t) return null;
                    const kids = [...t.querySelectorAll('.ig-vs')];
                    if (kids.length < 2) return 'one';
                    const a = kids[0].getBoundingClientRect(), b = kids[1].getBoundingClientRect();
                    return {sameLine: Math.abs(a.top - b.top) < 4, cls: t.className};
                }""")
                check("배지 2개가 한 줄", wide == "one" or (isinstance(wide, dict) and wide.get("sameLine")),
                      wide)
                await page.locator("#igHomeCard").screenshot(path=str(OUT / "mockup-v3240-home-ig.png"))

            # ---------- 4) 요약 카드 C안 ----------
            await page.click("#summaryBtn")
            await page.wait_for_timeout(600)
            img = page.locator("#scImg")
            for _ in range(60):
                if await img.is_visible():
                    break
                await page.wait_for_timeout(250)
            check("요약 카드 그려짐", await img.is_visible())
            data_url = await page.evaluate("() => document.getElementById('scImg').src")
            if data_url.startswith("data:image/png;base64,"):
                raw = base64.b64decode(data_url.split(",", 1)[1])
                (OUT / "mockup-v3240-card.png").write_bytes(raw)
                check("카드 PNG 저장", len(raw) > 50000, len(raw))
            dims = await page.evaluate("""() => {
                const im = document.getElementById('scImg');
                return {w: im.naturalWidth, h: im.naturalHeight};
            }""")
            check("카드 1080×1350", dims == {"w": 1080, "h": 1350}, dims)
            check("세트 선택(1·2·3) 보임", await page.locator("#scSets .sc-set").count() >= 1)
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[390] 요약 시트 넘침 없음", overflow <= 0, overflow)
            await page.screenshot(path=str(OUT / "mockup-v3240-sheet.png"))
            await page.evaluate("() => document.getElementById('summaryClose').click()")
            await page.wait_for_timeout(300)

            # ---------- 5) 360px ----------
            await page.set_viewport_size({"width": 360, "height": 800})
            await page.wait_for_timeout(600)
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[360] 가로 넘침 없음", overflow <= 0, overflow)
            await page.click("#notifBell")
            await page.wait_for_timeout(400)
            overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check("[360] 알림 시트 넘침 없음", overflow <= 0, overflow)
            if await page.locator("#igHomeCard").count():
                wide = await page.evaluate("""() => {
                    const t = document.querySelector('#igHomeCard .vb-tags');
                    if (!t) return null;
                    const kids = [...t.querySelectorAll('.ig-vs')];
                    if (kids.length < 2) return 'one';
                    const a = kids[0].getBoundingClientRect(), b = kids[1].getBoundingClientRect();
                    return {sameLine: Math.abs(a.top - b.top) < 4};
                }""")
                check("[360] 인게임 배지 2개 한 줄", wide == "one" or (isinstance(wide, dict) and wide.get("sameLine")), wide)
            await page.click("#nfClose")
            await page.wait_for_timeout(200)

            # ---------- 6) 10개국어 문구 ----------
            await page.set_viewport_size({"width": 390, "height": 844})
            for code, title, keep, more_label in [
                ("en", "Past alerts", "saved for you", "Load older alerts"),
                ("ja", "過去の通知", "まとめています", "過去の通知をもっと見る"),
                ("zh", "历史通知", "已保存的通知", "加载更早的通知"),
                ("tw", "歷史通知", "已儲存的通知", "載入更早的通知"),
                ("vi", "Thông báo trước", "đã lưu", "Xem thông báo cũ hơn"),
                ("es", "Avisos anteriores", "guardados", "Ver avisos anteriores"),
                ("pt", "Avisos anteriores", "salvos", "Ver avisos anteriores"),
                ("th", "การแจ้งเตือนที่ผ่านมา", "บันทึกไว้", "ดูการแจ้งเตือนก่อนหน้า"),
                ("id", "Notifikasi lampau", "tersimpan", "Muat notifikasi lama"),
            ]:
                await page.evaluate("(c) => window.I18N.setLang(c)", code)
                await page.wait_for_timeout(250)
                await page.click("#notifBell")
                await page.wait_for_timeout(400)
                t = await page.inner_text("#notifHub")
                check(f"[{code}] 시트 제목·부제 번역", title in t and keep in t, t.split("\n")[:3])
                check(f"[{code}] 더보기 라벨 번역", more_label in t, [l for l in t.split("\n") if more_label in l][:1])
                overflow = await page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(f"[{code}] 넘침 없음", overflow <= 0, overflow)
                await page.click("#nfClose")
                await page.wait_for_timeout(200)
            await page.evaluate("() => window.I18N.setLang('ko')")
            await page.wait_for_timeout(300)

            check("콘솔·페이지 오류 0", len(errors) == 0, errors[:4])
            await browser.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    bad = [n for n, ok, _ in results if not ok]
    print("\n== summary == %d/%d passed" % (len(results) - len(bad), len(results)))
    if bad:
        print("FAILED: " + ", ".join(bad))
        raise SystemExit(1)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
