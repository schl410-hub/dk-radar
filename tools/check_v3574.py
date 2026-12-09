"""🚨 v3.57.4 로컬 검증 — ① 기록실이 다른 탭으로 새어 나오던 겹침 버그(6탭 × 3보기 전 조합)
                              ② 기록실 5인 버튼 2줄(딜라이트 SUP 까지 한눈에)
                              ③ 영상 > 생중계 'LIVE NOW 선수 방송' 썸네일 없을 때 슬림 배너

    sh tools/with_dev.sh 8794 python3 tools/check_v3574.py 8794

 · ① '전적·기록 > 기록실' 을 본 뒤 홈·캘린더·팬 응원·영상·게임 탭으로 옮겨도
      기록실 화면(#recordsPane)이 한 줄도 남지 않고, 보이는 패널은 언제나 1개
      6개 탭 × 3개 보기(솔로랭크·공식 경기·기록실) 전 조합에서 겹침 0건
      ?tab=records 딥링크/옛 링크도 '전적·기록 > 기록실' 로 이어짐 · 탭을 돌아오면 보던 보기 유지
 · ② 360/390px · 10개국어에서 기록실 5인 버튼이 2줄로 접히고, 다섯 명 모두 화면 안(가로 넘침 0)
 · ③ 썸네일 없는 방송(SOOP 등)은 16:9 빈 박스 대신 슬림 배너(높이 120px 이하 · 방제·시청자 수 보임)
      썸네일이 있는 방송은 지금처럼 16:9 유지 · 썸네일 주소가 깨져도 슬림 배너로
"""
import asyncio, json, os, pathlib, re, sys
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8794'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
TABS = ['feed', 'official', 'cheer', 'video', 'solo', 'game']
VIEWS = ['solo', 'official', 'records']
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:400]) if detail else ''))


HIDE = """() => {
  ['supPop','votePop','themeModal','notifHub','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

VIS = """(sel) => {
  const el = sel.startsWith('#') ? document.getElementById(sel.slice(1)) : document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const shown = !!(el.getClientRects().length) && getComputedStyle(el).display !== 'none' && !el.closest('[hidden]');
  return {shown, h: Math.round(r.height), w: Math.round(r.width)};
}"""

STATE = """() => {
  const vis = el => !!(el && el.getClientRects().length) && getComputedStyle(el).display !== 'none' && !el.closest('[hidden]');
  const panels = [...document.querySelectorAll('.panel')].filter(vis).map(p => p.id);
  const rec = document.getElementById('recordsPane');
  const recCards = [...document.querySelectorAll('#recordsPane .card')].filter(vis).length;
  const panes = ['soloPane', 'officialPane', 'recordsPane']
    .map(id => ({id, on: vis(document.getElementById(id))})).filter(x => x.on).map(x => x.id);
  const recText = (() => {
    const host = document.getElementById('recordsPane');
    if (!host || !vis(host)) return '';
    return (host.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
  })();
  return {panels, recShown: vis(rec), recCards, panes, recText,
          parent: rec && rec.parentElement ? rec.parentElement.id : ''};
}"""


async def open_page(ctx, url, live=None):
    pg = await ctx.new_page()
    if live is not None:
        await pg.route("**/api/live*", lambda route: route.fulfill(
            status=200, content_type='application/json', body=json.dumps(live, ensure_ascii=False)))
    await pg.goto(url, wait_until='networkidle')
    for _ in range(3):
        await pg.evaluate(HIDE)
        await pg.wait_for_timeout(250)
    return pg


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()

        # ---------- ① 겹침: 6탭 × 3보기 전 조합 ----------
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True)
        pg = await open_page(ctx, BASE + '/?lang=ko')
        st = await pg.evaluate(STATE)
        ck('구조: #recordsPane 이 #panel-solo 안에 있음', st['parent'] == 'panel-solo', st['parent'])
        await pg.screenshot(path=str(OUT / 'v3574_local_home.png'))

        for view in VIEWS:
            await pg.click('.tab[data-tab="solo"]')
            await pg.wait_for_timeout(400)
            await pg.click('#matchSwitch [data-match-view="%s"]' % view)
            await pg.wait_for_timeout(600)
            st = await pg.evaluate(STATE)
            ck('전적·기록/%s : 세 보기 중 1개만 보임' % view, st['panes'] == [{'solo': 'soloPane', 'official': 'officialPane', 'records': 'recordsPane'}[view]], st['panes'])
            for tab in TABS:
                await pg.click('.tab[data-tab="%s"]' % tab)
                await pg.wait_for_timeout(520)
                await pg.evaluate(HIDE)
                st = await pg.evaluate(STATE)
                ck('%s 보기 → %s 탭: 패널 1개만 · 겹침 0' % (view, tab),
                   st['panels'] == ['panel-' + tab], st['panels'])
                if tab == 'solo':
                    ck('  %s 보기 → 전적·기록 탭: 보던 보기 유지' % view, st['panes'] == [{'solo': 'soloPane', 'official': 'officialPane', 'records': 'recordsPane'}[view]], st['panes'])
                else:
                    ck('  %s 보기 → %s 탭: 기록실 DOM 안 보임' % (view, tab),
                       (not st['recShown']) and st['recCards'] == 0, st)
            # 조합마다 한 장 (기록실 → 게임 탭만)
            if view == 'records':
                await pg.click('.tab[data-tab="solo"]')
                await pg.wait_for_timeout(400)
                await pg.click('#matchSwitch [data-match-view="records"]')
                await pg.wait_for_timeout(600)
                await pg.evaluate(HIDE)
                await pg.screenshot(path=str(OUT / 'v3574_local_records.png'))
                await pg.click('.tab[data-tab="game"]')
                await pg.wait_for_timeout(600)
                await pg.evaluate(HIDE)
                await pg.screenshot(path=str(OUT / 'v3574_local_records_to_game.png'))

        # 옛 딥링크 ?tab=records
        pg2 = await open_page(ctx, BASE + '/?tab=records')
        st = await pg2.evaluate(STATE)
        ck('?tab=records 딥링크 → 전적·기록 탭 + 기록실 보기',
           st['panels'] == ['panel-solo'] and st['panes'] == ['recordsPane'], st)
        await pg2.close()
        await pg.close()
        await ctx.close()

        # ---------- ② 기록실 5인 버튼 2줄 ----------
        for lang in LANGS:
            for w in (360, 390):
                ctx2 = await b.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=2,
                                           is_mobile=True, has_touch=True)
                pg3 = await open_page(ctx2, BASE + '/?tab=records&lang=' + lang)
                await pg3.wait_for_timeout(500)
                pills = await pg3.evaluate("""() => {
                  const ps = document.getElementById('pillsRecords');
                  if (!ps) return {err: 'no pills'};
                  const pr = ps.getBoundingClientRect();
                  const items = [...ps.querySelectorAll('.pill')];
                  const rows = [...new Set(items.map(e => Math.round(e.getBoundingClientRect().top)))];
                  const out = items.filter(e => {
                    const r = e.getBoundingClientRect();
                    return r.right > pr.right + 1 || r.left < pr.left - 1;
                  }).length;
                  return {n: items.length, rows: rows.length, outside: out,
                          over: ps.scrollWidth - ps.clientWidth, h: Math.round(pr.height),
                          last: items.length ? items[items.length - 1].innerText.replace(/\\s+/g, ' ').trim() : ''};
                }""")
                ck('pills %s/%dpx: 다섯 명 모두 화면 안 · 가로 넘침 0' % (lang, w),
                   pills.get('n') == 5 and pills.get('outside') == 0 and pills.get('over', 99) <= 1, pills)
                ck('pills %s/%dpx: 2줄로 접힘' % (lang, w), pills.get('rows') == 2, pills)
                if lang == 'ko' and w == 390:
                    await pg3.screenshot(path=str(OUT / 'v3574_local_pills.png'))
                await pg3.close()
                await ctx2.close()

        # ---------- ③ LIVE NOW 선수 방송 카드 ----------
        def live_body(thumb=None):
            row = {'key': 'smash', 'nameKo': '스매쉬', 'live': True, 'platform': 'soop', 'station': 'tlsrmawo',
                   'title': '[CC] Smash 캠 마이크 xx', 'viewers': 310, 'startedAt': None,
                   'url': 'https://ch.sooplive.co.kr/tlsrmawo'}
            if thumb:
                row['thumb'] = thumb
            return {'ok': True, 'at': '2026-12-09T01:50:00.000Z', 'liveCount': 1,
                    'players': {'doran': {'key': 'doran', 'live': False}, 'kanavi': {'key': 'kanavi', 'live': False},
                                'showmaker': {'key': 'showmaker', 'live': False}, 'smash': row,
                                'delight': {'key': 'delight', 'live': False}}}

        HERO = """() => {
          const t = document.querySelector('#liveHeroBody .lh-thumb');
          if (!t) return {err: 'no hero'};
          const r = t.getBoundingClientRect();
          const cap = t.querySelector('.lh-cap');
          return {h: Math.round(r.height), w: Math.round(r.width), cls: t.className,
                  nothumb: t.classList.contains('is-nothumb'),
                  capShown: !!(cap && cap.getClientRects().length),
                  title: cap ? (cap.querySelector('b') || {}).innerText : '',
                  meta: cap ? (cap.querySelector('span') || {}).innerText : ''};
        }"""

        # ③-1 썸네일 없음 (지금 라이브와 같은 경우)
        ctx3 = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True)
        pg4 = await open_page(ctx3, BASE + '/?tab=video&lang=ko', live=live_body())
        await pg4.wait_for_timeout(700)
        hero = await pg4.evaluate(HERO)
        ck('LIVE NOW: 썸네일 없으면 슬림 배너(높이 120px 이하)', hero.get('h', 999) <= 120, hero)
        ck('LIVE NOW: 슬림 배너에도 방제·시청자 수 보임',
           'Smash' in (hero.get('title') or '') and hero.get('meta'), hero)
        await pg4.evaluate(HIDE)
        await pg4.screenshot(path=str(OUT / 'v3574_local_live_nothumb.png'))
        await pg4.close()

        # ③-2 썸네일 있음 → 16:9 유지
        png = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'
               'YPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
        pg5 = await open_page(ctx3, BASE + '/?tab=video&lang=ko', live=live_body(thumb=png))
        await pg5.wait_for_timeout(700)
        hero = await pg5.evaluate(HERO)
        ratio = (hero.get('h', 0) / hero.get('w', 1)) if hero.get('w') else 0
        ck('LIVE NOW: 썸네일 있으면 16:9 그대로', (not hero.get('nothumb')) and 0.54 <= ratio <= 0.58, hero)
        await pg5.close()

        # ③-3 썸네일 주소 깨짐 → 슬림 배너
        pg6 = await open_page(ctx3, BASE + '/?tab=video&lang=ko',
                              live=live_body(thumb=BASE + '/__nope_thumb_3574.png'))
        await pg6.route("**/__nope_thumb_3574.png", lambda route: route.abort())
        await pg6.reload(wait_until='networkidle')
        await pg6.wait_for_timeout(1200)
        hero = await pg6.evaluate(HERO)
        ck('LIVE NOW: 썸네일 깨져도 슬림 배너(높이 120px 이하)', hero.get('h', 999) <= 120 and hero.get('nothumb'), hero)
        await pg6.close()
        await ctx3.close()

        # ---------- ④ 버전 배선 ----------
        cfg = json.loads(pathlib.Path(ROOT / 'package.json').read_text())
        ck('버전: package.json 3.57.5', cfg.get('version') == '3.57.5', cfg.get('version'))
        ck('버전: api/config.js VERSION 3.57.5',
           "const VERSION = '3.57.5'" in (ROOT / 'api/config.js').read_text())
        ck('버전: app.js FC_APP_VERSION 3.57.5',
           "FC_APP_VERSION = '3.57.5'" in (ROOT / 'app.js').read_text())
        ck('버전: sw.js 캐시 dk-signal-v100', 'dk-signal-v100' in (ROOT / 'sw.js').read_text())
        ck('버전: 티켓팅 iframe v=3575', 'v=3575' in (ROOT / 'app.js').read_text())

        await b.close()
    print('\n=== v3.57.4 %d PASS / %d FAIL ===' % (len(PASS), len(FAIL)))
    if FAIL:
        for f in FAIL:
            print('  FAILED:', f)
        sys.exit(1)


asyncio.run(main())
