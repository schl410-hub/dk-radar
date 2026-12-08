"""💬 v3.56.4 FAN CHEER 종류 칩 4칸 — 전체 · 오늘의 질문 · 일반 응원 · 노래 추천 검증

    python3 tools/check_v3564_cheer.py

A. 서버 (tools/dev_server.js + 실제 api/cheer.js · 메모리 저장소)
   · 글을 쓰면 종류별 수(질문·일반·노래)가 서버에서 바로 맞게 쌓이는지
   · kind=all|q|cheer|song 이 각각 그것만 돌려주는지
   · 배포 전에 쌓여 있던 글도 처음 열 때 한 번 훑어 수가 맞춰지는지(백필)

B. 화면 (모바일 390×844 · ?tab=cheer)
   · 칩 4개가 한두 줄에 들어가고 넘치지 않는지 · 숫자가 서버 값과 같은지
   · 칩을 누르면 그 종류만 보이는지(질문 배지 / 노래 배지 확인)
   · 10개국어에서 칩·안내 줄이 번역되고 한글이 새지 않는지
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import check_ticketing_v3562 as loader   # FILES · LOADER 재사용

OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
NODE = '/workspace/.node/bin/node'
PORT = '8836'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []

SEED = [
    ('doran', '동글', '오늘도 탑에서 조용히 게임 갈라주는 거 너무 좋아요', 1, 'dev-a', None),
    ('doran', '', '최도란 보고싶다', 2, 'dev-b', None),
    ('doran', '일반팬', '그냥 응원합니다', None, 'dev-c', None),
    ('doran', '', '일반 두번째 응원', None, 'dev-d', None),
    ('doran', '노래팬', '아이유 - 밤편지 잔잔해서 좋아요', None, 'dev-e',
     {'artist': '아이유', 'title': '밤편지', 'reason': '잔잔해서'}),
]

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
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:320]) if detail != '' else ''))


def api(path, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + '/api/cheer' + path, data=data,
                                headers={'Content-Type': 'application/json', **(headers or {})},
                                method='POST' if body is not None else 'GET')
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def seed():
    ok = 0
    for i, (p, nick, text, chip, dev, song) in enumerate(SEED):
        body = {'action': 'post', 'player': p, 'nick': nick, 'lang': 'ko', 'device': dev, 'text': text}
        if song:
            body.update({'kind': 'song', 'song': song})
        if chip:
            body['chip'] = chip
        out = api('', body, {'x-forwarded-for': '9.9.9.%d' % (i + 1)})
        ok += 1 if out.get('ok') else 0
    return ok


BACKFILL_TEST = r"""
window.__run = async function(){
  var cheer = window.__require('api/_lib/cheer');
  var store = window.__require('api/_lib/store');
  var out = [];
  function ck(name, ok, detail){ out.push({ name: name, ok: !!ok, detail: detail === undefined ? null : detail }); }

  /* 배포 전에 쌓여 있던 글 흉내 — 종류별 카운터는 비어 있고 counts·songc 만 있던 상태 */
  var legacy = [
    { id: 'a1', player: 'doran', kind: 'cheer', text: '질문 답변 1', ts: 1, status: 'active', q: { date: '2026-12-07', no: 5, chip: 1 } },
    { id: 'a2', player: 'doran', kind: 'cheer', text: '질문 답변 2', ts: 2, status: 'active', q: { date: '2026-12-08', no: 6, chip: 2 } },
    { id: 'a3', player: 'doran', kind: 'cheer', text: '일반 응원', ts: 3, status: 'active' },
    { id: 'a4', player: 'doran', kind: 'song', text: '노래 추천', ts: 4, status: 'active', song: { artist: 'A', title: 'B', reason: 'C' } },
    { id: 'a5', player: 'doran', kind: 'cheer', text: '지운 글', ts: 5, status: 'deleted' }
  ];
  for (var i = 0; i < legacy.length; i++) {
    await store.hset('dk:cheer:h:doran', legacy[i].id, JSON.stringify(legacy[i]));
    await store.zadd('dk:cheer:z:doran', legacy[i].ts, legacy[i].id);
  }
  await store.hincrby('dk:cheer:counts', 'doran', 4);   /* 지운 글은 세지 않음 */
  await store.hincrby('dk:cheer:songc', 'doran', 1);

  var c0 = await cheer.counts();
  ck('배포 전: 종류별 수는 아직 0', (c0.qByPlayer.doran || 0) === 0 && (c0.plainByPlayer.doran || 0) === 0, { q: c0.qByPlayer.doran, p: c0.plainByPlayer.doran });

  var pg = await cheer.page({ player: 'doran', kind: 'all', limit: 20 });
  ck('전체는 그대로 4건', pg.total === 4 && pg.items.length === 4, pg.total);

  var c1 = await cheer.counts();
  ck('처음 열 때 한 번 맞춤 — 질문 2', c1.qByPlayer.doran === 2, c1.qByPlayer.doran);
  ck('처음 열 때 한 번 맞춤 — 일반 1', c1.plainByPlayer.doran === 1, c1.plainByPlayer.doran);
  ck('전체 4 · 노래 1 그대로', c1.players.doran === 4 && c1.songByPlayer.doran === 1, { all: c1.players.doran, song: c1.songByPlayer.doran });

  var qp = await cheer.page({ player: 'doran', kind: 'q', limit: 20 });
  ck('질문만 보기 2건', qp.total === 2 && qp.items.length === 2 && qp.items.every(function (x) { return !!x.q; }), qp.items.map(function (x) { return x.text; }));
  var cp = await cheer.page({ player: 'doran', kind: 'cheer', limit: 20 });
  ck('일반만 보기 1건', cp.total === 1 && cp.items.length === 1 && cp.items[0].text === '일반 응원', cp.items.map(function (x) { return x.text; }));
  var sp = await cheer.page({ player: 'doran', kind: 'song', limit: 20 });
  ck('노래만 보기 1건', sp.total === 1 && sp.items.length === 1 && sp.items[0].kind === 'song', sp.items.map(function (x) { return x.text; }));

  return out;
};
"""


async def part_a_api():
    s = seed()
    ck('[서버] 씨앗 글 5건 등록', s == 5, s)
    c = api('?counts=1')['counts']
    ck('[서버] 전체 5 · 질문 2 · 일반 2 · 노래 1',
       c['players']['doran'] == 5 and c['qByPlayer']['doran'] == 2 and
       c['plainByPlayer']['doran'] == 2 and c['songByPlayer']['doran'] == 1,
       {k: c[k]['doran'] for k in ('players', 'qByPlayer', 'plainByPlayer', 'songByPlayer')})
    for kind, n in (('all', 5), ('q', 2), ('cheer', 2), ('song', 1)):
        d = api('?player=doran&kind=' + kind + '&limit=20')
        items = d.get('items') or []
        good = d.get('total') == n and len(items) == n
        if kind == 'q':
            good = good and all(bool(i.get('q')) for i in items)
        if kind == 'cheer':
            good = good and all((not i.get('q')) and i.get('kind') != 'song' for i in items)
        if kind == 'song':
            good = good and all(i.get('kind') == 'song' for i in items)
        ck('[서버] kind=%s → %d건 · 그 종류만' % (kind, n), good,
           {'total': d.get('total'), 'items': [i.get('text', '')[:10] for i in items]})


async def part_b_backfill(browser):
    defs = {f: (ROOT / f).read_text(encoding='utf-8') for f in loader.FILES}
    html = ['<!doctype html><meta charset="utf-8"><script>', loader.LOADER, '</script><script>']
    for name, code in defs.items():
        html.append('window.__define(%s, function(module, exports, require){\n' % json.dumps(name))
        html.append(code)
        html.append('\n});\n')
    html.append('</script><script>')
    html.append(BACKFILL_TEST)
    html.append('</script>')
    pg = await browser.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    await pg.set_content(''.join(html))
    try:
        results = await pg.evaluate('() => window.__run()')
    finally:
        await pg.close()
    for r in results:
        ck('[백필] ' + r['name'], r['ok'], r['detail'] if r['detail'] is not None else '')
    ck('[백필] 페이지 오류 없음', not errs, errs[:2])


async def open_cheer(ctx, lang='ko'):
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.add_init_script(INIT_HIDE)
    await pg.goto(BASE + '/?tab=cheer&lang=' + lang, wait_until='networkidle')
    await pg.wait_for_timeout(600)
    try:
        await pg.click('[data-fc-view="cheer"]')
    except Exception:
        pass
    await pg.wait_for_selector('#fcFilter .ff', timeout=8000)
    await pg.wait_for_timeout(900)
    return pg, errs


async def part_c_ui(browser):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                    device_scale_factor=2)
    pg, errs = await open_cheer(ctx)
    chips = await pg.evaluate("""() => Array.from(document.querySelectorAll('#fcFilter .ff')).map(b => ({
      k: b.getAttribute('data-fc-filter'), t: b.textContent.trim(), on: b.classList.contains('is-on'),
      top: b.getBoundingClientRect().top, w: b.getBoundingClientRect().width
    }))""")
    ck('[화면] 칩 4개 · 전체/오늘의 질문/일반 응원/노래 추천',
       [c['k'] for c in chips] == ['all', 'q', 'cheer', 'song'], chips)
    ck('[화면] 칩 숫자 = 서버 값(5·2·2·1)',
       [c['t'] for c in chips][0].endswith('5') and [c['t'] for c in chips][1].endswith('2') and
       [c['t'] for c in chips][2].endswith('2') and [c['t'] for c in chips][3].endswith('1'),
       [c['t'] for c in chips])
    rows = len(set(round(c['top']) for c in chips))
    ck('[화면] 칩이 한두 줄에 들어감', rows <= 2, {'rows': rows, 'tops': [round(c['top']) for c in chips]})
    over = await pg.evaluate("""() => {
      const el = document.getElementById('fcFilter');
      return [el.scrollWidth, el.clientWidth];
    }""")
    ck('[화면] 필터 줄이 화면 밖으로 넘치지 않음', over[0] <= over[1] + 1, over)
    await pg.eval_on_selector('#fcFilter', 'e => e.scrollIntoView({block: "center"})')
    await pg.wait_for_timeout(400)
    await pg.screenshot(path=str(OUT / 'v3564-cheer-ko.png'))
    await pg.close()

    # 칩을 눌러 그 종류만 보이는지
    pg, errs = await open_cheer(ctx)
    async def pick(k, expect_n, label):
        await pg.click('#fcFilter [data-fc-filter="%s"]' % k)
        await pg.wait_for_timeout(1200)
        info = await pg.evaluate("""() => {
          const items = Array.from(document.querySelectorAll('#fcList li'));
          return {
            n: items.length,
            q: items.filter(li => li.querySelector('.ann.qb')).length,
            song: items.filter(li => li.querySelector('.ann.song')).length,
            where: (document.getElementById('fcWhere') || {}).textContent || '',
            on: (document.querySelector('#fcFilter .ff.is-on') || {}).getAttribute ? document.querySelector('#fcFilter .ff.is-on').getAttribute('data-fc-filter') : ''
          };
        }""")
        if k == 'q':
            ok = info['n'] == expect_n and info['q'] == expect_n and '오늘의 질문' in info['where']
        elif k == 'cheer':
            ok = info['n'] == expect_n and info['q'] == 0 and info['song'] == 0 and '일반 응원' in info['where']
        elif k == 'song':
            ok = info['n'] == expect_n and info['song'] == expect_n
        else:
            ok = info['n'] == expect_n
        ck('[화면] %s 칩 → %d줄 · 그 종류만' % (label, expect_n), ok, info)
        ck('[화면] %s 칩이 켜짐' % label, info['on'] == k, info['on'])
        return info

    await pick('q', 2, '오늘의 질문')
    await pg.eval_on_selector('#fcFilter', 'e => e.scrollIntoView({block: "start"})')
    await pg.wait_for_timeout(400)
    await pg.screenshot(path=str(OUT / 'v3564-cheer-q.png'))
    await pick('cheer', 2, '일반 응원')
    await pick('song', 1, '노래 추천')
    await pick('all', 5, '전체')
    ck('[화면] 페이지 오류 없음(한국어)', not errs, errs[:2])

    # 10개국어 — 칩·안내 줄 번역 · 한글 누수 0
    for lang in LANGS:
        p2, e2 = await open_cheer(ctx, lang)
        info = await p2.evaluate("""() => {
          const chips = Array.from(document.querySelectorAll('#fcFilter .ff')).map(b => b.textContent.trim());
          const where = (document.getElementById('fcWhere') || {}).textContent || '';
          const cap = (document.querySelector('#fcFilter .filter-cap') || {}).textContent || '';
          return { chips: chips, where: where.trim(), cap: cap.trim() };
        }""")
        txt = ' '.join(info['chips'] + [info['where'], info['cap']])
        if lang == 'ko':
            ck('[10개국어] ko 칩 문구', info['chips'][0].startswith('전체') and '오늘의 질문' in info['chips'][1], info['chips'])
        else:
            ck('[10개국어] %s 한글 누수 0' % lang, not HANGUL.search(txt), txt[:120])
            ck('[10개국어] %s 칩 4개 모두 번역' % lang,
               len(info['chips']) == 4 and all(c.strip() and not HANGUL.search(c) for c in info['chips']),
               info['chips'])
        ck('[10개국어] %s 페이지 오류 없음' % lang, not e2, e2[:2])
        if lang == 'en':
            await p2.screenshot(path=str(OUT / 'v3564-cheer-en.png'))
        await p2.close()
    await ctx.close()


async def main():
    srv = subprocess.Popen([NODE, 'tools/dev_server.js'], cwd=str(ROOT), env=dict(os.environ, PORT=PORT),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    for _ in range(40):
        try:
            urllib.request.urlopen(BASE + '/api/cheer?counts=1', timeout=2).read()
            ok = True
            break
        except Exception:
            time.sleep(0.3)
    if not ok:
        srv.terminate()
        print('FAIL dev server did not start')
        sys.exit(1)
    try:
        await part_a_api()
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            await part_b_backfill(br)
            await part_c_ui(br)
            await br.close()
    finally:
        srv.terminate()

    total = len(PASS) + len(FAIL)
    print('\n%s — %d/%d' % ('OK' if not FAIL else 'FAIL', len(PASS), total))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
