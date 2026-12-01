"""v3.20.0 로컬 검증 — 홈 인게임 카드(VS 패널 없음 · 펼침·접힘·선수 전환) + 선수별 알림 시트 + 콘솔 오류.

    cd work/dk-radar
    DK_INGAME_FAKE=1 DK_ALLOW_MEMORY_STORE=1 DK_LIVE_FAKE=1 PORT=8771 node tools/dev_server.js &
    python3 tools/verify_v320.py

- 390×844 모바일에서 홈 인게임 카드가 MY PICK 바로 아래에 뜨는지, VS 패널 없이 스플래시·10인 버튼만 남았는지,
  여러 명 인게임일 때 칩 전환이 되는지, 알림 설정 시트에 선수별 '방송 · 솔랭' 두 스위치가 있는지 봅니다.
- 스크린샷: work/dk-radar/shots/v320-*.png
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
        ctx = await browser.new_context(viewport={"width": 390, "height": 844},
                                        device_scale_factor=2, locale="ko-KR")
        # 첫 화면 투표·서포트 팝업이 검증을 가리지 않게 '오늘 하루 보지 않기'로 시작합니다.
        await ctx.add_init_script("""
          try {
            var d = new Date();
            var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
            localStorage.setItem('dk.signal.votePop.hide', t);
            localStorage.setItem('dk.signal.supPop.hide', t);
          } catch (e) {}
        """)
        page = await ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(2500)

        # 1) 카드 표시
        card = page.locator("#igHomeCard")
        visible = await card.is_visible()
        check("홈 인게임 카드 표시", visible)
        if not visible:
            await browser.close()
            return

        box = await card.bounding_box()
        pick = await page.locator("#pickBanner").bounding_box()
        board = await page.locator(".hm-block-board").bounding_box()
        check("MY PICK 바로 아래에 위치", box and pick and board and box["y"] >= pick["y"] + pick["height"] - 2 and box["y"] < board["y"],
              f"pick {pick} card {box} board {board}")

        title = await card.locator(".ig-head .hc-title").inner_text()
        sub = await card.locator(".ig-head .hs-sub").inner_text()
        check("헤더 제목", "인게임 중" in title and "도란" in title, title)
        check("헤더 부제(모드·포지션·챔피언)", "솔랭" in sub and "탑" in sub and "야스오" in sub, sub)

        # 2) 히어로: 스플래시 · 상단 챔피언명 · LIVE · 시작 · 좌 스펠/우 룬 · 가운데 선수/티어
        hero_img = card.locator(".vb-hero .vb-art")
        src = await hero_img.get_attribute("src")
        natural = await page.evaluate("() => { const i = document.querySelector('.vb-hero .vb-art'); return i ? i.naturalWidth : 0; }")
        check("스플래시 로드", "/cdn/img/champion/splash/Yasuo_0.jpg" in (src or "") and natural > 0, f"{src} nw={natural}")
        hero_box = await card.locator(".vb-hero").bounding_box()
        ratio = round(hero_box["width"] / hero_box["height"], 3) if hero_box else 0
        check("히어로 1.05~1.2 비율(약 300px)", hero_box and 1.05 <= ratio <= 1.2 and hero_box["height"] >= 280,
              f"{hero_box['width'] if hero_box else 0}x{hero_box['height'] if hero_box else 0} ratio={ratio}")
        champ_txt = await card.locator(".vb-head .vb-champ").inner_text()
        check("상단 중앙 챔피언명", "야스오" in champ_txt, champ_txt)
        head_box = await card.locator(".vb-head").bounding_box()
        check("챔피언명 가운데 정렬", head_box and abs((head_box["x"] + head_box["width"] / 2) - (hero_box["x"] + hero_box["width"] / 2)) < 2,
              head_box)
        recent_txt = await card.locator(".vb-recent").inner_text()
        check("실제 집계 부제(최근 N판)", "최근" in recent_txt and "판" in recent_txt and "승" in recent_txt, recent_txt)
        live_txt = await card.locator(".vb-live").inner_text()
        check("LIVE 경과시간", "LIVE" in live_txt and ":" in live_txt, live_txt)
        start_txt = await card.locator(".vb-start").inner_text()
        check("시작 시각", "시작" in start_txt, start_txt)
        icons = await card.locator(".vb-hero .vb-ico").count()
        check("스펠 2 + 룬 2 아이콘", icons == 4, icons)
        spells = await page.evaluate("() => { const h = document.querySelector('.vb-hero').getBoundingClientRect(); const a = document.querySelectorAll('.vb-hero .vb-cl')[0].getBoundingClientRect(); const b = document.querySelectorAll('.vb-hero .vb-cl')[1].getBoundingClientRect(); return [h.left, h.right, h.left + h.width / 2, a.left, a.right, b.left, b.right]; }")
        check("스펠 좌측 · 룬 우측", spells[3] < spells[2] and spells[6] > spells[2], spells)
        check("포지션 아이콘", await card.locator(".vb-center .vb-pos svg").count() == 1)
        check("DK 로고 + 선수명", await card.locator(".vb-center .vb-id .vb-dk").count() == 1 and "도란" in await card.locator(".vb-center .vb-id").inner_text(),
              await card.locator(".vb-center .vb-id").inner_text())
        check("티어 엠블럼", await card.locator(".vb-tier .vb-emb").count() == 1)
        tier_txt = await card.locator(".vb-tier").inner_text()
        check("티어·LP·승률", "LP" in tier_txt and "%" in tier_txt, tier_txt)

        # 3) VS 대결 패널이 사라졌는지 (아군/적군 패널 · VS 배지 · 맞라인 안내)
        check("VS 패널 없음(.vb-vs)", await card.locator(".vb-vs").count() == 0)
        check("아군·적군 패널 없음(.vb-side)", await card.locator(".vb-side").count() == 0)
        check("VS 배지 없음(.vb-badge)", await card.locator(".vb-badge").count() == 0)
        body_txt = (await card.inner_text()).replace("\n", " / ")
        check("카드 안 'VS'·'맞대결' 문구 없음", "VS" not in body_txt and "맞대결" not in body_txt, body_txt)
        check("맞라인 안내 문구 없음", "맞라인" not in body_txt)

        # 4) 메타 · 액션은 이번 배포에서 제외(이미지 저장·X 공유 버튼 없음) · 10인 보기 유지
        meta = await card.locator(".vb-meta").inner_text()
        check("메타(DK N명 · 만난 프로 N명)", "DK 3명" in meta and "만난 프로 3명" in meta, meta)
        check("저장·X 버튼 없음", await card.locator("[data-ig-save], [data-ig-x], .vb-actions, .vb-share-note").count() == 0)
        check("공유 안내 줄 없음", "공유 시트" not in (await card.inner_text()))
        ten = await card.locator(".vb-ten").inner_text()
        check("10인 보기 버튼", "10인 보기" in ten, ten)

        await page.screenshot(path=str(OUT / "v320-home-expanded.png"), full_page=False)
        await card.screenshot(path=str(OUT / "v320-card-expanded.png"))

        # 5) 접기 / 펼치기 + localStorage
        await card.locator(".ig-head").click()
        await page.wait_for_timeout(350)
        body_hidden = await card.locator(".ig-body").is_hidden()
        fold_txt = await card.locator(".ig-fold").inner_text()
        stored = await page.evaluate("() => localStorage.getItem('dk.signal.igFold')")
        check("헤더 클릭 → 접힘", body_hidden and stored == "1", f"hidden={body_hidden} stored={stored} label={fold_txt}")
        check("접힘 라벨 '펼치기'", "펼치기" in fold_txt, fold_txt)
        await card.screenshot(path=str(OUT / "v320-card-collapsed.png"))

        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(2000)
        card = page.locator("#igHomeCard")
        check("새로고침해도 접힘 유지", await card.locator(".ig-body").is_hidden())
        await card.locator(".ig-head").click()
        await page.wait_for_timeout(350)
        check("다시 펼침", await card.locator(".ig-body").is_visible())

        # 6) 여러 명 인게임 → 선수 전환 (카나비 = 적군 정글 프로와 맞라인)
        chips = await card.locator(".ig-chip").count()
        check("선수 전환 칩 2개", chips == 2, chips)
        await card.locator('.ig-chip[data-ig-who="kanavi"]').click()
        await page.wait_for_timeout(400)
        title2 = await card.locator(".ig-head .hc-title").inner_text()
        sub2 = await card.locator(".ig-head .hs-sub").inner_text()
        check("카나비로 전환", "카나비" in title2, title2)
        check("카나비 부제(정글·리신)", "정글" in sub2 and ("리신" in sub2 or "리 신" in sub2), sub2)
        check("부제에 vs 없음", "vs" not in sub2.lower(), sub2)
        check("전환해도 VS 패널 없음", await card.locator(".vb-vs").count() == 0)
        await card.screenshot(path=str(OUT / "v320-card-kanavi.png"))

        # 7) 10인 보기 → 인게임 시트
        await card.locator(".vb-ten").click()
        await page.wait_for_timeout(400)
        modal = page.locator("#lgModal")
        check("10인 보기 → 인게임 시트", await modal.is_visible())
        if await modal.is_visible():
            await page.locator("#lgClose").click()
            await page.wait_for_timeout(250)

        # 8) 알림 설정 시트: 선수별 방송 · 솔랭 두 스위치
        await page.evaluate("() => { const c = document.querySelector('#alertSheet'); if (c) c.hidden = false; }")
        await page.wait_for_timeout(300)
        rows = await page.locator("#soloNotifyList .nr").count()
        push_sw = await page.locator("#soloNotifyList [data-push-toggle]").count()
        card_sw = await page.locator("#soloNotifyList [data-card-toggle]").count()
        check("알림 시트 5행", rows == 5, rows)
        check("선수별 푸시 스위치 5개", push_sw == 5, push_sw)
        check("선수별 홈 카드 스위치 5개", card_sw == 5, card_sw)
        head = await page.locator("#alertSheet .ng-head").inner_text()
        check("'선수별 알림 & 홈 카드' 머리글", "선수별 알림" in head and "홈 카드" in head, head)
        labels = await page.locator("#soloNotifyList .nr:nth-child(1) .nr-sw i").all_inner_texts()
        check("🔔 푸시 / 🃏 홈 카드 라벨", any("푸시" in x for x in labels) and any("홈 카드" in x for x in labels), labels)
        check("설정 시트에 'VS 카드' 없음", not any("VS 카드" in x for x in labels) and "VS 카드" not in head, labels)
        await page.screenshot(path=str(OUT / "v320-notify-sheet.png"))

        # 푸시 스위치를 끄면 서버로 보낼 목록(solo·show)에서 빠지고, 홈 카드 스위치와는 따로 움직입니다.
        await page.locator('#soloNotifyList [data-push-toggle="kanavi"]').click()
        await page.wait_for_timeout(250)
        stored_push = await page.evaluate("() => localStorage.getItem('dk.signal.push.kanavi')")
        stored_card = await page.evaluate("() => localStorage.getItem('dk.signal.igCard.kanavi')")
        check("카나비 푸시 끄기 저장", stored_push == "0", stored_push)
        check("푸시를 꺼도 홈 카드 설정은 그대로", stored_card is None, stored_card)

        # 9) 10개국어: 번역 키가 그대로 새지 않고 가로 넘침이 없는지
        for code in ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
            await page.evaluate("(c) => localStorage.setItem('dk.signal.lang', c)", code)
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(1500)
            txt = await page.locator("#igHomeCard").inner_text()
            overflow = await page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            await page.locator("#alertSheet").evaluate("e => e.hidden = false")
            await page.wait_for_timeout(200)
            sheet = await page.locator("#soloNotifyList").inner_text()
            await page.locator("#alertSheet").evaluate("e => { e.hidden = true; }")
            leak = [w for w in ("ig.", "notify.", "{name}", "{time}") if w in txt or w in sheet]
            check(f"{code}: 키 노출·가로넘침 없음", not leak and overflow <= 0, f"leak={leak} overflow={overflow}")
        await page.evaluate("() => localStorage.setItem('dk.signal.lang','en')")
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(1800)
        card = page.locator("#igHomeCard")
        en_title = await card.locator(".ig-head .hc-title").inner_text()
        check("EN 제목", "In game" in en_title, en_title)
        await card.screenshot(path=str(OUT / "v320-card-en.png"))

        # 10) 홈 카드 표시를 모두 끄면 카드가 사라지고, 한 명만 켜면 그 선수만 뜨는지
        await page.evaluate("() => localStorage.setItem('dk.signal.lang','ko')")
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(1800)
        await page.locator("#alertSheet").evaluate("e => e.hidden = false")
        await page.wait_for_timeout(250)
        for key in ["doran", "kanavi"]:
            await page.locator(f'#soloNotifyList [data-card-toggle="{key}"]').click()
            await page.wait_for_timeout(150)
        await page.locator("#alertSheet").evaluate("e => { e.hidden = true; }")
        await page.wait_for_timeout(300)
        check("홈 카드 전부 끄면 카드 숨김", await page.locator("#igHomeCard").is_hidden())
        await page.locator("#alertSheet").evaluate("e => e.hidden = false")
        await page.wait_for_timeout(200)
        await page.locator('#soloNotifyList [data-card-toggle="kanavi"]').click()
        await page.locator("#alertSheet").evaluate("e => { e.hidden = true; }")
        await page.wait_for_timeout(400)
        card = page.locator("#igHomeCard")
        check("한 명만 켜면 그 선수 카드만 표시", (not await card.is_hidden()) and "카나비" in await card.locator(".ig-head .hc-title").inner_text(),
              await card.locator(".ig-head .hc-title").inner_text() if not await card.is_hidden() else "hidden")
        chips = await card.locator(".ig-chip").count()
        check("카드 전환 칩도 켜 둔 선수만", chips == 0, chips)   # 카나비 한 명만 → 칩 없음

        # 콘솔 오류
        real_errors = [e for e in errors if "favicon" not in e.lower()]
        check("콘솔 오류 0", len(real_errors) == 0, real_errors[:3])

        await browser.close()


asyncio.run(main())
print()
if fails:
    print("FAILED: " + ", ".join(fails))
    sys.exit(1)
print(f"ALL PASS ({pass_n})")
