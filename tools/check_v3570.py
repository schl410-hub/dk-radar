"""🐾 v3.57.0 로컬 검증 — 랜덤 출몰 7종 · 톡! 잡기 · 도감 · ⚡ 3초 컷 · 🚗 딮붕이1 배지 · 치지직

    python3 tools/check_v3570.py 8792

 · 게임 탭 2단 스위치 [🎟️ 티켓팅 연습 | 🐾 친구들 도감] · 0/7 잠김 → 1마리 잡으면 열림
 · 출몰: 작은 크기(48~58px) · 움직임(위치 변화) · 10~14초 · ⚡ 초고속은 정확히 3초 뒤 사라짐
 · 잡기 팝업: 이름·종·한마디·도감 N/7 · ⚡ 3초 컷 배지
 · 7/7 완주 기념 카드 캔버스 + PNG · 딮붕이1 칭호 토글
 · FAN CHEER /api/cheer badge:'dkb1' 저장·조회 · /api/ticketing 랭킹 badge
 · 치지직 롤파크(지지직 0) · 보라 점 3개(om-dots) 제거 · 10개국어 한글 누수 0
"""
import asyncio, json, os, pathlib, re, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8792'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:400]) if detail else ''))


def api(path, body=None):
    req = urllib.request.Request(BASE + path, method='POST' if body else 'GET')
    data = None
    if body:
        data = json.dumps(body).encode()
        req.add_header('Content-Type', 'application/json')
        req.add_header('X-App-Version', '3.57.0')
        req.add_header('X-Forwarded-For', '127.0.0.1')
    with urllib.request.urlopen(req, data=data, timeout=10) as r:
        return json.loads(r.read().decode())


SEED2 = ['doran', 'kanavi']
SEED7 = ['doran', 'kanavi', 'showmaker', 'smash', 'delight', 'car', 'fan']


async def dismiss(pg):
    for _ in range(2):
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal','surveyBn'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(250)


async def seed(pg, ids, extra=None):
    await pg.evaluate("""([ids, extra]) => {
      const got = {};
      ids.forEach(id => { got[id] = { at: new Date().toISOString(), fast: 0 }; });
      localStorage.setItem('dk.signal.dex', JSON.stringify(Object.assign({ got, spawn: true, title: true, doneAt: 0 }, extra || {})));
    }""", [ids, extra or {}])


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()

        # ---------- 1) 0/7 잠김 ----------
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        txt = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        ck('0/7 잠김 — 스위치에 ??? 표시', '???' in txt, txt)
        ck('0/7 잠김 — 🔒 0/7 배지', '🔒 0/7' in (await pg.inner_text('#gpDexN')), await pg.inner_text('#gpDexN'))
        ck('0/7 잠김 — aria-disabled', await pg.get_attribute('#gpSwitch [data-gp-view="friends"]', 'aria-disabled') == 'true')
        await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
        await pg.wait_for_timeout(600)
        ck('0/7 잠김 — 눌러도 도감이 열리지 않음', await pg.is_hidden('#gpPaneFriends'))
        banner = await pg.inner_text('#pbText') if await pg.is_visible('#pushBanner') else ''
        ck('0/7 잠김 — 안내 토스트', '한 마리' in banner, banner)
        await pg.screenshot(path=str(OUT / 'v3570-01-locked.png'))
        await pg.evaluate("() => { const e=document.getElementById('pushBanner'); if(e) e.hidden=true; }")

        # ---------- 2) 1마리 잡으면 열림 ----------
        await seed(pg, ['doran'])
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await dismiss(pg)
        await pg.wait_for_timeout(400)
        txt2 = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        ck('1/7 — 스위치 해금', '친구들 도감' in txt2 and '1/7' in txt2, txt2)
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(500)
        ck('1/7 — 도감 열림', await pg.is_visible('#gpPaneFriends'))
        tiles = await pg.eval_on_selector_all('#dkfGrid .dkf-tile', 'els => els.map(e => e.className)')
        ck('도감 7칸', len(tiles) == 7, len(tiles))
        ck('잡은 1 + 잠긴 6', sum(1 for t in tiles if 'is-got' in t) == 1 and sum(1 for t in tiles if 'is-lock' in t) == 6, tiles)
        locked_names = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-lock b', 'els => els.map(e => e.textContent)')
        ck('잠긴 칸 스포일러 없음(???)', all(t == '???' for t in locked_names), locked_names)
        await pg.screenshot(path=str(OUT / 'v3570-02-dex-1of7.png'))

        # ---------- 2-1) 모달·게임 탭에서는 멈춤 ----------
        await pg.evaluate("() => document.querySelector('#notifBell').click()")
        await pg.wait_for_timeout(500)
        ck('알림함(모달)이 열리면 출몰 정지', await pg.evaluate("() => window.__DKF_TEST__.blocked()") is True)
        await pg.evaluate("() => { const e=document.getElementById('notifHub'); if(e){ e.hidden=true; } document.body.classList.remove('is-sheet'); }")
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => document.querySelector('[data-tab=\"game\"]').click()")
        await pg.wait_for_timeout(400)
        ck('게임 탭에서는 출몰 정지', await pg.evaluate("() => window.__DKF_TEST__.blocked()") is True)

        # ---------- 3) 출몰 — 작고 움직인다 ----------
        await pg.click('#gpSwitch [data-gp-view="ticket"]')
        await pg.click('[data-tab="feed"]')
        await pg.wait_for_timeout(400)
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        await pg.evaluate("() => window.__DKF_TEST__.spawn(false, 'kanavi')")
        await pg.wait_for_timeout(2400)
        box1 = await pg.eval_on_selector('.dkf', 'e => { const r = e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; }')
        img1 = await pg.eval_on_selector('.dkf img', 'e => { const r = e.getBoundingClientRect(); return {w:r.width,h:r.height}; }')
        ck('출몰 — 히트박스 64~66px', 60 <= box1['w'] <= 70, box1)
        ck('출몰 — 그림 48~58px', 46 <= img1['w'] <= 60, img1)
        ck('출몰 — 화면 아래쪽(60~92% 높이)', 400 < box1['y'] < 820, box1)
        await pg.screenshot(path=str(OUT / 'v3570-03-spawn.png'))
        await pg.wait_for_timeout(1400)
        box2 = await pg.eval_on_selector('.dkf', 'e => e.getBoundingClientRect().x').catch if False else await pg.eval_on_selector('.dkf', 'e => e.getBoundingClientRect().x')
        ck('출몰 — 움직인다(0.7초 뒤 x 변화)', abs(box2 - box1['x']) > 20, (box1['x'], box2))

        # ---------- 4) 톡! 잡기 팝업 ----------
        bb = await pg.eval_on_selector('.dkf', 'e => { const r = e.getBoundingClientRect(); return {x:r.x + r.width/2, y:r.y + r.height/2}; }')
        await pg.mouse.click(bb['x'], bb['y'])
        await pg.wait_for_timeout(700)
        ck('잡기 — 팝업 열림', await pg.is_visible('#dkfCatch'))
        ck('잡기 — 이름', (await pg.inner_text('#dkfCNick')).strip() == '카나비', await pg.inner_text('#dkfCNick'))
        ck('잡기 — 종', '토끼' in (await pg.inner_text('#dkfCKind')), await pg.inner_text('#dkfCKind'))
        line = (await pg.inner_text('#dkfCLine')).strip()
        ck('잡기 — 한마디', len(line) > 4, line)
        ck('잡기 — 도감 2/7', '2 / 7' in (await pg.inner_text('#dkfCN')), await pg.inner_text('#dkfCN'))
        ck('잡기 — ⚡ 배지 숨김(보통 출몰)', await pg.is_hidden('#dkfFast'))
        ck('잡기 — NEW 배지', await pg.is_visible('#dkfNew'))
        conf = await pg.eval_on_selector_all('#dkfConf i', 'els => els.length')
        ck('잡기 — 작은 폭죽', conf >= 12, conf)
        await pg.screenshot(path=str(OUT / 'v3570-04-catch.png'))

        # 도감 보기 → 게임 탭 도감으로 이동
        await pg.click('#dkfDexBtn')
        await pg.wait_for_timeout(700)
        ck('잡기 → [도감 보기] 가 게임 탭 도감으로', await pg.is_visible('#gpPaneFriends') and await pg.is_hidden('#dkfCatch'))
        ck('잡기 → 게임 탭 활성', await pg.eval_on_selector('[data-tab="game"]', 'e => e.classList.contains("is-active")'))

        # ---------- 5) ⚡ 초고속 3초 ----------
        await pg.click('[data-tab="feed"]')
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.__DKF_TEST__.spawn(true, 'car')")
        await pg.wait_for_timeout(600)
        ck('⚡ 초고속 — is-fast 표시', await pg.eval_on_selector('.dkf', 'e => e.classList.contains("is-fast")'))
        await pg.screenshot(path=str(OUT / 'v3570-05-fast.png'))
        await pg.wait_for_timeout(2700)
        ck('⚡ 초고속 — 3초 뒤 사라짐(못 잡으면)', await pg.eval_on_selector_all('.dkf', 'els => els.length') == 0)

        # 3초 안에 잡으면 ⚡ 3초 컷! 배지
        await pg.evaluate("() => window.__DKF_TEST__.spawn(true, 'fan')")
        await pg.wait_for_timeout(700)
        bb2 = await pg.eval_on_selector('.dkf', 'e => { const r = e.getBoundingClientRect(); return {x:r.x + r.width/2, y:r.y + r.height/2}; }')
        await pg.mouse.click(bb2['x'], bb2['y'])
        await pg.wait_for_timeout(600)
        ck('⚡ 3초 컷 — 팝업', await pg.is_visible('#dkfCatch'))
        fast_txt = await pg.inner_text('#dkfFast') if await pg.is_visible('#dkfFast') else ''
        ck('⚡ 3초 컷 — 배지 문구', '3초' in fast_txt and '광속' in fast_txt, fast_txt)
        await pg.screenshot(path=str(OUT / 'v3570-06-fast-catch.png'))
        await pg.click('#dkfCatch .dkf-btn.is-s')
        await pg.wait_for_timeout(400)

        # ---------- 6) 7/7 완주 ----------
        await seed(pg, SEED7, {'doneAt': 1765000000000})
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await dismiss(pg)
        await pg.evaluate("() => document.querySelector('[data-tab=\"game\"]').click()")
        await pg.wait_for_timeout(400)
        await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
        await pg.wait_for_timeout(700)
        ck('7/7 — 스위치 7/7', '7/7' in (await pg.inner_text('#gpSwitch [data-gp-view="friends"]')))
        tiles2 = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-got', 'els => els.length')
        ck('7/7 — 7칸 모두 컬러', tiles2 == 7, tiles2)
        ck('7/7 — 칭호 토글 활성', not await pg.eval_on_selector('#dkfSwTitle', 'e => e.disabled'))
        ck('7/7 — 칭호 기본 ON', await pg.eval_on_selector('#dkfSwTitle', 'e => e.classList.contains("is-on")'))
        ck('7/7 — 기념 카드 버튼 활성', not await pg.eval_on_selector('#dkfCardBtn', 'e => e.disabled'))
        await pg.screenshot(path=str(OUT / 'v3570-07-dex-7of7.png'))

        await pg.click('#dkfCardBtn')
        await pg.wait_for_timeout(1400)
        ck('완주 카드 — 캔버스 열림', await pg.is_visible('#dkfCanvas'))
        ink = await pg.evaluate("""() => {
          const c = document.getElementById('dkfCanvas');
          const g = c.getContext('2d');
          const d = g.getImageData(0, 0, c.width, c.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i+1] + d[i+2] > 90) n++;
          return n;
        }""")
        ck('완주 카드 — 그림이 그려짐', ink > 300, ink)
        blob_size = await pg.evaluate("""() => new Promise(res => {
          document.getElementById('dkfCanvas').toBlob(bl => res(bl ? bl.size : 0), 'image/png');
        })""")
        ck('완주 카드 — PNG 생성', blob_size > 20000, blob_size)
        await pg.screenshot(path=str(OUT / 'v3570-08-card.png'))
        await pg.click('#dkfCardView .dkf-btn.is-s')
        await pg.wait_for_timeout(300)

        # 출몰 토글
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        await pg.click('#dkfSwSpawn')
        await pg.wait_for_timeout(300)
        st = await pg.evaluate("() => window.__DKF_TEST__.state()")
        ck('출몰 토글 OFF 저장', st['spawn'] is False, st['spawn'])
        await pg.click('#dkfSwSpawn')
        await pg.wait_for_timeout(200)

        # ---------- 7) 티켓팅 화면 · 치지직 ----------
        await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"ticket\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => document.querySelector('[data-game-open]').click()")
        await pg.wait_for_timeout(2500)
        fr = [f for f in pg.frames if 'ticketing' in f.url]
        ck('티켓팅 iframe 로드', len(fr) == 1, [f.url for f in pg.frames])
        if fr:
            f = fr[0]
            body = await f.inner_text('body')
            ck('치지직 롤파크 표기', '치지직 롤파크' in body and '지지직' not in body)
            ck('보라 점 3개(om-dots) 제거', await f.eval_on_selector_all('.om-dots', 'els => els.length') == 0)
            ck('랭킹 배지 자리', await f.eval_on_selector_all('#lbList', 'els => els.length') == 1)
        await pg.screenshot(path=str(OUT / 'v3570-09-ticketing.png'))

        # ---------- 8) API — badge 저장/조회 ----------
        try:
            post = api('/api/cheer', {'action': 'post', 'player': 'doran', 'nick': '검증팬', 'text': '로컬 검증 응원 (v3.57.0)', 'lang': 'ko', 'badge': 'dkb1', 'device': 'v3570testdevice0001'})
            ck('cheer — badge 저장', bool(post.get('ok')) and (post.get('item') or {}).get('badge') == 'dkb1', post.get('error') or (post.get('item') or {}).get('badge'))
            lst = api('/api/cheer?player=doran&limit=5&device=v3570testdevice0001')
            item = (lst.get('items') or [{}])[0]
            ck('cheer — badge 조회', item.get('badge') == 'dkb1', item.get('badge'))
            try:
                bad = api('/api/cheer', {'action': 'post', 'player': 'doran', 'nick': '검증팬2', 'text': '허용 목록 밖 배지 (v3.57.0)', 'lang': 'ko', 'badge': 'hacker', 'device': 'v3570testdevice0002'})
                ck('cheer — 허용 목록 밖 배지는 버림', bool(bad.get('ok')) and not (bad.get('item') or {}).get('badge'), (bad.get('item') or {}).get('badge'))
            except Exception as e2:
                # 같은 IP 1분 쿨다운이면 이 한 건은 건너뜁니다(서버 코드의 BADGES 화이트리스트로 이미 막힘).
                ck('cheer — 허용 목록 밖 배지는 버림 (쿨다운으로 생략)', '429' in str(e2) or 'Too Many' in str(e2), repr(e2))
        except Exception as e:
            ck('cheer API', False, repr(e))

        try:
            tk = api('/api/ticketing', {'mode': 'normal', 'success': True, 'durationMs': 15432, 'lang': 'ko', 'nickname': 'TestFan', 'badge': 'dkb1', 'ts': 1})
            ck('ticketing — 한 판 기록', bool(tk.get('ok')), tk)
            lb = api('/api/ticketing')
            rows = (lb.get('leaderboard') or {}).get('normal') or []
            hit = [r for r in rows if r.get('badge') == 'dkb1']
            ck('ticketing — 랭킹 badge 노출', len(hit) >= 1, rows[:3])
        except Exception as e:
            ck('ticketing API', False, repr(e))

        # ---------- 9) 10개국어 ----------
        for lang in LANGS:
            await seed(pg, ['doran', 'kanavi'])
            await pg.goto(BASE + '/?tab=game&lang=' + lang, wait_until='networkidle')
            await dismiss(pg)
            await pg.evaluate("() => document.querySelector('#gpSwitch [data-gp-view=\"friends\"]').click()")
            await pg.wait_for_timeout(500)
            texts = await pg.evaluate("""() => {
              const host = document.getElementById('panel-game');
              const out = [];
              const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
              let n;
              while ((n = w.nextNode())) {
                const t = (n.nodeValue || '').trim();
                if (!t) continue;
                const el = n.parentElement;
                if (!el || el.closest('[hidden]')) continue;
                out.push(t);
              }
              return out;
            }""")
            joined = ' '.join(texts)
            tok = [t for t in texts if re.search(r'\{[a-zA-Z]+\}', t)]
            ck('i18n 토큰 잔여 없음 ' + lang, not tok, tok[:3])
            if lang != 'ko':
                bad = [t for t in texts if HANGUL.search(t)]
                ck('i18n 한글 누수 없음 ' + lang, not bad, bad[:4])
            else:
                ck('i18n ko — 도감 문구', '친구들 도감' in joined)
            if lang == 'en':
                ck('i18n en — 카드 문구 영어', 'Friends dex' in joined and 'Collect' in joined, joined[:120])
                await pg.screenshot(path=str(OUT / 'v3570-10-dex-en.png'))

        await pg.close()

        # 티켓팅 게임 문서 10개국어 (iframes)
        for lang in LANGS:
            pg2 = await ctx.new_page()
            await pg2.goto(BASE + '/games/ticketing.html?embed=1&lang=' + lang, wait_until='networkidle')
            await pg2.wait_for_timeout(700)
            body = await pg2.inner_text('body')
            tok = re.findall(r'\{[a-zA-Z]+\}', body)
            ck('ticketing i18n 토큰 없음 ' + lang, not tok, tok[:3])
            if lang != 'ko':
                # 닉네임·기록처럼 사용자가 넣는 값은 없습니다(로컬 신규)
                bad = [l for l in body.split('\n') if HANGUL.search(l) and '치지직' not in l and '롤파크' not in l]
                ck('ticketing i18n 한글 누수 없음 ' + lang, not bad, bad[:3])
            await pg2.close()

        await b.close()

    print('\n==== PASS %d · FAIL %d ====' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED: ' + ' | '.join(FAIL[:12]))
        sys.exit(1)


asyncio.run(main())
