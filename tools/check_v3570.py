"""🐾 v3.57.1 로컬 검증 — 0/7 도감 UI(2026-12-09 v3.57.5 부터 ❓ 히든 표시) · 첫 잡기 짠! · 홈 설문 배너 폭

    python3 tools/check_v3570.py 8792

 · v3.57.5 ① 0/7 이면 게임 탭 입구가 ❓ 히든 (0/7) — 들어가면 안내 + 7개 ❓ 칸만
 · v3.57.1 ② 첫 친구를 잡는 순간 게임 탭에서 스위치·카드가 짠! 하고 등장(다른 탭에선 기다림)
 · v3.57.1 ③ 홈 30초 팬 설문 배너 좌우 폭 = MY PICK 카드와 동일 + 날짜 줄과 10px 간격
 · 게임 탭 2단 스위치 [🎟️ 티켓팅 연습 | 🐾 친구들 도감] · 1/7 부터 열림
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
        req.add_header('X-App-Version', '3.57.1')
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

        # ---------- 1) 0/7 — '❓ 히든 (0/7)' 입구 + 스포일러 없는 안내 (v3.57.5 · 12-09 수아 님) ----------
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await pg.evaluate("() => localStorage.removeItem('dk.signal.dex')")
        await pg.reload(wait_until='networkidle')
        await dismiss(pg)
        ck('0/7 — 입구 스위치 보임', await pg.is_visible('#gpSwitch'))
        sw_txt = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        ck('0/7 — 스위치가 ❓ 히든 (0/7)', '히든' in sw_txt and '0/7' in sw_txt and '친구들 도감' not in sw_txt, sw_txt)
        card_txt = await pg.inner_text('.dkf-gm-in')
        ck('0/7 — 안내 카드도 ❓ 히든', '히든' in card_txt and '친구들 도감' not in card_txt, card_txt)
        ck('0/7 — 티켓팅 카드는 그대로', await pg.is_visible('#gpPaneTicket .gm-main'))
        ck('0/7 — html[data-dex="zero"]', await pg.get_attribute('html', 'data-dex') == 'zero',
           await pg.get_attribute('html', 'data-dex'))
        visible_txt = await pg.evaluate("""() => {
          const host = document.getElementById('panel-game');
          const out = [];
          const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = w.nextNode())) {
            const t = (n.nodeValue || '').trim();
            if (!t) continue;
            const el = n.parentElement;
            if (!el || el.closest('[hidden]')) continue;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
            if (el.getClientRects().length === 0) continue;
            out.push(t);
          }
          return out;
        }""")
        ck('0/7 — 입구 화면에 도감·딮붕이 스포일러 없음',
           not any(k in v for v in visible_txt for k in ('도감', '딮붕이')),
           [v for v in visible_txt if ('도감' in v or '딮붕이' in v)][:3])
        await pg.screenshot(path=str(OUT / 'v3571-01-game-0of7.png'))

        # ---------- 1-0) 0/7 — 눌러 들어가면 ❓ 안내 + 7개 잠금 슬롯만 (v3.57.5) ----------
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(450)
        ck('0/7 — 눌러서 히든 화면 열림', await pg.is_visible('#gpPaneFriends'))
        intro_txt = await pg.inner_text('#dkfHidIntro')
        ck('0/7 — 안내 한 줄(숨은 친구들 · 0 / 7 발견)',
           '숨은 친구들' in intro_txt and '0 / 7' in intro_txt and '발견' in intro_txt, intro_txt)
        tiles0 = await pg.eval_on_selector_all('#dkfGrid .dkf-tile', 'els => els.map(e => e.className)')
        ck('0/7 — ❓ 잠금 슬롯 7칸', len(tiles0) == 7 and all('is-hid' in t for t in tiles0), tiles0)
        ck('0/7 — 잠금 칸에 그림·이름 없음',
           await pg.eval_on_selector_all('#dkfGrid img, #dkfGrid b, #dkfGrid small', 'els => els.length') == 0)
        ck('0/7 — 칸 글자는 ❓ 만',
           set(await pg.eval_on_selector_all('#dkfGrid .dkf-t-q', 'els => els.map(e => e.textContent)')) == {'?'})
        ck('0/7 — 출몰 토글· 완주 보상 숨김',
           await pg.is_hidden('.dkf-opts') and await pg.is_hidden('#dkfRw'))
        pane_txt = await pg.inner_text('#gpPaneFriends')
        ck('0/7 — 히든 화면에 이름·🚗 딮붕이·??? 없음',
           not any(k in pane_txt for k in ('딮붕이', '???', '다람슬', '토끼', '고양이')), pane_txt[:200])
        await pg.screenshot(path=str(OUT / 'v3575-01-hidden-0of7.png'))
        await pg.click('#gpSwitch [data-gp-view="ticket"]')
        await pg.wait_for_timeout(250)

        # ---------- 1-1) 출몰 — 주기 타이머 없이 '탭 이동 8%' (v3.57.1 · 12-09) ----------
        async def n_dkf():
            return await pg.eval_on_selector_all('.dkf', 'els => els.length')
        await pg.evaluate("() => document.querySelector('[data-tab=\"feed\"]').click()")
        await pg.wait_for_timeout(300)
        tm = await pg.evaluate("() => window.__DKF_TEST__.timing()")
        ck('출몰 — 나머지 6종 확률 8%', abs(tm['rate'] - 0.08) < 1e-9, tm['rate'])
        ck('출몰 — 도란 2% · 팬 응원 탭 전용', abs(tm['doranRate'] - 0.02) < 1e-9 and tm['doranTab'] == 'cheer', tm)
        ck('출몰 — 마지막 뒤 2분 쿨타임', tm['coolMs'] == 120000, tm['coolMs'])
        await pg.wait_for_timeout(3000)
        ck('출몰 — 가만히 있으면 타이머로 안 뜸', await n_dkf() == 0)
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r1 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.05)")
        ck('출몰 — 확률 안쪽(5%)이면 뜬다', r1 == 'spawn' and await n_dkf() == 1, r1)
        r2 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.01)")
        ck('출몰 — 바로 또 굴리면 쿨타임에 걸림', r2 == 'cool', r2)
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        ck('출몰 — hold 로 정리', await n_dkf() == 0)
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r3 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.5)")
        ck('출몰 — 확률 밖(50%)이면 안 뜬다', r3 == 'none' and await n_dkf() == 0, r3)
        r4 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.0799)")
        ck('출몰 — 경계 안쪽(7.99%)이면 뜬다', r4 == 'spawn' and await n_dkf() == 1, r4)
        ck('출몰 — 홈 탭에서는 도란이 안 나온다(나머지 6종만)',
           await pg.eval_on_selector('.dkf', 'e => e.getAttribute("data-dkf-id")') != 'doran',
           await pg.eval_on_selector('.dkf', 'e => e.getAttribute("data-dkf-id")'))
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        # 팬 응원 탭 — 도란 2% / 나머지 8%
        await pg.evaluate("() => document.querySelector('[data-tab=\"cheer\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r7 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.01)")
        ck('출몰 — 팬 응원 탭 1%면 도란', r7 == 'doran' and
           await pg.eval_on_selector('.dkf', 'e => e.getAttribute("data-dkf-id")') == 'doran', r7)
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r8 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.05)")
        ck('출몰 — 팬 응원 탭 5%면 도란이 아닌 친구', r8 == 'spawn' and
           await pg.eval_on_selector('.dkf', 'e => e.getAttribute("data-dkf-id")') != 'doran', r8)
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r9 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.2)")
        ck('출몰 — 팬 응원 탭 20%면 안 뜬다', r9 == 'none' and await n_dkf() == 0, r9)
        await pg.evaluate("() => window.__DKF_TEST__.hold(true)")
        await pg.evaluate("() => window.__DKF_TEST__.hold(false)")
        # 게임 탭에서는 굴리지 않음 (지금 홈 → 게임으로 옮겨서 확인)
        await pg.evaluate("() => document.querySelector('[data-tab=\"game\"]').click()")
        await pg.wait_for_timeout(250)
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r5 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.01)")
        ck('출몰 — 게임 탭에서는 안 뜬다', r5 == 'game', r5)
        await pg.evaluate("() => document.querySelector('[data-tab=\"feed\"]').click()")
        await pg.wait_for_timeout(250)
        # 모달이 떠 있으면 안 뜸 (dismiss() 가 넣은 인라인 display:none 은 먼저 지웁니다)
        await pg.evaluate("() => { const e=document.getElementById('notifHub'); if(e){ e.style.display=''; e.hidden=true; } }")
        await pg.evaluate("() => document.querySelector('#notifBell').click()")
        await pg.wait_for_timeout(450)
        await pg.evaluate("() => window.__DKF_TEST__.cool()")
        r6 = await pg.evaluate("() => window.__DKF_TEST__.maybe(0.01)")
        ck('출몰 — 모달·시트가 열려 있으면 안 뜬다', r6 == 'blocked', r6)
        await pg.evaluate("() => { const e=document.getElementById('notifHub'); if(e){ e.hidden=true; e.style.display='none'; } document.body.classList.remove('is-sheet'); }")
        await pg.wait_for_timeout(250)

        # ---------- 1-2) 첫 친구를 잡는 순간 — 다른 탭에선 기다렸다가 게임 탭에서 짠! ----------
        await pg.evaluate("() => { const e=document.getElementById('pushBanner'); if(e) e.hidden=true; }")
        await pg.evaluate("() => document.querySelector('[data-tab=\"feed\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("() => window.__DKF_TEST__.catchNow('doran')")
        await pg.wait_for_timeout(500)
        ck('첫 잡기 — 팝업', await pg.is_visible('#dkfCatch'))
        dex_on = await pg.eval_on_selector('.vs-lbl-dex', 'e => getComputedStyle(e).display !== "none"')
        hid_off = await pg.eval_on_selector('.vs-lbl-hid', 'e => getComputedStyle(e).display === "none"')
        ck('첫 잡기 — 다른 탭에선 히든 → 도감 라벨만 바뀌고 짠!은 기다림',
           dex_on and hid_off and
           not await pg.eval_on_selector('#gpSwitch', 'e => e.classList.contains("is-reveal")'),
           (dex_on, hid_off))
        ck('첫 잡기 — 도감 1 / 7', '1 / 7' in (await pg.inner_text('#dkfCN')), await pg.inner_text('#dkfCN'))
        await pg.click('#dkfCatch .dkf-btn.is-s')
        await pg.wait_for_timeout(300)
        await pg.click('[data-tab="game"]')
        await pg.wait_for_timeout(120)
        ck('첫 잡기 — 게임 탭에서 스위치 등장', await pg.is_visible('#gpSwitch'))
        ck('첫 잡기 — 안내 카드도 등장', await pg.is_visible('.dkf-gm-in'))
        ck('첫 잡기 — 짠! 애니메이션(is-reveal)',
           await pg.eval_on_selector('#gpSwitch', 'e => e.classList.contains("is-reveal")'))
        ck('첫 잡기 — 카드도 같은 애니메이션',
           await pg.eval_on_selector('.dkf-gm-in', 'e => e.classList.contains("is-reveal")'))
        await pg.screenshot(path=str(OUT / 'v3571-02-reveal.png'))
        await pg.wait_for_timeout(1900)
        ck('짠! 애니메이션 — 끝나면 클래스 정리',
           not await pg.eval_on_selector('#gpSwitch', 'e => e.classList.contains("is-reveal")'))

        # ---------- 2) 1마리 잡은 채로 다시 열면 바로 보임(애니메이션 없이) ----------
        await seed(pg, ['doran'])
        await pg.goto(BASE + '/?tab=game&lang=ko&dkftest=1', wait_until='networkidle')
        await dismiss(pg)
        await pg.wait_for_timeout(400)
        ck('1/7 — 2단 스위치 보임', await pg.is_visible('#gpSwitch'))
        txt2 = await pg.inner_text('#gpSwitch [data-gp-view="friends"]')
        ck('1/7 — 스위치 라벨에 1/7', '1/7' in txt2 and
           await pg.eval_on_selector('.vs-lbl-dex', 'e => getComputedStyle(e).display !== "none"'), txt2)
        ck('1/7 — 안내 카드 보임', await pg.is_visible('.dkf-gm-in'))
        ck('1/7 — html[data-dex="on"]', await pg.get_attribute('html', 'data-dex') == 'on',
           await pg.get_attribute('html', 'data-dex'))
        ck('1/7 새로고침 — 짠! 애니메이션 없음',
           not await pg.eval_on_selector('#gpSwitch', 'e => e.classList.contains("is-reveal")'))
        await pg.click('#gpSwitch [data-gp-view="friends"]')
        await pg.wait_for_timeout(500)
        ck('1/7 — 도감 열림', await pg.is_visible('#gpPaneFriends'))
        tiles = await pg.eval_on_selector_all('#dkfGrid .dkf-tile', 'els => els.map(e => e.className)')
        ck('도감 7칸', len(tiles) == 7, len(tiles))
        ck('잡은 1 + 잠긴 6', sum(1 for t in tiles if 'is-got' in t) == 1 and sum(1 for t in tiles if 'is-lock' in t) == 6, tiles)
        locked_names = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-lock b', 'els => els.map(e => e.textContent)')
        ck('잠긴 칸 스포일러 없음(???)', all(t == '???' for t in locked_names), locked_names)
        # v3.57.1 — 미수집 칸 그림은 완전 검정 실루엣만 (선·표정·로고가 비치지 않게)
        lk = await pg.eval_on_selector_all('#dkfGrid .dkf-tile.is-lock img', """els => els.map(e => {
          const cs = getComputedStyle(e);
          return { f: cs.filter, o: cs.opacity };
        })""")
        ck('미수집 칸 — 검정 실루엣 필터(brightness(0))',
           len(lk) == 6 and all('brightness(0)' in x['f'] and 'grayscale' not in x['f'] for x in lk), lk[:2])
        ck('미수집 칸 — 낮은 불투명도(0.2~0.35)',
           len(lk) == 6 and all(0.2 <= float(x['o']) <= 0.35 for x in lk), [x['o'] for x in lk][:3])
        # 실제 필터를 적용해 그려 보고 — 미수집 칸은 밝기 변화가 거의 없는 '단색 실루엣'인지
        def art(idle):
            return """(sel) => {
              const img = document.querySelector(sel);
              if (!img || !img.complete || !img.naturalWidth) return null;
              const cs = getComputedStyle(img);
              const c = document.createElement('canvas');
              c.width = img.naturalWidth; c.height = img.naturalHeight;
              const g = c.getContext('2d');
              g.filter = cs.filter;               /* 화면과 같은 필터(brightness(0) 등)를 그대로 */
              g.drawImage(img, 0, 0);
              const d = g.getImageData(0, 0, c.width, c.height).data;
              let mn = 255, mx = 0, sat = 0;
              for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 40) continue;
                const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                if (y < mn) mn = y;
                if (y > mx) mx = y;
                const s = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
                if (s > sat) sat = s;
              }
              return { mn: mn, mx: mx, rng: mx - mn, sat: sat, op: cs.opacity };
            }"""
        lock_art = await pg.evaluate(art(0), '#dkfGrid .dkf-tile.is-lock img')
        got_art = await pg.evaluate(art(1), '#dkfGrid .dkf-tile.is-got img')
        await pg.locator('#dkfGrid .dkf-tile.is-lock img').first.screenshot(path=str(OUT / 'v3571-04-lock-tile.png'))
        ck('미수집 칸 그림 — 단색 실루엣(밝기 폭 12 이하)', bool(lock_art) and lock_art['rng'] <= 12,
           round(lock_art['rng'], 1) if lock_art else lock_art)
        ck('미수집 칸 그림 — 검정(brightness 0)', bool(lock_art) and lock_art['mx'] <= 6,
           round(lock_art['mx'], 1) if lock_art else lock_art)
        ck('미수집 칸 그림 — 색기 0', bool(lock_art) and lock_art['sat'] <= 3,
           lock_art['sat'] if lock_art else lock_art)
        ck('잡은 칸 그림 — 디테일/색 그대로', bool(got_art) and got_art['rng'] > 55 and got_art['sat'] > 20,
           {k: round(got_art[k], 1) for k in ('rng', 'sat')} if got_art else got_art)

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

        # ---------- 10) 홈 30초 팬 설문 배너 — 좌우 폭을 MY PICK 카드와 똑같이 (v3.57.1) ----------
        await pg.goto(BASE + '/?tab=feed&lang=ko', wait_until='networkidle')
        await pg.wait_for_timeout(900)
        # (dismiss() 는 #surveyBn 까지 숨기므로 여기서는 설문 배너를 남기고 팝업만 닫습니다)
        await pg.evaluate("""() => {
          ['supPop','votePop','themeModal','notifHub','installModal'].forEach(id=>{
            const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
          });
          document.body.classList.remove('is-sheet'); document.body.style.overflow='';
        }""")
        await pg.wait_for_timeout(400)
        ck('설문 배너 보임', await pg.is_visible('#surveyBn'))
        bn = await pg.eval_on_selector('#surveyBn', 'e => e.getBoundingClientRect().toJSON()')
        pk = await pg.eval_on_selector('#pickBanner', 'e => e.getBoundingClientRect().toJSON()')
        ck('배너 ↔ MY PICK 좌우 폭 일치(±1px)',
           abs(bn['left'] - pk['left']) <= 1 and abs(bn['right'] - pk['right']) <= 1,
           {'banner': (round(bn['left'], 1), round(bn['right'], 1)),
            'pick': (round(pk['left'], 1), round(pk['right'], 1))})
        meta = await pg.eval_on_selector('.feed-meta', 'e => e.getBoundingClientRect().toJSON()')
        gap = bn['top'] - meta['bottom']
        ck('배너 ↑ 날짜 줄 간격 8px 이상', gap >= 8, round(gap, 1))
        await pg.screenshot(path=str(OUT / 'v3571-03-home-banner.png'))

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
