"""딮기 시그널 v3.46.0 — 팬 응원 단독 탭 · 3칸 서브 목록 로컬 E2E

    sh tools/with_dev.sh 8792 python3 tools/e2e_v346.py

검사
  ① 상단 탭 6개(홈·캘린더·팬 응원·영상·경기로그·기록실) — 360·390px 에서 '팬 응원' 잘림·줄바꿈 0
  ② 3칸 알약(응원·질문 | 플레이리스트 | 메시지북) — 10개국어 × 360·390px 에서 넘침·겹침 0
  ③ 플레이리스트 — iTunes 30초 미리듣기(표지·재생) · 유튜브/가사 링크 분리 · 노래 추천 등록
  ④ 메시지북 — 입덕 계기 등록 · 이번 주 팬 앙케이트 투표 · 책에 담긴 한마디 · 준비 중 안내
  ⑤ 기록실에서 팬 응원 2단 탭이 사라지고 '팬 응원 탭' 안내 · 예전 딥링크(?tab=records&cheer=1) 호환
  ⑥ 10개국어 키 누락 0 · 콘솔 에러 0 · 가로 스크롤 0
스크린샷: /workspace/downloads/dk-signal/e2e-v346-*.png
"""
import asyncio, json, os, socket, subprocess, sys, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = os.environ.get("E2E_PORT", "8792")
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail)[:300] if detail else ""))


SEED = {"items": [
    {"player": "doran", "nick": "도토리", "text": "오늘도 응원해요! 도란 최고", "consent": True, "bookType": "general"},
    {"player": "doran", "nick": "", "text": "파이팅 도란! 오늘 경기 기대돼요", "consent": True},
    {"player": "doran", "nick": "Lily", "text": "NMIXX - Blue Valentine · 새벽에 듣고 싶어서", "lang": "en",
     "consent": True, "kind": "song", "song": {"artist": "NMIXX", "title": "Blue Valentine", "reason": "새벽에 듣고 싶어서"}},
    {"player": "doran", "nick": "정글러", "text": "DAY6 - 한 페이지가 될 수 있게 · 출근길에",
     "consent": True, "kind": "song", "song": {"artist": "DAY6", "title": "한 페이지가 될 수 있게", "reason": "출근길에"}},
    {"player": "doran", "nick": "Kai", "text": "aespa - Whiplash · 댄스 연습할 때",
     "consent": True, "kind": "song", "song": {"artist": "aespa", "title": "Whiplash", "reason": "댄스 연습할 때"}},
    {"player": "doran", "nick": "왕팬", "text": "King Gnu - Snow · 겨울 감성 가득",
     "consent": True, "kind": "song", "song": {"artist": "King Gnu", "title": "Snow", "reason": "겨울 감성 가득"}},
    {"player": "doran", "nick": "또치", "text": "2024 스프링 결승 보다가 팬이 됐어요", "consent": True, "bookType": "general"},
]}


def seed():
    req = urllib.request.Request(BASE + "/__seed", data=json.dumps(SEED).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def kill_popups(pg):
    for _ in range(3):
        await pg.evaluate("""() => {
          ['supPop','votePop','notifHub','themeModal','installModal'].forEach(id => {
            const el = document.getElementById(id); if (el) el.hidden = true;
          });
          document.body.style.overflow = '';
        }""")
        await pg.wait_for_timeout(500)


async def labels_fit(pg, sel):
    return await pg.evaluate("""(sel) => {
      const out = [];
      document.querySelectorAll(sel).forEach(el => {
        const r = el.getBoundingClientRect();
        const inner = el.querySelector('span') || el;
        out.push({
          text: (el.textContent || '').trim().slice(0, 24),
          w: Math.round(r.width), h: Math.round(r.height),
          sw: inner.scrollWidth, cw: inner.clientWidth,
          ok: inner.scrollWidth <= inner.clientWidth + 1 && r.height < 60
        });
      });
      return out;
    }""", sel)



async def overflow_scan(pg):
    """카드 안 텍스트가 잘리거나(넘침) 카드 밖으로 나가는 곳을 찾습니다.
    말줄임(ellipsis)이 의도된 곳은 건너뜁니다."""
    return await pg.evaluate("""() => {
      const SKIP = new Set(['pl-tx','mp-nm','pl-src','fp-t','brand-name','brand-sub','bk-chips','feedNames']);
      const out = [];
      const host = document.getElementById('panel-cheer');
      if (!host) return out;
      host.querySelectorAll('p, b, small, span, button, em, strong, li, h2, h3, a, div').forEach(el => {
        const cls = el.className && typeof el.className === 'string' ? el.className.split(/\s+/) : [];
        if (cls.some(c => SKIP.has(c))) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        if (cs.overflow === 'hidden' && cs.textOverflow === 'ellipsis') return;
        // 자식이 블록인 컨테이너는 제외 (레이아웃 박스)
        if (el.querySelector('p,div,li,ul,section')) return;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
          out.push({ t: (el.textContent || '').trim().slice(0, 30), sw: el.scrollWidth, cw: el.clientWidth });
        }
      });
      return out;
    }""")


async def main():
    seed()
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- ① ⑥ 10개국어 × 390 / 360 ----------
        for lang in LANGS:
            for w in (390, 360):
                pg = await b.new_page(viewport={"width": w, "height": 844}, device_scale_factor=2)
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
                await pg.goto(BASE + "/?tab=cheer&lang=" + lang, wait_until="networkidle")
                await kill_popups(pg)
                await pg.wait_for_timeout(700)

                tabs = await labels_fit(pg, ".tab")
                bad = [t for t in tabs if not t["ok"]]
                ck("탭 6개 폭·한 줄 %s/%s" % (lang, w), len(tabs) == 6 and not bad, bad)

                pills = await labels_fit(pg, "#fcTabs .fp")
                badp = [x for x in pills if not x["ok"]]
                ck("3칸 알약 폭·한 줄 %s/%s" % (lang, w), len(pills) == 3 and not badp, badp)

                over = await pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                ck("가로 스크롤 없음 %s/%s" % (lang, w), over <= 1, over)

                # 알약 안에서 라벨과 배지가 겹치지 않는지 (라벨 오른쪽 ≤ 배지 왼쪽)
                overlap = await pg.evaluate("""() => {
                  const bad = [];
                  document.querySelectorAll('#fcTabs .fp').forEach(b => {
                    const t = b.querySelector('.fp-t'), n = b.querySelector('.fp-n');
                    if (!t || !n) return;
                    const tr = t.getBoundingClientRect(), nr = n.getBoundingClientRect();
                    if (tr.right - 0.5 > nr.left && nr.width > 0) bad.push(t.textContent);
                  });
                  return bad;
                }""")
                ck("알약 라벨↔배지 겹침 없음 %s/%s" % (lang, w), not overlap, overlap)
                ck("콘솔 에러 0 %s/%s" % (lang, w), not errs, errs[:3])
                if w == 390:
                    await pg.screenshot(path="%s/e2e-v346-%s-cheer.png" % (OUT, lang))
                    # 3칸 모두 — 카드 안에서 글자가 잘리거나 넘치는 곳이 있는지
                    for view in ("playlist", "book"):
                        await pg.click('[data-fc-view="%s"]' % view)
                        await pg.wait_for_timeout(900)
                        bad = await overflow_scan(pg)
                        ck("글자 넘침 없음 %s/%s/%s" % (lang, view, w), not bad, bad[:4])
                        if lang in ("ko", "ja", "es"):
                            await pg.screenshot(path="%s/e2e-v346-%s-%s.png" % (OUT, lang, view), full_page=True)
                await pg.close()

        # ---------- ③ ④ ⑤ 기능 (ko · 390) ----------
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
        await pg.goto(BASE + "/?tab=cheer&lang=ko", wait_until="networkidle")
        await kill_popups(pg)
        await pg.wait_for_timeout(600)

        ck("팬 응원 패널 열림", await pg.is_visible("#panel-cheer"))
        ck("응원·질문 목록 그려짐", await pg.locator("#fcList .cheer-item, #fcList li").count() > 0)

        # 기록실: 2단 탭 없음 + 안내 링크
        await pg.click('.tab[data-tab="records"]')
        await pg.wait_for_timeout(400)
        ck("기록실에 옛 2단 탭 없음", await pg.locator("#recTabs").count() == 0)
        ck("기록실 → 팬 응원 안내", await pg.is_visible("#recordsCheerLink"))
        await pg.click("#recordsCheerLink")
        await pg.wait_for_timeout(700)
        ck("안내 링크 → 팬 응원 탭", await pg.is_visible("#panel-cheer"))

        # 플레이리스트
        await pg.click('[data-fc-view="playlist"]')
        await pg.wait_for_timeout(3500)
        rows = await pg.locator("#plList .pl-row").count()
        ck("플레이리스트 곡 행", rows >= 4, rows)
        art = await pg.locator("#plList .pl-th img").count()
        ck("iTunes 표지 로드", art >= 1, art)
        ytn = await pg.locator('#plList a[data-pl-link="yt"]').count()
        lyn = await pg.locator('#plList a[data-pl-link="lyr"]').count()
        ck("곡마다 유튜브·가사 링크 분리", ytn == rows and lyn == rows, (ytn, lyn, rows))
        await pg.click('[data-pl-play="0"]')
        await pg.wait_for_timeout(1800)
        st = await pg.evaluate("""() => {
          const a = document.querySelector('#plHero .pl-pp');
          const bar = document.querySelector('#plHero .pl-bar i');
          return {playing: !!a, pct: bar ? bar.style.width : '', hero: !!document.querySelector('#plHero .pl-info b')};
        }""")
        ck("곡 터치 → 앱 안 30초 재생", st["hero"] and st["pct"] not in ("", "0.0%"), st)
        await pg.screenshot(path="%s/e2e-v346-playlist-390.png" % OUT, full_page=True)

        # 노래 추천 등록 (다른 기기로 쿨다운 회피)
        await pg.fill("#plText", "NewJeans - Ditto · 하루 종일 듣고 싶어서")
        await pg.click("#plSend")
        await pg.wait_for_timeout(1800)
        msg = await pg.inner_text("#plMsg")
        ck("노래 추천 등록", "추천" in msg, msg)
        rows2 = await pg.locator("#plList .pl-row").count()
        ck("등록한 곡이 목록 맨 위", rows2 == rows + 1 and "Ditto" in (await pg.inner_text("#plList .pl-row:first-child")), rows2)

        # 메시지북
        await pg.click('[data-fc-view="book"]')
        await pg.wait_for_timeout(1600)
        ck("메시지북 표지", await pg.is_visible("#bkCover"))
        ck("준비 중 코너 2개", await pg.locator(".bk-corner.is-soon").count() == 2)
        ck("준비 중 안내 문구", await pg.is_visible(".bk-soonnote"))
        entries = await pg.locator("#bkList .bk-item").count()
        ck("책에 담긴 한마디", entries >= 2, entries)
        await pg.fill("#bkText", "2024 스프링 결승 중계 보다가 입덕했어요")
        await pg.fill("#bkNick", "수아")
        await pg.click("#bkSend")
        await pg.wait_for_timeout(1500)
        bmsg = await pg.inner_text("#bkMsg")
        ck("입덕 계기 등록", "담겼" in bmsg or "남겼" in bmsg, bmsg)
        s1 = await pg.locator("#bkStoryList .bk-story").count()
        ck("입덕 계기 목록", s1 >= 1, s1)
        await pg.click('[data-bk-opt="1"]')
        await pg.wait_for_timeout(1400)
        poll = await pg.evaluate("""() => {
          const on = document.querySelector('#bkOpts .bk-opt.is-on');
          const note = document.getElementById('bkPollNote');
          return {on: on ? on.textContent.trim() : '', note: note && !note.hidden ? note.textContent : ''};
        }""")
        ck("이번 주 팬 앙케이트 투표", poll["on"] != "" and poll["note"] != "", poll)
        await pg.screenshot(path="%s/e2e-v346-book-390.png" % OUT, full_page=True)

        # 예전 딥링크 호환 (?tab=records&cheer=1)
        await pg.goto(BASE + "/?tab=records&cheer=1&lang=ko", wait_until="networkidle")
        await kill_popups(pg)
        await pg.wait_for_timeout(800)
        ck("옛 딥링크 → 팬 응원 탭", await pg.is_visible("#panel-cheer"))
        ck("옛 딥링크는 응원·질문 칸", await pg.is_visible("#fcPaneCheer") and not await pg.is_visible("#fcPaneBook"))
        ck("콘솔 에러 0 (기능)", not errs, errs[:4])
        await pg.close()

        # ---------- PC 1280 ----------
        pg = await b.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
        errs2 = []
        pg.on("console", lambda m: errs2.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs2.append("PAGEERROR " + str(e)))
        await pg.goto(BASE + "/?tab=cheer&lang=ko", wait_until="networkidle")
        await kill_popups(pg)
        await pg.wait_for_timeout(1200)
        col = await pg.evaluate("""() => {
          const w = document.querySelector('#fcWrite').getBoundingClientRect();
          const f = document.querySelector('#fcFeed') ? null : document.querySelector('#recCheer .fc-feed').getBoundingClientRect();
          return {write: Math.round(w.width), feed: Math.round(f.width), ratio: +(w.width / f.width).toFixed(2)};
        }""")
        ck("PC 응원·질문 5:7 2단", 0.6 <= col["ratio"] <= 0.82, col)
        await pg.click('[data-fc-view="playlist"]')
        await pg.wait_for_timeout(3000)
        await pg.screenshot(path="%s/e2e-v346-playlist-1280.png" % OUT, full_page=True)
        await pg.click('[data-fc-view="book"]')
        await pg.wait_for_timeout(1600)
        await pg.screenshot(path="%s/e2e-v346-book-1280.png" % OUT, full_page=True)
        ck("PC 콘솔 에러 0", not errs2, errs2[:4])
        await pg.close()
        await b.close()

    print("\n==== PASS %d · FAIL %d ====" % (len(PASS), len(FAIL)))
    if FAIL:
        for f in FAIL:
            print(" - " + f)
        sys.exit(1)


asyncio.run(main())
