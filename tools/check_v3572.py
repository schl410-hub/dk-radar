"""🐾 v3.57.2 로컬 검증 — ① 7종 도감 완주 서버 집계(앱 보고 · /api/ticketing dex)
                                          ② SOOP 멸망전(SLL) 투표 홈 팝업 + 캘린더 12/9
                                          ③ MY PICK 카드 헤더 한 줄 정렬(OP.GG 중복 제거)

    sh tools/with_dev.sh 8793 python3 tools/check_v3572.py 8793

 · ① 6/7 에서는 서버로 아무 것도 안 보내고, 7/7 을 처음 채운 순간 POST /api/ticketing
      { action:'dex', device, count:7, badge } 한 번 · 새로고침해도 다시 안 보냄
      🚗 딮붕이1 칭호를 켜고 끄면 그 상태만 다시 알림(badge 'dkb1' ↔ '')
      서버: 같은 기기는 1명 · 공개 GET 엔 dex 없음 · 관리자 PIN GET 에만 dex 요약
 · ② 진입 팝업에 SLL 멸망전 투표(뀨퍼스타k · 낙구리방범대 · 오늘 23:59 · gamevote 링크)
      캘린더 12/9 상세에 같은 투표 + 바로가기 버튼
 · ③ MY PICK 헤더: 위쪽 OP.GG 중복 버튼 없음 · 360/390 · ko/en 에서 한 줄(꺾임 없음)
"""
import asyncio, json, os, pathlib, re, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8793'
BASE = 'http://127.0.0.1:' + PORT
PIN = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45'
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
ALL7 = ['doran', 'kanavi', 'showmaker', 'smash', 'delight', 'car', 'fan']
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:400]) if detail else ''))


def api(path, body=None, pin=None, method=None):
    data = None
    headers = {}
    m = method or ('POST' if body is not None else 'GET')
    if body is not None:
        data = json.dumps(body).encode()
        headers['Content-Type'] = 'application/json'
    if pin:
        headers['X-Admin-Pin'] = pin
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=m)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or '{}')
        except Exception:
            return e.code, {}


HIDE = """() => {
  ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

# add_init_script 는 '문장'을 받습니다(화살표 함수 문자열은 실행되지 않음).
TODAY_HIDE = """
  try {
    var d = new Date();
    var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    localStorage.setItem('dk.signal.supPop.hide', t);   /* 서포트 안내 팝업은 건너뛰고 투표 팝업부터 */
  } catch (e) {}
"""


def dex_json(ids, title=False, done=False):
    got = {}
    for i in ids:
        got[i] = {"at": "2026-12-09T00:10:00.000Z", "fast": 0}
    return json.dumps({"got": got, "spawn": False, "title": title, "doneAt": 1733700000000 if done else 0})


async def main():
    # ---------- ①-1 서버 API ----------
    st, a1 = api('/api/ticketing', {'action': 'dex', 'device': 'chk3572-a', 'count': 7})
    ck('dex API: 7/7 첫 보고', st == 200 and a1.get('ok') and a1.get('first') is True and a1.get('completers') == 1, a1)
    st, a2 = api('/api/ticketing', {'action': 'dex', 'device': 'chk3572-a', 'count': 7})
    ck('dex API: 같은 기기는 다시 안 셈', st == 200 and a2.get('first') is False and a2.get('completers') == 1, a2)
    st, a3 = api('/api/ticketing', {'action': 'dex', 'device': 'chk3572-a', 'count': 7, 'badge': 'dkb1'})
    ck('dex API: 칭호 켜짐 → 배지 1명(완주 1명 그대로)', st == 200 and a3.get('completers') == 1 and a3.get('badgeUsers') == 1, a3)
    st, pub = api('/api/ticketing')
    ck('dex API: 공개 GET 엔 dex 없음', st == 200 and 'dex' not in pub, list(pub.keys())[:8])
    st, adm = api('/api/ticketing', pin=PIN)
    ck('dex API: 관리자 GET 에 dex 요약', st == 200 and (adm.get('dex') or {}).get('ok') is True
       and adm['dex'].get('completers') == 1 and adm['dex'].get('badgeUsers') == 1, (adm.get('dex') or {}))
    api('/api/ticketing', {'action': 'resetDex'}, pin=PIN)

    posts = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  locale='ko-KR', user_agent=('Mozilla/5.0 (Linux; Android 14; SM-S918N) '
                                  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'))
        await ctx.add_init_script(TODAY_HIDE)

        async def route_tk(route, request):
            if request.method == 'POST':
                try:
                    posts.append(json.loads(request.post_data or '{}'))
                except Exception:
                    posts.append({'_raw': request.post_data})
                await route.fulfill(status=200, content_type='application/json',
                                    body=json.dumps({'ok': True, 'first': True, 'completers': 1, 'badgeUsers': 0}))
            else:
                await route.continue_()

        await ctx.route('**/api/ticketing**', route_tk)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: print('PAGEERROR', e))

        # ---------- ①-2 6/7 — 보내지 않음 ----------
        await pg.goto(BASE + '/?tab=game&lang=ko', wait_until='networkidle')
        await pg.evaluate("(j) => { localStorage.setItem('dk.signal.dex', j); localStorage.removeItem('dk.signal.dexReported'); localStorage.removeItem('dk.signal.dexBadge'); }", dex_json(ALL7[:6]))
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(1200)
        ck('6/7 에서는 서버 보고 없음', len(posts) == 0, posts)

        # ---------- ①-3 7/7 — 딱 1회 ----------
        await pg.evaluate("(j) => { localStorage.setItem('dk.signal.dex', j); localStorage.removeItem('dk.signal.dexReported'); localStorage.removeItem('dk.signal.dexBadge'); }", dex_json(ALL7, title=False, done=True))
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(1500)
        ck('7/7 을 채운 기기는 서버에 1회 보고', len(posts) == 1, posts)
        p0 = posts[0] if posts else {}
        ck('보고 내용: action=dex · count=7 · badge 없음(칭호 꺼짐)', p0.get('action') == 'dex' and p0.get('count') == 7
           and p0.get('badge') == '' and bool(p0.get('device')), p0)
        ck('보고 뒤 기기에 기록(dk.signal.dexReported)', await pg.evaluate("() => localStorage.getItem('dk.signal.dexReported')") == '1')

        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(1200)
        ck('새로고침해도 다시 보내지 않음', len(posts) == 1, posts)

        # ---------- ①-4 칭호 토글 ----------
        await pg.evaluate(HIDE)
        await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
        await pg.wait_for_timeout(600)
        await pg.click('#dkfSwTitle')
        await pg.wait_for_timeout(1200)
        ck('칭호를 켜면 badge=dkb1 로 한 번 더 알림', len(posts) == 2 and posts[-1].get('badge') == 'dkb1', posts)
        await pg.click('#dkfSwTitle')
        await pg.wait_for_timeout(1200)
        ck('칭호를 끄면 badge 없음으로 다시 알림', len(posts) == 3 and posts[-1].get('badge') == '', posts)

        # ---------- ② SLL 투표 진입 팝업 ----------
        await pg.close()          # 백그라운드 탭이면 팝업이 안 뜨므로(document.hidden) 닫고 새 탭으로
        pg2 = await ctx.new_page()
        await pg2.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg2.wait_for_timeout(2200)
        shown = await pg2.is_visible('#votePop')
        ck('진입 팝업이 뜬다', shown)
        poptxt = await pg2.evaluate("() => (document.getElementById('votePop')||{}).innerText || ''")
        ck('팝업에 SLL 멸망전 투표', 'SLL' in poptxt and '뀨퍼스타k' in poptxt and '낙구리방범대' in poptxt, poptxt[:300])
        ck('팝업에 오늘 마감(23:59) 안내', '오늘 마감' in poptxt and '23:59' in poptxt, poptxt[:300])
        ck('팝업에 1일 1회 · 최대 2팀 규칙', '최대 2팀' in poptxt and '변경' in poptxt, poptxt[:300])
        href = await pg2.evaluate("""() => {
          const a = Array.from(document.querySelectorAll('#votePop .vp-item')).find(li => /SLL/.test(li.innerText));
          const link = a && a.querySelector('.vp-go');
          return link ? link.getAttribute('href') : '';
        }""")
        ck('팝업 링크 = gamevote.sooplive.com/?idx=157', href == 'https://gamevote.sooplive.com/?idx=157', href)
        await pg2.screenshot(path=str(OUT / 'v3572-local-01-votepop-sll.png'))

        # 언어별 — 번역 키 노출 없음(팀 이름은 고유명사라 한국어 그대로)
        bad = []
        for lg in LANGS:
            await pg2.evaluate("(l) => localStorage.setItem('dk.signal.lang', l)", lg)
            await pg2.evaluate("() => localStorage.removeItem('dk.signal.votePop.hide')")
            await pg2.reload(wait_until='networkidle')
            await pg2.wait_for_timeout(2000)
            t = await pg2.evaluate("() => (document.getElementById('votePop')||{}).innerText || ''")
            if re.search(r'^(vote|votePop)\.', t, re.M):
                bad.append((lg, 'key'))
            if '뀨퍼스타k' not in t:
                bad.append((lg, 'no-sll'))
        ck('10개국어 모두 SLL 카드 표시 · 번역 키 노출 없음', not bad, bad)
        await pg2.evaluate("() => localStorage.setItem('dk.signal.lang', 'ko')")

        # ---------- ② 캘린더 12/9 상세 ----------
        await pg2.close()
        pg3 = await ctx.new_page()
        await pg3.goto(BASE + '/?tab=official&lang=ko', wait_until='networkidle')
        await pg3.wait_for_timeout(1800)
        await pg3.evaluate(HIDE)
        await pg3.click('[data-cal-day="2026-12-09"]')
        await pg3.wait_for_timeout(700)
        cal = await pg3.evaluate("() => (document.getElementById('calSheet')||{}).innerText || ''")
        ck('캘린더 12/9 상세에 SLL 투표', 'SLL' in cal and '뀨퍼스타k' in cal and '낙구리방범대' in cal, cal[:300])
        ck('캘린더 상세에 1일 1회 최대 2팀 안내', '최대 2팀' in cal, cal[:300])
        calhref = await pg3.evaluate("""() => {
          const a = Array.from(document.querySelectorAll('#calSheet a')).find(x => /gamevote/.test(x.href));
          return a ? a.getAttribute('href') : '';
        }""")
        ck('캘린더 상세 바로가기 버튼 = gamevote', calhref == 'https://gamevote.sooplive.com/?idx=157', calhref)
        await pg3.screenshot(path=str(OUT / 'v3572-local-02-cal-sll.png'))

        # ---------- ③ MY PICK 헤더 한 줄 ----------
        for lg in ('ko', 'en'):
            for w in (360, 390):
                p4 = await ctx.new_page()
                await p4.set_viewport_size({'width': w, 'height': 844})
                await p4.goto(BASE + '/?tab=feed&lang=' + lg, wait_until='networkidle')
                await p4.wait_for_timeout(1400)
                await p4.evaluate(HIDE)
                await p4.wait_for_timeout(200)
                m = await p4.evaluate("""() => {
                  const head = document.querySelector('#pickBanner .pick-head');
                  if (!head) return null;
                  const tx = head.querySelector('.mp-tx');
                  const tools = head.querySelector('.pick-tools');
                  const hb = head.getBoundingClientRect();
                  const tb = tools.getBoundingClientRect();
                  const opgg = head.querySelector('.pick-opgg');
                  const b = document.querySelector('#pickBanner');
                  return { headH: hb.height, toolsTop: tb.top, headTop: hb.top,
                           toolsRight: tb.right, headRight: hb.right,
                           opggInHead: !!opgg, ov: document.documentElement.scrollWidth - window.innerWidth,
                           txShown: !!tx && tx.scrollWidth <= tx.clientWidth + 1,
                           txText: tx ? tx.textContent : '' };
                }""")
                tag = '%s@%d' % (lg, w)
                ck('MY PICK 헤더에 OP.GG 없음 ' + tag, m and not m['opggInHead'], m)
                ck('MY PICK 헤더 한 줄(높이 40px 이하) ' + tag, m and m['headH'] <= 40, m and m['headH'])
                ck('MY PICK 제목·버튼 같은 줄(위쪽 오차 2px 이하) ' + tag,
                   m and abs(m['toolsTop'] - m['headTop']) <= 2, m and (m['toolsTop'], m['headTop']))
                ck('MY PICK 가로 넘침 없음 ' + tag, m and m['ov'] <= 0, m and m['ov'])
                ck('MY PICK 제목 잘리지 않음 ' + tag, m and m['txShown'], m and m['txText'])
                if w == 360 and lg == 'ko':
                    await p4.locator('#pickBanner').screenshot(path=str(OUT / 'v3572-local-03-pick-head-360.png'))
                if w == 390 and lg == 'en':
                    await p4.locator('#pickBanner').screenshot(path=str(OUT / 'v3572-local-03b-pick-head-en.png'))
                await p4.close()

        await b.close()

    print('\n==== PASS %d · FAIL %d ====' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED: ' + ' | '.join(FAIL))
        sys.exit(1)


asyncio.run(main())
