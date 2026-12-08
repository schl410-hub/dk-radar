"""🎟️💬 v3.56.4 라이브 확인 (dk-signal.vercel.app)

    python3 tools/verify_v3564_live.py

 · /api/config 3.56.4 · /api/ticketing 의 실제 기록은 그대로(초기화하지 않음)
 · 게임 화면: 내 닉네임 칩이 서버시간(시작) 카드 위 · 모바일 390×844 캡처
 · FAN CHEER: 종류 칩 4칸(서버가 센 실제 건수) · 오늘의 질문 칩을 눌러 그 종류만 보이는지 · 캡처
"""
import asyncio
import json
import os
import pathlib
import re
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []

INIT_HIDE = """
  (function () {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var t = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    try {
      localStorage.setItem('dk.signal.supPop.hide', t);
      localStorage.setItem('dk.signal.votePop.hide', t);
      sessionStorage.setItem('dk.signal.onboard', '1');
    } catch (e) {}
  })();
"""


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail != '' else ''))


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=25) as r:
        return json.loads(r.read().decode())


async def main():
    cfg = get('/api/config')
    ck('라이브 /api/config 3.56.4', cfg.get('version') == '3.56.4', cfg.get('version'))
    board_before = get('/api/ticketing')
    print('  랭킹(지금):', {m: [(r['nick'], r['ms']) for r in v] for m, v in board_before['leaderboard'].items()})
    print('  누적:', board_before['total'])

    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                   device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.add_init_script(INIT_HIDE)

        # 1) 게임 화면 — 닉네임 칩이 시작 버튼 카드 위
        await pg.goto(BASE + '/games/ticketing.html?lang=ko&v=3564', wait_until='networkidle')
        await pg.wait_for_timeout(700)
        nb = await pg.eval_on_selector('#nickBar', 'e=>{const r=e.getBoundingClientRect();return [Math.round(r.y),Math.round(r.height)]}')
        cc = await pg.eval_on_selector('#clockCard', 'e=>{const r=e.getBoundingClientRect();return [Math.round(r.y),Math.round(r.height)]}')
        ck('라이브 게임: 내 닉네임 칩이 서버시간 카드 위', nb[0] < cc[0], {'nickBar': nb, 'clock': cc})
        ck('라이브 게임: 입력칸·저장 버튼 보임', await pg.is_visible('#nickInput') and await pg.is_visible('#nickSave'), None)
        ck('라이브 게임: 아래 중복 닉네임 카드 없음', (await pg.query_selector('.nickcard')) is None, None)
        ck('라이브 게임: 즉시 랭킹이 서버 기록', (await pg.text_content('#lbCap') or '') != '', await pg.text_content('#lbCap'))
        await pg.screenshot(path=str(OUT / 'v3564-live-game-top.png'))
        await pg.eval_on_selector('#clockCard', 'e => e.scrollIntoView({block: "center"})')
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(OUT / 'v3564-live-game-clock.png'))
        # 랭킹 카드 — 익명 팬이 판마다 따로 쌓이는지 (실제 팬 기록)
        try:
            await pg.eval_on_selector('#lbList', 'e => e.scrollIntoView({block: "center"})')
            await pg.wait_for_timeout(500)
            await (await pg.query_selector('.lbcard')).screenshot(path=str(OUT / 'v3564-live-rank.png'))
        except Exception:
            pass
        ck('라이브 게임: 페이지 오류 없음', not errs, errs[:2])
        await pg.close()

        # 2) FAN CHEER 종류 칩 4칸 — 실제 서버 건수
        pg2 = await ctx.new_page()
        errs2 = []
        pg2.on('pageerror', lambda e: errs2.append(str(e)[:200]))
        await pg2.add_init_script(INIT_HIDE)
        await pg2.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        await pg2.wait_for_timeout(900)
        try:
            await pg2.click('[data-fc-view="cheer"]')
        except Exception:
            pass
        await pg2.wait_for_selector('#fcFilter .ff', timeout=10000)
        await pg2.wait_for_timeout(1500)
        chips = await pg2.evaluate("""() => Array.from(document.querySelectorAll('#fcFilter .ff')).map(b => ({
          k: b.getAttribute('data-fc-filter'), t: b.textContent.trim(), on: b.classList.contains('is-on'),
          top: Math.round(b.getBoundingClientRect().top)
        }))""")
        ck('라이브 FAN CHEER 칩 4개', [c['k'] for c in chips] == ['all', 'q', 'cheer', 'song'], chips)
        ck('라이브 칩이 한두 줄', len(set(c['top'] for c in chips)) <= 2, [c['top'] for c in chips])
        print('  칩:', [(c['k'], c['t']) for c in chips])
        over = await pg2.evaluate("() => { const e = document.getElementById('fcFilter'); return [e.scrollWidth, e.clientWidth]; }")
        ck('라이브 필터 줄이 넘치지 않음', over[0] <= over[1] + 1, over)
        await pg2.eval_on_selector('#fcFilter', 'e => e.scrollIntoView({block: "center"})')
        await pg2.wait_for_timeout(400)
        await pg2.screenshot(path=str(OUT / 'v3564-live-cheer.png'))

        # 오늘의 질문 칩 — 그 종류만
        await pg2.click('#fcFilter [data-fc-filter="q"]')
        await pg2.wait_for_timeout(1600)
        info = await pg2.evaluate("""() => {
          const items = Array.from(document.querySelectorAll('#fcList li'));
          return {
            n: items.length,
            q: items.filter(li => li.querySelector('.ann.qb')).length,
            song: items.filter(li => li.querySelector('.ann.song')).length,
            where: ((document.getElementById('fcWhere') || {}).textContent || '').trim(),
            empty: !(document.getElementById('fcEmpty') || {}).hidden,
            on: (document.querySelector('#fcFilter .ff.is-on') || {}).getAttribute ? document.querySelector('#fcFilter .ff.is-on').getAttribute('data-fc-filter') : ''
          };
        }""")
        ck('라이브 오늘의 질문 칩 → 질문 글만', (info['n'] == 0 and info['empty'] and '오늘의 질문' in info['where'])
           or (info['n'] > 0 and info['q'] == info['n'] and info['song'] == 0), info)
        await pg2.eval_on_selector('#fcFilter', 'e => e.scrollIntoView({block: "start"})')
        await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=str(OUT / 'v3564-live-cheer-q.png'))
        await pg2.click('#fcFilter [data-fc-filter="all"]')
        await pg2.wait_for_timeout(1200)
        ck('라이브 FAN CHEER 페이지 오류 없음', not errs2, errs2[:2])
        await pg2.close()
        await br.close()

    board_after = get('/api/ticketing')
    print('  랭킹(확인 뒤):', {m: [(r['nick'], r['ms']) for r in v] for m, v in board_after['leaderboard'].items()})
    print('  누적:', board_after['total'])
    ck('라이브 기록을 지우지 않음(초기화 안 함)', board_after['total']['plays'] >= board_before['total']['plays'],
       [board_before['total']['plays'], board_after['total']['plays']])

    total = len(PASS) + len(FAIL)
    print('\n%s — %d/%d' % ('OK' if not FAIL else 'FAIL', len(PASS), total))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))


asyncio.run(main())
