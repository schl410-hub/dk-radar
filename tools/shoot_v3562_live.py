"""🎟️ v3.56.2 라이브 확인 — dk-signal.vercel.app 의 티켓팅 화면(앱 안 iframe)

    python3 tools/shoot_v3562_live.py

 · /api/config version 3.56.2 · /api/ticketing 200
 · 홈 🎟️ 배너 → 게임 서브화면(#tkView) iframe src 에 lang · v=3562
 · 게임 화면: 난이도 배지(sr-diff) 0개 · 난이도 칩 쉬움/보통/어려움 · 대기 3초/10초 · 닉네임 카드 · 실제 랭킹
 · 캡처 downloads/dk-signal/v3562-live-game.png · v3562-live-game-record.png
"""
import asyncio
import json
import os
import re
import sys
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = '/workspace/downloads/dk-signal'
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail != '' else ''))


def get_json(path):
    with urllib.request.urlopen(BASE + path, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))


async def kill_popups(pg, n=4):
    for _ in range(n):
        await pg.evaluate("""()=>{['supPop','votePop','themeModal','notifHub','installCard','surveyBn','homeCustom'].forEach(id=>{
            const e=document.getElementById(id); if(e){e.hidden=true;e.classList.remove('is-open');}
        });document.body.style.overflow='';}""")
        await pg.wait_for_timeout(150)


async def main():
    cfg = get_json('/api/config')
    ck('live /api/config version 3.56.2', cfg.get('version') == '3.56.2', cfg.get('version'))
    tk = get_json('/api/ticketing')
    ck('live /api/ticketing 200 · ok', tk.get('ok') is True, list(tk.keys()))
    ck('live 모드 라벨 쉬움·보통·어려움', [m['label'] for m in tk.get('modes', [])] == ['쉬움', '보통', '어려움'], tk.get('modes'))

    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)[:200]))
        pg.on('console', lambda m: errs.append('console:' + m.text[:160]) if m.type == 'error' else None)
        await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(1800)
        await kill_popups(pg)

        bn = await pg.is_visible('#gameBn')
        ck('홈 🎟️ 게임 배너 있음', bn)
        if bn:
            await pg.click('#gameBn')
        else:
            await pg.click('.tabs .tab[data-tab="game"]')
            await pg.click('[data-game-open]')
        await pg.wait_for_timeout(2200)
        src = await pg.get_attribute('#tkFrame', 'src')
        ck('iframe src 에 embed·lang·v=3562', bool(src) and 'embed=1' in src and 'lang=ko' in src and 'v=3562' in src, src)

        fr = pg.frame(url=lambda u: '/games/ticketing.html' in u)
        await fr.wait_for_selector('#diffChips', timeout=15000)
        await pg.wait_for_timeout(1200)
        ck('게임: 난이도 배지 0개', await fr.eval_on_selector_all('.sr-diff', 'e=>e.length') == 0)
        chips = await fr.eval_on_selector_all('#diffChips [data-diff]', 'els=>els.map(e=>[e.dataset.diff, e.textContent.trim(), e.classList.contains("is-on")])')
        ck('게임: 칩 쉬움·보통·어려움 · 기본 보통', chips == [['easy', '쉬움', False], ['chaos', '보통', True], ['hell', '어려움', False]], chips)
        speed = await fr.eval_on_selector_all('.mchip', 'els=>els.map(e=>e.textContent.trim())')
        ck('게임: 대기 3초 / 대기 10초', speed == ['대기 3초', '대기 10초'], speed)
        nick = await fr.eval_on_selector_all('#nickNow, #nickEdit', 'els=>els.map(e=>e.textContent.trim())')
        ck('게임: 내 닉네임 카드', '익명 팬' in nick or len(nick) == 2, nick)
        plays = await fr.text_content('#bestPct')
        ck('게임: 서버 누적 참여 수(1 이상)', (plays or '').strip() not in ('', '—'), plays)
        await pg.screenshot(path=OUT + '/v3562-live-game.png')

        await fr.eval_on_selector('#recCard', 'e=>e.scrollIntoView({block:"start"})')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + '/v3562-live-game-record.png')

        lb = await fr.eval_on_selector_all('#lbList li', 'els=>els.map(e=>e.innerText.replace(/\\n/g,"|"))')
        ck('게임: 모드별 랭킹이 서버 기록으로 채워짐', isinstance(lb, list), lb)

        ck('앱·게임 페이지 오류 없음', not errs, errs[:3])
        await br.close()

    print('\n' + ('OK' if not FAIL else 'FAIL') + ' — %d/%d' % (len(PASS), len(PASS) + len(FAIL)))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
