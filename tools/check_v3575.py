"""❓ v3.57.5 로컬 검증 — 0/7 '❓ 히든 (0/7)' 입구 · 스포일러 없는 잠금 화면 · 10개국어 · 1/7 전환

    sh tools/with_dev.sh 8795 python3 tools/check_v3575.py 8795

 · ① 0/7 게임 탭: 입구가 [🎟️ 티켓팅 연습 | ❓ 히든 (0/7)] (🐾 친구들 도감 라벨/카드가 아니라)
      티켓팅 카드는 그대로 · html[data-dex="zero"]
 · ② 0/7 눌러 들어가면: '앱 어딘가에서 가끔 마주칠 수 있는 숨은 친구들 · 0 / 7 발견' 안내 +
      7개의 ❓ 잠금 슬롯(그림·이름·실루엣·보상 전부 없음) · 출몰 토글·🚗 딮붕이1·완주 보상 숨김
 · ③ 1마리 잡으면 그 자리에서 🐾 친구들 도감 (1/7) — 잡은 1칸 + 미수집 6칸 검정 실루엣(???)
 · ④ 10개국어(ko·en·ja·zh·tw·vi·es·pt·th·id): 히든 라벨·안내 문구 번역 · 외국어 화면 한글 누수 0
 · ⑤ 버전 배선: /api/config 3.57.5 · package.json · FC_APP_VERSION · sw 캐시 v100 · iframe v=3575
"""
import asyncio, json, os, pathlib, re, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8795'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []

# 언어별로 화면에 보여야 하는 히든 라벨 (i18n.js V3575 와 같아야 합니다)
HIDDEN_LABEL = {
    'ko': '히든', 'en': 'Hidden', 'ja': 'ひみつ', 'zh': '隐藏', 'tw': '隱藏',
    'vi': 'Ẩn', 'es': 'Oculto', 'pt': 'Oculto', 'th': 'ซ่อนอยู่', 'id': 'Tersembunyi'
}
INTRO_HEAD = {
    'ko': '숨은 친구들', 'en': 'Secret friends', 'ja': '隠れたなかま', 'zh': '隐藏好友', 'tw': '隱藏好友',
    'vi': 'bí mật', 'es': 'secretos', 'pt': 'secretos', 'th': 'เพื่อนลับ', 'id': 'rahasia'
}


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail else ''))


def api(path):
    with urllib.request.urlopen(BASE + path, timeout=10) as r:
        return json.loads(r.read().decode())


async def dismiss(pg):
    for _ in range(2):
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal','surveyBn','pushBanner'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.classList.remove('is-sheet'); document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(220)


async def seed(pg, ids):
    await pg.evaluate("""(ids) => {
      const got = {};
      ids.forEach(id => { got[id] = { at: new Date().toISOString(), fast: 0 }; });
      localStorage.setItem('dk.signal.dex', JSON.stringify({ got, spawn: true, title: true, doneAt: 0 }));
    }""", ids)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()

        # ---------- 0) 버전 배선 ----------
        cfg = api('/api/config')
        ck('버전: /api/config 3.57.5', cfg.get('version') == '3.57.5', cfg.get('version'))
        ck('버전: package.json 3.57.5',
           json.loads((ROOT / 'package.json').read_text())['version'] == '3.57.5')
        app_src = (ROOT / 'app.js').read_text()
        ck('버전: FC_APP_VERSION 3.57.5', bool(re.search(r"FC_APP_VERSION = '3\.57\.5'", app_src)))
        ck('버전: sw 캐시 v100', 'dk-signal-v100' in (ROOT / 'sw.js').read_text())
        ck('버전: 티켓팅 iframe v=3575', 'v=3575' in app_src and 'v=3574' not in app_src)

        # ---------- 1) 0/7 — '❓ 히든 (0/7)' 입구 ----------
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        ck('0/7 — 입구 스위치 보임', await pg.is_visible('#gpSwitch'))
        sw_txt = (await pg.inner_text('#gpSwitch [data-gp-view="friends"]')).strip()
        ck('0/7 — 스위치 = ❓ 히든 (0/7)', '히든' in sw_txt and '0/7' in sw_txt and '친구들 도감' not in sw_txt, sw_txt)
        card_txt = (await pg.inner_text('.dkf-gm-in')).strip()
        ck('0/7 — 안내 카드도 ❓ 히든', '히든' in card_txt and '친구들 도감' not in card_txt, card_txt)
        ck('0/7 — 안내 카드 부제', '숨은 친구들' in card_txt, card_txt)
        ck('0/7 — 티켓팅 카드 그대로', await pg.is_visible('#gpPaneTicket .gm-main'))
        ck('0/7 — html[data-dex="zero"]', await pg.get_attribute('html', 'data-dex') == 'zero',
           await pg.get_attribute('html', 'data-dex'))
        ck('0/7 — 처음엔 티켓팅 화면', await pg.is_hidden('#gpPaneFriends'))
        await pg.screenshot(path=str(OUT / 'v3575-01-game-0of7.png'))

        # ---------- 2) 0/7 — 눌러 들어가면 ❓ 안내 + 7 잠금 슬롯 ----------
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(450)
        ck('0/7 — 히든 화면 열림', await pg.is_visible('#gpPaneFriends'))
        intro = (await pg.inner_text('#dkfHidIntro')).strip()
        ck('0/7 — 안내 한 줄', '숨은 친구들' in intro and '0 / 7' in intro and '발견' in intro, intro)
        head = (await pg.inner_text('.dkf-pane-head')).strip()
        ck('0/7 — 패널 제목도 ❓ 히든', '히든' in head and '수집 도감' not in head, head)
        tiles = await pg.eval_on_selector_all('#dkfGrid .dkf-tile', 'els => els.map(e => e.className)')
        ck('0/7 — ❓ 잠금 슬롯 7칸', len(tiles) == 7 and all('is-hid' in t for t in tiles), tiles)
        ck('0/7 — 칸 안에 그림·이름 없음',
           await pg.eval_on_selector_all('#dkfGrid img, #dkfGrid b, #dkfGrid small', 'els => els.length') == 0)
        qs = await pg.eval_on_selector_all('#dkfGrid .dkf-t-q', 'els => els.map(e => e.textContent)')
        ck('0/7 — 칸 글자는 ❓ 만', len(qs) == 7 and set(qs) == {'?'}, qs)
        ck('0/7 — 출몰 토글 · 완주 보상 숨김',
           await pg.is_hidden('.dkf-opts') and await pg.is_hidden('#dkfRw'))
        pane_txt = await pg.inner_text('#gpPaneFriends')
        ck('0/7 — 이름·보상 스포일러 0',
           not any(k in pane_txt for k in ('딮붕이', '???', '다람쥐', '토끼', '고양이', '수달', '판다', '왕부채')),
           pane_txt[:200])
        # 가로 넘침 0
        ow = await pg.evaluate("""() => {
          const g = document.getElementById('dkfGrid');
          return { client: g.clientWidth, scroll: g.scrollWidth };
        }""")
        ck('0/7 — 390px 가로 넘침 없음', ow['scroll'] <= ow['client'] + 1, ow)
        await pg.screenshot(path=str(OUT / 'v3575-02-hidden-0of7.png'))

        # ---------- 3) 1/7 — 그 자리에서 🐾 친구들 도감으로 ----------
        await pg.evaluate("() => window.__DKF_TEST__.catchNow('doran')")
        await pg.wait_for_timeout(500)
        ck('1/7 — 잡기 팝업', await pg.is_visible('#dkfCatch'))
        await pg.click('#dkfCatch .dkf-btn.is-s')
        await pg.wait_for_timeout(350)
        ck('1/7 — 히든 화면이 그대로 도감으로', await pg.is_visible('#gpPaneFriends'))
        head2 = (await pg.inner_text('.dkf-pane-head')).strip()
        ck('1/7 — 제목이 🐾 수집 도감', '수집 도감' in head2 and '히든' not in head2, head2)
        ck('1/7 — html[data-dex="on"]', await pg.get_attribute('html', 'data-dex') == 'on',
           await pg.get_attribute('html', 'data-dex'))
        sw2 = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        dex_on = await pg.eval_on_selector('.vs-lbl-dex', 'e => getComputedStyle(e).display !== "none"')
        hid_off = await pg.eval_on_selector('.vs-lbl-hid', 'e => getComputedStyle(e).display === "none"')
        ck('1/7 — 스위치가 🐾 친구들 도감 (1/7)', '1/7' in sw2 and dex_on and hid_off, (sw2, dex_on, hid_off))
        tiles2 = await pg.eval_on_selector_all('#dkfGrid .dkf-tile', 'els => els.map(e => e.className)')
        ck('1/7 — 잡은 1 + 잠긴 6', sum(1 for t in tiles2 if 'is-got' in t) == 1 and
           sum(1 for t in tiles2 if 'is-lock' in t) == 6, tiles2)
        names = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-lock b', 'els => els.map(e => e.textContent)')
        ck('1/7 — 미수집 칸 ???', len(names) == 6 and set(names) == {'???'}, names)
        lk = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-lock img', """els => els.map(e => {
          const cs = getComputedStyle(e); return { f: cs.filter, o: Number(cs.opacity) };
        })""")
        ck('1/7 — 미수집 칸 검정 실루엣', len(lk) == 6 and all('brightness(0)' in x['f'] for x in lk), lk[:2])
        ck('1/7 — 출몰 토글·보상 다시 보임',
           await pg.is_visible('.dkf-opts') and await pg.is_visible('#dkfRw'))
        got_name = await pg.eval_on_selector('#dkfGrid .dkf-tile.is-got b', 'e => e.textContent')
        ck('1/7 — 잡은 칸은 이름 보임', got_name and got_name != '???', got_name)
        await pg.screenshot(path=str(OUT / 'v3575-03-dex-1of7.png'))

        # ---------- 4) 10개국어 — 히든 라벨·안내 · 한글 누수 0 ----------
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        for code in LANGS:
            await pg.goto(BASE + '/?tab=game&lang=' + code, wait_until='networkidle')
            await dismiss(pg)
            sw = (await pg.inner_text('#gpSwitch [data-gp-view="friends"]')).strip()
            ck(code + ' — 입구 히든 라벨', HIDDEN_LABEL[code] in sw and '0/7' in sw, sw)
            await pg.click('#gpSwitch [data-gp-view="friends"]')
            await pg.wait_for_timeout(320)
            intro = (await pg.inner_text('#dkfHidIntro')).strip()
            ck(code + ' — 안내 문구 번역', INTRO_HEAD[code] in intro and '0 / 7' in intro, intro)
            card = (await pg.inner_text('.dkf-gm-in')).strip()
            joined = sw + ' ' + intro + ' ' + card
            if code != 'ko':
                ck(code + ' — 한글 누수 0', not HANGUL.search(joined), HANGUL.findall(joined)[:5])
            if code == 'en':
                await pg.screenshot(path=str(OUT / 'v3575-04-en-0of7.png'))
            if code == 'ja':
                await pg.screenshot(path=str(OUT / 'v3575-05-ja-0of7.png'))
            await pg.click('#gpSwitch [data-gp-view="ticket"]')
            await pg.wait_for_timeout(120)
            ck(code + ' — 티켓팅 카드 유지', await pg.is_visible('#gpPaneTicket .gm-main'))

        # ---------- 5) 회귀 — 5/7 도감 · 다른 탭 이동 · 언어 바꿔도 라벨 유지 ----------
        await pg.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await seed(pg, ['doran', 'kanavi', 'showmaker', 'smash', 'delight'])
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(350)
        ck('5/7 — 도감 5칸 찍힘',
           await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-got', 'els => els.length') == 5)
        ck('5/7 — 라벨 5/7', '5/7' in (await pg.inner_text('#gpSwitch [data-gp-view="friends"]')))
        for tab in ('feed', 'official', 'cheer', 'video', 'solo'):
            await pg.click('[data-tab="' + tab + '"]')
            await pg.wait_for_timeout(120)
            ck('탭 이동 ' + tab + ' — 게임 패널 숨김', await pg.is_hidden('#panel-game'))
        await pg.click('[data-tab="game"]')
        await pg.wait_for_timeout(200)
        ck('게임 탭 복귀 — 보던 도감 유지', await pg.is_visible('#gpPaneFriends'))
        await pg.goto(BASE + '/?tab=game&lang=en', wait_until='networkidle')
        await dismiss(pg)
        ck('en 새로고침 — 스위치 라벨 Friends dex', 'Friends dex' in await pg.inner_text('#gpSwitch [data-gp-view="friends"]'),
           await pg.inner_text('#gpSwitch [data-gp-view="friends"]'))
        ck('en 새로고침 — 히든 짝은 숨김(1/7 이상)',
           await pg.eval_on_selector('.vs-lbl-hid', 'e => getComputedStyle(e).display') == 'none')
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(350)
        en_txt = await pg.inner_text('#gpPaneFriends')
        ck('en 5/7 — 한글 누수 0', not HANGUL.search(en_txt), HANGUL.findall(en_txt)[:5])
        await pg.evaluate("() => localStorage.removeItem('dk.signal.lang')")

        await b.close()

    print('\n== v3.57.5 check: %d passed, %d failed ==' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED: ' + ' | '.join(FAIL[:12]))
        sys.exit(1)


asyncio.run(main())
