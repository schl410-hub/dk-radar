"""🎟️ 롤파크 티켓팅 연습 v3.56.2 로컬 확인 + 캡처

    python3 tools/shoot_v3562_local.py

 · 경기 옆 난이도 배지(sr-diff) 0개 · 난이도 칩 3개(여유/대란/결승전) · 대기 3초/10초
 · 내 기록 카드의 가상 랭킹·가상 참가 문구 제거 · 내 닉네임 저장 → localStorage
 · 모드별 랭킹: /api/ticketing(모의) TOP 10 · 빈 상태 문구
 · 10개국어: 예매 페이지에 한글 누수 0 · {토큰} 잔여 0 · 난이도/닉네임/랭킹 문구가 그 언어
 · 캡처 /workspace/downloads/dk-signal/v3562-*.png
"""
import asyncio
import functools
import http.server
import json
import os
import pathlib
import re
import sys
import threading

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail else ''))


class Server:
    def __init__(self, directory, port):
        self.h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), self.h)
        self.srv.RequestHandlerClass.log_message = lambda *a, **k: None
        self.t = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.t.start()
        self.port = port

    def stop(self):
        self.srv.shutdown()


BOARD = {
    'ok': True,
    'at': '2026-12-08T11:30:00.000Z',
    'total': {'plays': 1284, 'ok': 512, 'fail': 772, 'rate': 39.9},
    'today': {'plays': 34, 'ok': 12, 'fail': 22, 'rate': 35.3},
    'byMode': {
        'easy': {'plays': 640, 'ok': 402, 'fail': 238, 'rate': 62.8, 'label': '여유'},
        'normal': {'plays': 520, 'ok': 104, 'fail': 416, 'rate': 20.0, 'label': '대란'},
        'final': {'plays': 124, 'ok': 6, 'fail': 118, 'rate': 4.8, 'label': '결승전(극악)'},
    },
    'modes': [{'key': 'easy', 'label': '여유'}, {'key': 'normal', 'label': '대란'}, {'key': 'final', 'label': '결승전(극악)'}],
    'leaderboard': {
        'easy': [
            {'rank': 1, 'nick': '도토리단', 'ms': 9240, 'at': '2026-12-08T10:11:00.000Z'},
            {'rank': 2, 'nick': '민트초코러버', 'ms': 10180, 'at': '2026-12-08T09:52:00.000Z'},
            {'rank': 3, 'nick': '현준이최고', 'ms': 11060, 'at': '2026-12-08T08:30:00.000Z'},
            {'rank': 4, 'nick': '익명 팬', 'ms': 12440, 'at': '2026-12-08T08:02:00.000Z'},
            {'rank': 5, 'nick': '새벽직관러', 'ms': 13980, 'at': '2026-12-07T23:40:00.000Z'},
        ],
        'normal': [
            {'rank': 1, 'nick': '쵸비팬클럽', 'ms': 12880, 'at': '2026-12-08T10:40:00.000Z'},
            {'rank': 2, 'nick': 'T1도란사랑', 'ms': 14220, 'at': '2026-12-08T09:10:00.000Z'},
        ],
        'final': [],
    },
}


BOARD_LATIN = json.loads(json.dumps(BOARD))
BOARD_LATIN['leaderboard']['easy'] = [
    {'rank': 1, 'nick': 'Dotori', 'ms': 9240, 'at': '2026-12-08T10:11:00.000Z'},
    {'rank': 2, 'nick': 'MintChoco', 'ms': 10180, 'at': '2026-12-08T09:52:00.000Z'},
    {'rank': 3, 'nick': 'HyunJunFan', 'ms': 11060, 'at': '2026-12-08T08:30:00.000Z'},
]
BOARD_LATIN['leaderboard']['normal'] = [
    {'rank': 1, 'nick': 'ChovyFan', 'ms': 12880, 'at': '2026-12-08T10:40:00.000Z'},
    {'rank': 2, 'nick': 'T1Doran', 'ms': 14220, 'at': '2026-12-08T09:10:00.000Z'},
]


async def kill_anim(pg):
    await pg.add_style_tag(content='*{animation:none!important;transition:none!important}')


async def main():
    app_srv = Server(ROOT, 8833)
    mini_srv = Server('/workspace', 8834)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                      is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)[:200]))
            pg.on('console', lambda m: errs.append('console:' + m.text[:160]) if m.type == 'error' else None)
            await pg.route('**/api/ticketing*', lambda route: asyncio.ensure_future(route.fulfill(
                status=200, content_type='application/json', body=json.dumps(BOARD, ensure_ascii=False))))

            await pg.goto('http://127.0.0.1:8833/games/ticketing.html?lang=ko', wait_until='networkidle')
            await pg.wait_for_timeout(700)
            await kill_anim(pg)

            # 1) 난이도 배지 제거 / 칩
            ck('경기 목록·오픈 경기 난이도 배지 0개', await pg.eval_on_selector_all('.sr-diff', 'e=>e.length') == 0,
               await pg.eval_on_selector_all('.sr-diff', 'e=>e.length'))
            chips = await pg.eval_on_selector_all('#diffChips [data-diff]', 'els=>els.map(e=>[e.dataset.diff, e.textContent.trim(), e.classList.contains("is-on")])')
            ck('난이도 칩 3개(쉬움·보통·어려움) · 기본 보통', chips == [['easy', '쉬움', False], ['chaos', '보통', True], ['hell', '어려움', False]], chips)
            ck('난이도 라벨 있음', (await pg.text_content('#diffChips')).strip() != '')
            speed = await pg.eval_on_selector_all('.mchip', 'els=>els.map(e=>e.textContent.trim())')
            ck('서버시간 모드 = 대기 3초 / 대기 10초', speed == ['대기 3초', '대기 10초'], speed)

            # 2) 가상 데이터 제거
            body_txt = await pg.inner_text('#scr-book')
            ck('가상 랭킹·가상 참가 문구 없음', ('가상 랭킹' not in body_txt) and ('가상 참가' not in body_txt), '')

            # 3) 실제 랭킹
            lb = await pg.eval_on_selector_all('#lbList li', 'els=>els.map(e=>e.innerText.replace(/\\n/g,"|"))')
            ck('모드별 랭킹 실제 기록(보통 기본은 2줄)', lb == ['1|쵸비팬클럽|12.88초', '2|T1도란사랑|14.22초'], lb)
            ck('참여 = 서버 누적 1,284', (await pg.text_content('#bestPct')).strip() == '1,284', await pg.text_content('#bestPct'))
            await pg.screenshot(path=str(OUT / 'v3562-book-ko.png'), full_page=False)
            await pg.eval_on_selector('#recCard', 'e=>e.scrollIntoView({block:"start"})')
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / 'v3562-record-ko.png'))

            # 4) 난이도 바꾸기
            await pg.click('#diffChips [data-diff="hell"]')
            await pg.wait_for_timeout(300)
            hell_on = await pg.eval_on_selector('#diffChips [data-diff="hell"]', 'e=>e.classList.contains("is-on")')
            ck('극악으로 바꾸면 칩 선택', hell_on is True)
            await pg.eval_on_selector('#clockCard', 'e=>e.scrollIntoView({block:"start"})')
            await pg.wait_for_timeout(200)
            await pg.screenshot(path=str(OUT / 'v3562-book-hell.png'))

            # 5) 랭킹 모드 탭(빈 상태)
            await pg.click('#lbChips [data-lb="hell"]')
            await pg.wait_for_timeout(200)
            empty = await pg.text_content('#lbList')
            ck('기록 없는 모드 = 첫 1등 안내', '첫 기록이 없어요' in (empty or ''), empty)
            await pg.eval_on_selector('#lbChips', 'e=>e.scrollIntoView({block:"center"})')
            await pg.screenshot(path=str(OUT / 'v3562-rank-empty.png'))

            # 6) 닉네임 저장
            await pg.click('#nickEdit')
            await pg.fill('#nickInput', '테스트닉')
            await pg.click('#nickSave')
            await pg.wait_for_timeout(300)
            nick = (await pg.text_content('#nickNow')).strip()
            saved = await pg.evaluate('() => localStorage.getItem("tk_nick")')
            ck('닉네임 저장 → 카드·localStorage', nick == '테스트닉' and saved == '"테스트닉"', [nick, saved])
            await pg.eval_on_selector('.nickcard', 'e=>e.scrollIntoView({block:"center"})')
            await pg.screenshot(path=str(OUT / 'v3562-nick.png'))

            # 7) 세로 넘침 없음
            ow = await pg.evaluate('() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]')
            ck('390px 가로 넘침 없음', ow[0] <= ow[1] + 1, ow)

            # 8) 10개국어 — 예매 페이지 한글 누수 0
            for lang in LANGS:
                c2 = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                         is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
                p2 = await c2.new_page()
                e2 = []
                p2.on('pageerror', lambda e: e2.append(str(e)[:160]))
                mock = BOARD if lang == 'ko' else BOARD_LATIN
                body = json.dumps(mock, ensure_ascii=False)

                async def _mock(route, request, _body=body):
                    await route.fulfill(status=200, content_type='application/json', body=_body)

                await p2.route('**/api/ticketing*', _mock)
                await p2.goto('http://127.0.0.1:8833/games/ticketing.html?lang=' + lang, wait_until='networkidle')
                await p2.wait_for_timeout(500)
                await kill_anim(p2)
                txt = await p2.evaluate("""() => {
                  const host = document.getElementById('scr-book');
                  const out = [];
                  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let n;
                  while ((n = w.nextNode())) {
                    const t = (n.nodeValue || '').trim();
                    if (!t) continue;
                    const el = n.parentElement;
                    if (!el || el.closest('[hidden]')) continue;
                    out.push(t);
                  }
                  return out;
                }""")
                joined = ' '.join(txt)
                if lang != 'ko':
                    bad = [t for t in txt if HANGUL.search(t)]
                    ck('한글 누수 없음 [' + lang + ']', not bad, bad[:4])
                tok = [t for t in txt if re.search(r'\{[a-zA-Z]+\}', t)]
                ck('치환 토큰 잔여 없음 [' + lang + ']', not tok, tok[:3])
                chips_l = await p2.eval_on_selector_all('#diffChips [data-diff]', 'els=>els.map(e=>e.textContent.trim())')
                ck('난이도 칩 번역 [' + lang + ']', len(chips_l) == 3 and (chips_l[1] == '보통' if lang == 'ko' else chips_l[1] != '보통'), chips_l)
                lbcap = await p2.text_content('#lbCap')
                ck('랭킹 안내 번역 [' + lang + ']', (lbcap or '').strip() != '' and (lang == 'ko' or not HANGUL.search(lbcap or '')), lbcap)
                if lang == 'en':
                    await p2.screenshot(path=str(OUT / 'v3562-book-en.png'))
                ck('페이지 오류 없음 [' + lang + ']', not e2, e2[:2])
                await c2.close()

            ck('ko 페이지 오류 없음', not errs, errs[:3])

            # 9) 미니앱(시연용) — 같은 화면, 서버 기록 없음
            await pg.goto('http://127.0.0.1:8834/mini-apps/dk-ticketing-sim/index.html', wait_until='networkidle')
            await pg.wait_for_timeout(600)
            await kill_anim(pg)
            m_chips = await pg.eval_on_selector_all('#diffChips [data-diff]', 'e=>e.length')
            m_badge = await pg.eval_on_selector_all('.sr-diff', 'e=>e.length')
            m_cap = await pg.text_content('#lbCap')
            ck('미니앱: 배지 0 · 난이도 칩 3', m_badge == 0 and m_chips == 3, [m_badge, m_chips])
            ck('미니앱: 랭킹은 앱에서 안내', '딮기 시그널 앱' in (m_cap or ''), m_cap)
            await pg.screenshot(path=str(OUT / 'v3562-mini.png'))
            await b.close()
    finally:
        app_srv.stop()
        mini_srv.stop()

    print('\n' + ('OK' if not FAIL else 'FAIL') + ' — %d/%d' % (len(PASS), len(PASS) + len(FAIL)))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
