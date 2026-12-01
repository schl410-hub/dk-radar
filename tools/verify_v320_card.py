"""v3.22.0 인게임 카드 검증 — vs 프로 배지 · 📸 이미지 저장 / 𝕏 바로 올리기 · 경기로그 이동.

    cd work/dk-radar
    DK_INGAME_FAKE=1 DK_ALLOW_MEMORY_STORE=1 DK_LIVE_FAKE=1 PORT=8771 node tools/dev_server.js &
    python3 tools/verify_v320_card.py

  (Node 가 없는 환경에서는 python3 tools/mock_server.py 8771 로 같은 화면을 띄웁니다.)

- v3.20.0 에서 뺐던 '📸 이미지 저장 / 𝕏 X 바로 올리기' 가 v3.22.0 에서 카드 하단에 다시 들어왔습니다.
  경기가 끝나면 카드 전체와 함께 사라지는 자리입니다.
- 이미지 저장은 1080×1350 PNG 한 장을 내려받고, X 버튼은 공유 시트(없으면 저장 + X 글쓰기 창)로 갑니다.
- '지금 판 10인 보기 →' 는 홈에서 펼치지 않고 경기로그 탭의 그 선수 '지금 인게임' 섹션으로 이동합니다.
- 챔피언명·알약은 히어로 하단(어두운 그라데이션)에 있어 챔피언 얼굴을 가리지 않습니다.
- 스크린샷: work/dk-radar/shots/v322-card.png
"""
import asyncio
import pathlib
import sys

from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8771/index.html"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots"
OUT.mkdir(exist_ok=True)

pass_n = 0
fails = []


def check(name, ok, detail=""):
    global pass_n
    if ok:
        pass_n += 1
        print("PASS " + name + (" :: " + str(detail) if detail else ""))
    else:
        fails.append(name)
        print("FAIL " + name + (" :: " + str(detail) if detail else ""))


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", accept_downloads=True)
        await ctx.add_init_script("""
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          localStorage.setItem('dk.signal.votePop.hide', t);
          localStorage.setItem('dk.signal.supPop.hide', t);
          localStorage.setItem('dk.signal.lang', 'ko');
          window.__dl = [];
          window.addEventListener('download', function (e) { window.__dl.push('event'); });
        """)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)))
        page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        page.on("download", lambda d: errors.append("download:" + d.suggested_filename))
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(3000)

        card = page.locator("#igHomeCard")
        check("홈 인게임 카드 표시", await card.is_visible())
        check("페이지 로드만으로는 다운로드 없음", len([e for e in errors if e.startswith("download")]) == 0)

        # 1) vs 프로 배지 — 이번 판에 만난 다른 팀 프로만
        real_vs = card.locator(".vb-stack .ig-vs[data-pro]")
        vs = await real_vs.all_inner_texts()
        check("vs 프로 배지 1개(여러 명이면 +N)", await real_vs.count() == 1 and "vs" in vs[0].lower(), vs)
        check("상대 팀 코드 포함", bool(vs) and "(" in vs[0] and ")" in vs[0], vs)
        check("배지가 히어로 안에 있음", await card.locator(".vb-hero .vb-stack .ig-vs[data-pro]").count() == 1)
        more = await card.locator(".vb-stack .ig-vs.is-more").all_inner_texts()
        check("남은 프로는 +N", more == ["+1"] or more == [], more)

        # 2) 하단 글자 정돈 — 챔피언명·알약·선수·티어가 모두 아래쪽
        hero = await card.locator(".vb-hero").bounding_box()
        stack = await card.locator(".vb-stack").bounding_box()
        champ_box = await card.locator(".vb-stack .vb-champ").bounding_box()
        check("챔피언명이 히어로 아래 절반", champ_box and hero and champ_box["y"] > hero["y"] + hero["height"] * 0.55,
              f"champ {champ_box and champ_box['y']} hero {hero and (hero['y'], hero['height'])}")
        check("알약(포지션·모드) 하단 배치", await card.locator(".vb-stack .vb-tags i").count() == 2)
        check("DK 선수 · 티어 하단 배치", await card.locator(".vb-stack .vb-center .vb-id").count() == 1
              and await card.locator(".vb-stack .vb-tier").count() == 1)
        check("상단에는 LIVE·시작만", await card.locator(".vb-top .vb-live").count() == 1
              and await card.locator(".vb-top .vb-start").count() == 1)
        # 좌하 스펠 · 우하 룬과 겹치지 않는지 (좌우로 비켜 있는지)
        cl = await page.evaluate("""() => {
          const h = document.querySelector('.vb-hero').getBoundingClientRect();
          const s = document.querySelector('.vb-stack').getBoundingClientRect();
          const a = document.querySelectorAll('.vb-hero .vb-cl')[0].getBoundingClientRect();
          const b = document.querySelectorAll('.vb-hero .vb-cl')[1].getBoundingClientRect();
          return [h.left, h.width, s.left, s.right, a.right, b.left];
        }""")
        check("스펠·룬과 겹치지 않음", cl[2] >= cl[4] - 1 and cl[3] <= cl[5] + 1, cl)

        # 3) 액션 두 개
        acts = await card.locator(".ig-acts .ig-act").all_inner_texts()
        check("이미지 저장 · 바로 올리기 버튼", len(acts) == 2 and "이미지 저장" in acts[0] and "바로 올리기" in acts[1], acts)
        check("X 로고 아이콘", await card.locator(".ig-act.is-x svg").count() == 1)
        check("카메라 아이콘", await card.locator(".ig-act:not(.is-x) svg").count() == 1)

        # 4) 10인 보기 → 경기로그 이동 (홈에서 펼치지 않음)
        ten = await card.locator(".vb-ten").inner_text()
        check("10인 보기 버튼에 경기로그 →", "10인 보기" in ten and "경기로그" in ten and "→" in ten, ten)
        await page.evaluate("() => window.scrollTo(0, 0)")
        await page.wait_for_timeout(250)
        await card.locator(".vb-ten").click()
        await page.wait_for_timeout(1300)
        check("경기로그 탭 활성", "경기로그" in (await page.locator(".tab.is-active").inner_text()))
        check("인게임 시트가 아니라 경기로그 섹션", await page.locator("#logIgCard").is_visible()
              and not await page.locator("#lgModal").is_visible())
        await page.locator('.tab[data-tab="feed"]').click()
        await page.wait_for_timeout(600)
        card = page.locator("#igHomeCard")

        # 5) 이미지 저장 → 1080×1350 PNG
        async with page.expect_download(timeout=30000) as dl_info:
            await card.locator("[data-ig-save]").click()
        dl = await dl_info.value
        name = dl.suggested_filename
        path = ROOT / "shots" / "v322-save.png"
        await dl.save_as(str(path))
        raw = path.read_bytes()[:33]
        size = [int.from_bytes(raw[16:20], "big"), int.from_bytes(raw[20:24], "big")] if raw[:8] == b"\x89PNG\r\n\x1a\n" else [0, 0]
        check("저장 파일 이름", name.startswith("dk-signal-ingame-doran"), name)
        check("PNG 1080×1350", size == [1080, 1350], size)
        check("저장 토스트", "저장했어요" in (await page.evaluate("() => { const e=document.getElementById('appToast'); return e ? e.textContent : ''; }")))
        path.unlink(missing_ok=True)

        # 6) 접기/펼치기 유지
        await card.locator(".ig-head").click()
        await page.wait_for_timeout(350)
        check("헤더 클릭 → 접힘", await card.locator(".ig-body").is_hidden())
        check("접힘 상태에서도 액션 숨김", await card.locator(".ig-acts").is_hidden())
        await card.locator(".ig-head").click()
        await page.wait_for_timeout(300)

        # 7) 선수 전환 — 카나비 판에는 다른 vs 배지
        if await card.locator('.ig-chip[data-ig-who="kanavi"]').count():
            await card.locator('.ig-chip[data-ig-who="kanavi"]').click()
            await page.wait_for_timeout(500)
            vs2 = await card.locator(".vb-stack .ig-vs[data-pro]").all_inner_texts()
            check("카나비 판에서도 vs 배지", len(vs2) == 1 and "vs" in vs2[0].lower(), vs2)
            await card.locator('.ig-chip[data-ig-who="doran"]').click()
            await page.wait_for_timeout(400)

        await card.screenshot(path=str(OUT / "v322-card.png"))

        real_errors = [e for e in errors if "favicon" not in e.lower() and not e.startswith("download:")]
        check("페이지 오류 0", len(real_errors) == 0, real_errors[:3])
        await browser.close()


asyncio.run(main())
print()
if fails:
    print("FAILED: " + ", ".join(fails))
    sys.exit(1)
print(f"ALL PASS ({pass_n})")
