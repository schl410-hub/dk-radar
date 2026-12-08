"""🎟️ v3.56.4 — 닉네임 상단 칩 + 익명 팬 개별 랭킹 검증

    python3 tools/check_ticketing_v3564.py

A. 랭킹 규칙 (api/_lib/ticketing.js 를 브라우저에서 실제 코드 그대로 실행)
   · 라이브에 이미 있는 '익명 팬' 1건(29.655초)을 흉내 내 두고,
     익명으로 성공한 판이 3번 더 들어와도 그 1건이 지워지지 않고 각각 한 줄씩 쌓이는지
   · 직접 적은 닉네임은 같은 이름이면 가장 빠른 1줄만 남는지
   · 'anon:...' 처럼 익명 키와 비슷한 닉네임을 적은 팬은 익명으로 바뀌지 않는지

B. 화면 (tools/dev_server.js 로 띄운 games/ticketing.html, 모바일 390×844)
   · 내 닉네임 칩이 서버시간(시작) 카드 위에 있고, 바로 입력·저장되는지
   · 닉네임 없이 시작을 누르면 한 번만 알려 주는지
   · 10개국어에서 한글 누수 0 · 칩 문구가 그 언어인지
   · 익명으로 한 판 끝까지 → POST nickname '' · 랭킹에 '익명 팬' 줄이 늘어나는지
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
import check_ticketing_v3562 as base   # FILES · LOADER 재사용 (main() 은 __main__ 일 때만 실행)

OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
NODE = '/workspace/.node/bin/node'
PORT = '8832'
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []
LEGACY = '익명 팬\u00012026-12-08T12:31:43.458Z\u0001legacy1'


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:320]) if detail != '' else ''))


TEST_RANK = r"""
window.__run = async function(){
  var lib = window.__require('api/_lib/ticketing');
  var store = window.__require('api/_lib/store');
  var out = [];
  function ck(name, ok, detail){ out.push({ name: name, ok: !!ok, detail: detail === undefined ? null : detail }); }
  function play(mode, ms, nick){
    return lib.record({ mode: mode, success: true, durationMs: ms, nickname: nick, lang: 'ko' },
                      { headers: { 'x-forwarded-for': '203.0.113.9' }, socket: {} });
  }
  function rows(mode){
    return lib.summary(false).then(function(s){ return s.leaderboard[mode]; });
  }

  /* 라이브 dk:tk:lb:normal 에 이미 있는 1건(29.655초) */
  await store.zadd('dk:tk:lb:normal', 29655, '익명 팬\u00012026-12-08T12:31:43.458Z\u0001legacy1');
  var b0 = await rows('normal');
  ck('출발: 기존 익명 팬 1줄(29.655초)', b0.length === 1 && b0[0].nick === '익명 팬' && b0[0].ms === 29655, b0);

  /* 익명 3판 — 각각 따로 올라가야 합니다 */
  await play('normal', 41000, '');
  await play('normal', 38000, '익명 팬');
  await play('normal', 33000, '   ');
  var b1 = await rows('normal');
  ck('익명 3판 → 4줄(기존 1 + 새 3)', b1.length === 4, b1.map(function(x){ return x.nick + '/' + x.ms; }));
  ck('익명 줄은 모두 익명 팬 · 시간 빠른 순',
    b1.every(function(x){ return x.nick === '익명 팬'; }) &&
    b1.map(function(x){ return x.ms; }).join(',') === '29655,33000,38000,41000',
    b1.map(function(x){ return x.ms; }));
  ck('익명 줄에도 시각(at)이 채워짐', b1.every(function(x){ return /^\d{4}-\d{2}-\d{2}T/.test(x.at || ''); }),
    b1.map(function(x){ return x.at; }));
  ck('랭킹 번호 1~4', b1.map(function(x){ return x.rank; }).join(',') === '1,2,3,4', b1.map(function(x){ return x.rank; }));

  var raw = await store.zrange('dk:tk:lb:normal', 0, 99, true);
  ck('기존 29.655초 줄은 지워지지 않고 그대로', raw.some(function(r){ return r.member === '익명 팬\u00012026-12-08T12:31:43.458Z\u0001legacy1'; }),
    raw.map(function(r){ return r.member.replace(/\u0002/g, '<STX>') + '=' + r.score; }));

  /* 직접 적은 닉네임은 1줄만 */
  await play('normal', 30000, '수아');
  await play('normal', 25000, '수아');
  await play('normal', 28000, '수아');
  var b2 = await rows('normal');
  var mine = b2.filter(function(x){ return x.nick === '수아'; });
  ck('같은 닉네임 3판 → 1줄만(가장 빠른 25.000초)', mine.length === 1 && mine[0].ms === 25000, mine);
  ck('익명 줄은 그대로 4줄 유지', b2.filter(function(x){ return x.nick === '익명 팬'; }).length === 4, b2.length);
  ck('전체 5줄', b2.length === 5, b2.map(function(x){ return x.nick + '/' + x.ms; }));

  /* 익명 키와 비슷한 닉네임을 직접 적은 팬 */
  var p = lib.parseMember('anon:1700000000000:abc123');
  ck("닉네임 'anon:...' 은 익명으로 바뀌지 않음", p.anon === false && p.nick === 'anon:1700000000000:abc123', { nick: p.nick, anon: p.anon });
  var pa = lib.parseMember('\u0002anon:1700000000000:abc123');
  ck('익명 멤버 키는 익명 팬으로 읽힘', pa.anon === true && pa.nick === '익명 팬' && /^2023-/.test(pa.at), pa);

  /* 다른 모드는 섞이지 않음 */
  await play('easy', 21000, '');
  var e1 = await rows('easy');
  ck('여유 모드에도 익명 1줄', e1.length === 1 && e1[0].nick === '익명 팬' && e1[0].ms === 21000, e1);
  ck('보통 모드는 그대로 5줄', (await rows('normal')).length === 5, null);

  return out;
};
"""


async def part_a(browser):
    defs = {f: (ROOT / f).read_text(encoding='utf-8') for f in base.FILES}
    html = ['<!doctype html><meta charset="utf-8"><script>', base.LOADER, '</script><script>']
    for name, code in defs.items():
        html.append('window.__define(%s, function(module, exports, require){\n' % json.dumps(name))
        html.append(code)
        html.append('\n});\n')
    html.append('</script><script>')
    html.append(TEST_RANK)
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
        ck('[랭킹] ' + r['name'], r['ok'], r['detail'] if r['detail'] is not None else '')
    ck('[랭킹] 페이지 오류 없음', not errs, errs[:2])


async def pass_captcha(pg):
    await pg.wait_for_selector('#cap:not([hidden])', timeout=9000)
    code = await pg.evaluate("() => Array.from(document.querySelectorAll('#capSvg text')).map(t=>t.textContent).join('')")
    await pg.fill('#capInput', code)
    await pg.click('#capOk')
    await pg.wait_for_timeout(400)


async def auto_until_order(pg):
    for _ in range(12):
        if await pg.is_visible('#scr-order'):
            return True
        if await pg.is_visible('#scr-fail'):
            return False
        try:
            if await pg.is_visible('#scr-grade'):
                await pg.click('#btnGradeAuto')
            elif await pg.is_visible('#scr-seat'):
                dis = await pg.eval_on_selector('#btnSeatDone', 'e => e.disabled')
                if dis:
                    await pg.click('#btnAuto')
                else:
                    await pg.click('#btnSeatDone')
        except Exception:
            pass
        await pg.wait_for_timeout(900)
    return await pg.is_visible('#scr-order')


async def part_b(browser):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                    device_scale_factor=2)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:250]))
    posts = []

    async def on_post(request):
        if request.method == 'POST' and '/api/ticketing' in request.url:
            try:
                posts.append(json.loads(request.post_data or '{}'))
            except Exception:
                posts.append({})

    pg.on('request', on_post)
    base_url = 'http://127.0.0.1:%s/games/ticketing.html' % PORT

    await pg.goto(base_url + '?lang=ko', wait_until='networkidle')
    await pg.evaluate("localStorage.clear()")
    await pg.reload(wait_until='networkidle')
    await pg.wait_for_timeout(400)

    # 1) 자리 · 눈에 띔
    nb = await pg.eval_on_selector('#nickBar', 'e=>{const r=e.getBoundingClientRect();return [r.y,r.height]}')
    cc = await pg.eval_on_selector('#clockCard', 'e=>{const r=e.getBoundingClientRect();return [r.y,r.height]}')
    ck('[화면] 내 닉네임 칩이 서버시간 카드 위에 있음', nb[0] < cc[0], {'nickBar': nb, 'clock': cc})
    ck('[화면] 닉네임 칩이 화면 위쪽(첫 화면 안)', nb[0] < 844 * 0.35, nb)
    ck('[화면] 입력칸이 바로 보임(숨김 아님)',
       await pg.is_visible('#nickInput') and await pg.eval_on_selector('#nickInput', 'e=>e.offsetHeight') > 30, None)
    ck('[화면] 지금 닉네임 표시', (await pg.text_content('#nickNow')) == '익명 팬', await pg.text_content('#nickNow'))
    ck('[화면] placeholder = 익명 팬', await pg.eval_on_selector('#nickInput', 'e=>e.placeholder') == '익명 팬', None)
    ck('[화면] 아래쪽 중복 닉네임 카드는 없앰', (await pg.query_selector('.nickcard')) is None and (await pg.query_selector('#nickEdit')) is None, None)

    # 2) 바로 입력 · 저장
    await pg.fill('#nickInput', '테스터')
    await pg.click('#nickSave')
    await pg.wait_for_timeout(300)
    ck('[화면] 저장 → 칩에 바로 반영', (await pg.text_content('#nickNow')) == '테스터', await pg.text_content('#nickNow'))
    ck('[화면] 저장 → 이 기기에 남음', await pg.evaluate("localStorage.getItem('tk_nick')") == '"테스터"',
       await pg.evaluate("localStorage.getItem('tk_nick')"))
    await pg.reload(wait_until='networkidle')
    await pg.wait_for_timeout(300)
    ck('[화면] 새로 열어도 닉네임 유지', await pg.eval_on_selector('#nickInput', 'e=>e.value') == '테스터' and
       (await pg.text_content('#nickNow')) == '테스터', None)
    await pg.fill('#nickInput', '')
    await pg.click('#nickSave')
    await pg.wait_for_timeout(250)
    ck('[화면] 비우고 저장 → 익명 팬', (await pg.text_content('#nickNow')) == '익명 팬', await pg.text_content('#nickNow'))
    ck('[화면] 12자 제한(maxlength)', await pg.eval_on_selector('#nickInput', 'e=>e.getAttribute("maxlength")') == '12', None)

    # 3) 닉네임 없이 시작 → 한 번만 알려 줌
    await pg.click('#diffChips [data-diff="easy"]')   # 한 판을 끝까지 해 보려고 쉬움으로(매진이 드묾)
    await pg.click('#btnRefresh')
    await pg.wait_for_timeout(1300)
    t1 = (await pg.text_content('#toast')) or ''
    ck('[화면] 닉네임 없이 시작 → 안내 토스트', '닉네임' in t1 and '익명' in t1, t1)
    await pg.click('#btnRefresh')
    await pg.wait_for_timeout(900)
    t2 = (await pg.text_content('#toast')) or ''
    ck('[화면] 안내는 한 번만(두 번째엔 같은 안내가 안 뜸)', '닉네임을 적으면' not in t2, t2)
    await pg.screenshot(path=str(OUT / 'v3564-local-top.png'))

    # 4) 익명으로 한 판 → 랭킹에 익명 팬 줄이 늘어남
    before = json.loads(urllib.request.urlopen('http://127.0.0.1:%s/api/ticketing' % PORT).read())
    before_n = len(before['leaderboard']['easy'])   # 이 판은 쉬움 모드로 기록됩니다
    await pg.wait_for_selector('#btnRefresh.is-pulse', timeout=9000)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=6000)
    await pg.click('#schedList .sr-btn.is-live')
    await pg.wait_for_selector('#scr-grade.is-on', timeout=25000)
    await pass_captcha(pg)
    reached = await auto_until_order(pg)
    ck('[화면] 익명으로 자동배정 → 주문 화면', reached, None)
    if reached:
        await pg.click('#btnOrderNext')
        await pg.wait_for_selector('#scr-pay.is-on', timeout=6000)
        for t in ['refund', 'tos']:
            await pg.click('#terms .term[data-term="%s"]' % t)
        await pg.click('#btnPay')
        await pg.wait_for_selector('#scr-done.is-on', timeout=9000)
        await pg.wait_for_timeout(1500)
        plays = [p for p in posts if 'mode' in p]
        ck('[화면] 한 판 POST 1건 · nickname 빈 값(익명)', len(plays) == 1 and plays[0].get('nickname') == '',
           plays[:1])
        after = json.loads(urllib.request.urlopen('http://127.0.0.1:%s/api/ticketing' % PORT).read())
        rows = after['leaderboard']['easy']
        ck('[화면] 랭킹 줄이 1줄 늘어남(익명 팬)', len(rows) == before_n + 1,
           {'before': before_n, 'after': len(rows), 'rows': [r['nick'] + '/' + str(r['ms']) for r in rows]})
        ck('[화면] 도착 화면에 내 랭킹(익명도)', '랭킹' in ((await pg.text_content('#tkPct')) or ''),
           await pg.text_content('#tkPct'))
        await pg.screenshot(path=str(OUT / 'v3564-local-done.png'))
    await pg.close()

    # 5) 10개국어 — 한글 누수 0 · 칩 문구 번역
    want = {'ko': '저장', 'en': 'Save', 'ja': '保存', 'zh': '保存', 'tw': '儲存', 'vi': 'Lưu', 'es': 'Guardar',
            'pt': 'Salvar', 'th': 'บันทึก', 'id': 'Simpan'}
    for lang in LANGS:
        p2 = await ctx.new_page()
        e2 = []
        p2.on('pageerror', lambda e: e2.append(str(e)[:200]))
        await p2.goto(base_url + '?lang=' + lang, wait_until='networkidle')
        await p2.evaluate("localStorage.clear()")   # 앞 판의 '내 기록'(한국어 좌석 이름)이 섞이지 않게
        await p2.reload(wait_until='networkidle')
        await p2.wait_for_timeout(250)
        txt = await p2.evaluate("""() => {
          const host = document.getElementById('scr-book');
          const out = [];
          const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = w.nextNode())) {
            const t = (n.nodeValue || '').trim();
            if (!t) continue;
            const el = n.parentElement;
            if (!el || el.closest('[hidden]')) continue;
            if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
            out.push(t);
          }
          return out;
        }""")
        bad = [t for t in txt if HANGUL.search(t)]
        if lang == 'ko':
            ck('[10개국어] ko 는 한국어 화면', len(bad) > 0, bad[:3])
        else:
            ck('[10개국어] %s 한글 누수 0' % lang, not bad, bad[:3])
        save = (await p2.text_content('#nickSave') or '').strip()
        hint = (await p2.text_content('.nb-hint') or '').strip()
        ck('[10개국어] %s 저장 버튼 = %s' % (lang, want[lang]), save == want[lang], save)
        ck('[10개국어] %s 안내 문구 번역됨' % lang,
           hint != '' and (HANGUL.search(hint) is not None if lang == 'ko' else not HANGUL.search(hint)), hint[:60])
        ck('[10개국어] %s 페이지 오류 없음' % lang, not e2, e2[:2])
        if lang == 'ko':
            await p2.screenshot(path=str(OUT / 'v3564-local-ko.png'))
        if lang == 'en':
            await p2.screenshot(path=str(OUT / 'v3564-local-en.png'))
        await p2.close()

    ck('[화면] 한국어 화면 페이지 오류 없음', not errs, errs[:2])
    await ctx.close()


async def main():
    srv = subprocess.Popen([NODE, 'tools/dev_server.js'], cwd=str(ROOT), env=dict(os.environ, PORT=PORT),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    for _ in range(40):
        try:
            urllib.request.urlopen('http://127.0.0.1:%s/api/ticketing' % PORT, timeout=2).read()
            ok = True
            break
        except Exception:
            time.sleep(0.3)
    if not ok:
        srv.terminate()
        print('FAIL dev server did not start')
        sys.exit(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            await part_a(br)
            await part_b(br)
            await br.close()
    finally:
        srv.terminate()

    total = len(PASS) + len(FAIL)
    print('\n%s — %d/%d' % ('OK' if not FAIL else 'FAIL', len(PASS), total))
    if FAIL:
        print('실패: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
