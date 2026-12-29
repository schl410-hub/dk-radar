#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 v3.67.52 — 🎥 멀티뷰 탭 출시 안내 팝업(#mvNoticePop) Playwright E2E + 시안 캡처

    python3 tools/e2e_mv_notice_v36752.py

캡처(기본 저장 위치: downloads/dk-signal/v36752/)
  · popup-multiview-mobile.png   — 390×844 @2x (다크 · 한국어)
  · popup-multiview-desktop.png  — 1280×800 (다크 · 한국어)
  · popup-multiview-mobile-en.png · -ja.png · -th.png · -white.png · -360x640.png (검증용 추가)

검증
  1) 레이아웃: 390×844 다크/화이트 · 360×640 · PC 1280×800 — 내부 스크롤 0 · 가로 넘침 0 · 잘림 0 · 화면 밖 0
  2) 10개국어(ko·en·ja·zh·tw·vi·es·pt·th·id): 한국어 잔존 0(비ko) · 넘침/잘림 0 · 선수 이름 언어별 표기
  3) 버튼 2개: [닫기] → seen 저장 · [🎥 멀티뷰 보러 가기] → 팝업 닫고 멀티뷰 탭 이동(switchTab('multiview'))
  4) 닫기 경로: 닫기 · ✕ · 배경 · Esc → dk.signal.mvnotice.seen = 'mv-26752' · 새로고침 뒤 다시 안 뜸
  5) 진입 팝업 체인(한 번에 하나만): … → aramNoticePop → 닫으면 → mvNoticePop
  6) 콘솔·페이지 오류 / 4xx·5xx 없음
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

NODE_BIN = '/workspace/work/.node/node-v20.18.1-linux-x64/bin'
if os.path.isdir(NODE_BIN) and NODE_BIN not in os.environ.get('PATH', ''):
    os.environ['PATH'] = NODE_BIN + ':' + os.environ.get('PATH', '')
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = int(os.environ.get('DK_E2E_PORT', '8797'))
BASE = "http://127.0.0.1:%d" % PORT
SHOT_DIR = os.environ.get("DK_SHOT_DIR", "/workspace/downloads/dk-signal/v36752")
ANDROID_UA = ("Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
PC_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open():
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", PORT))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ, PORT=str(PORT), DK_FIXTURE="none", DK_SOLO_FIXTURE="1", DK_LIVE_FAKE="off",
               DK_ALLOW_MEMORY_STORE="1")
    os.makedirs("/workspace/tmp", exist_ok=True)
    log = open("/workspace/tmp/dev%d-mvnotice.log" % PORT, "wb")
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(100):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


# 앞선 진입 팝업은 모두 본 것으로 시드 → 멀티뷰 출시 안내 팝업이 첫 팝업이 됩니다.
SEED_SKIP_PRIOR = """(() => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('dk.signal.supPop.hide', today);
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.apklaunch.seen', '1');
    localStorage.setItem('dk.signal.apkup.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.weekly.pop.seen', 'W99');
    localStorage.setItem('dk.signal.weekly.pop.openSeen', 'W99');
    localStorage.setItem('dk.signal.aramnotice.seen', 'aram-26744');
  } catch (e) {}
})();"""

VISIBLE_MODALS_JS = """() => Array.from(document.querySelectorAll('.lg-modal'))
  .filter(m => !m.hidden && getComputedStyle(m).display !== 'none')
  .map(m => m.id)"""

LAYOUT_JS = r"""() => {
  const q = s => document.querySelector(s);
  const qa = s => Array.from(document.querySelectorAll(s));
  const modal = q('#mvNoticePop');
  const sheet = q('#mvNoticeSheet');
  const sr = sheet.getBoundingClientRect();
  const R = el => { const r = el.getBoundingClientRect(); return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
  const out = {
    hidden: modal.hidden,
    display: getComputedStyle(modal).display,
    viewport: { w: innerWidth, h: innerHeight },
    sheet: R(sheet),
    innerScroll: sheet.scrollHeight - sheet.clientHeight,
    scrollH: sheet.scrollHeight, clientH: sheet.clientHeight,
    docOverflowX: document.documentElement.scrollWidth - innerWidth,
    tight: sheet.classList.contains('mvn-tight'),
    bodySheet: document.body.classList.contains('is-sheet'),
    badge: q('#mvNoticePop .up-badge').textContent.replace(/\s+/g, ' ').trim(),
    title: q('#mvnTitle').textContent.replace(/\s+/g, ' ').trim(),
    sub: q('#mvnSub').textContent.replace(/\s+/g, ' ').trim(),
    pvCap: q('#mvNoticePop .mvn-pv-cap').textContent.replace(/\s+/g, ' ').trim(),
    names: qa('#mvNoticePop .mvn-nm').map(e => e.textContent.trim()),
    avs: qa('#mvNoticePop .mvn-av').map(e => e.textContent.trim()),
    rows: qa('#mvNoticePop .up-row .up-tx b').map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    rowSubs: qa('#mvNoticePop .up-row .up-tx span').map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    note: q('#mvNoticePop .up-note').textContent.replace(/\s+/g, ' ').trim(),
    btns: qa('#mvNoticePop .up-actions > *').map(b => ({ id: b.id, text: b.textContent.replace(/\s+/g, ' ').trim(), ...R(b) })),
    accentVar: getComputedStyle(modal).getPropertyValue('--accent').trim(),
    emColor: getComputedStyle(q('#mvNoticePop .mvn-em')).color,
    visibleText: sheet.innerText
  };
  out.clippedX = qa('#mvNoticePop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < sr.left - 0.5 || r.right > sr.right + 0.5); }).map(el => el.className || el.tagName);
  out.clippedY = qa('#mvNoticePop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5); }).map(el => el.className || el.tagName);
  out.textClip = qa('#mvNoticePop .up-sheet b, #mvNoticePop .up-sheet span, #mvNoticePop .up-sheet p, #mvNoticePop .up-sheet h2, #mvNoticePop .up-sheet em, #mvNoticePop .up-sheet button')
    .filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1)
    .map(el => ({ cls: el.className || el.tagName, sw: el.scrollWidth, cw: el.clientWidth, text: (el.textContent || '').trim().slice(0, 40) }));
  out.btnOver = qa('#mvNoticePop button').filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id || b.className);
  out.sheetOut = sr.left < -0.5 || sr.right > innerWidth + 0.5 || sr.top < -0.5 || sr.bottom > innerHeight + 0.5;
  return out;
}"""


async def wait_visible(page, modal_id, timeout=12.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            ids = await page.evaluate(VISIBLE_MODALS_JS)
            if ids == [modal_id]:
                return True
            if modal_id in ids:
                await page.wait_for_timeout(120)
                continue
        except Exception:
            pass
        await page.wait_for_timeout(140)
    return False


async def visible(page):
    try:
        return await page.evaluate(VISIBLE_MODALS_JS)
    except Exception:
        return []


async def shoot(page, name):
    os.makedirs(SHOT_DIR, exist_ok=True)
    p = os.path.join(SHOT_DIR, name)
    await page.screenshot(path=p)
    return p


def layout_ok(L):
    return (L['innerScroll'] <= 0 and L['docOverflowX'] <= 0 and not L['clippedX'] and not L['clippedY']
            and not L['textClip'] and not L['btnOver'] and not L['sheetOut'])


def layout_probs(L):
    probs = []
    if L['hidden']: probs.append('hidden')
    if L['innerScroll'] > 0: probs.append('scroll=%s' % L['innerScroll'])
    if L['docOverflowX'] > 0: probs.append('docX=%s' % L['docOverflowX'])
    if L['clippedX']: probs.append('clipX=%s' % L['clippedX'][:2])
    if L['clippedY']: probs.append('clipY=%s' % L['clippedY'][:2])
    if L['textClip']: probs.append('text=%s' % L['textClip'][:2])
    if L['btnOver']: probs.append('btn=%s' % L['btnOver'][:2])
    if L['sheetOut']: probs.append('out')
    return probs


async def main():
    srv = start_server()
    os.makedirs(SHOT_DIR, exist_ok=True)
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])

            def watch(page, bucket):
                page.on('pageerror', lambda e: bucket.append('pageerror: ' + str(e)[:200]))
                page.on('console', lambda m: bucket.append('console: ' + m.text[:200]) if m.type == 'error' else None)
                page.on('response', lambda r: bucket.append('%d %s' % (r.status, r.url)) if r.status >= 400 else None)

            # ─────────────── 1) 모바일 390×844 @2x (Android UA) ───────────────
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True,
                                       has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=ANDROID_UA)
            await ctx.add_init_script(SEED_SKIP_PRIOR)
            pg = await ctx.new_page()
            errs = []
            watch(pg, errs)
            await pg.goto(BASE + '/index.html', wait_until='load')
            ok = await wait_visible(pg, 'mvNoticePop')
            ck('390×844: 앞선 팝업 시드 뒤 멀티뷰 출시 안내 팝업이 바로 뜸', ok, await visible(pg))
            await pg.wait_for_timeout(600)
            L = await pg.evaluate(LAYOUT_JS)
            ck('390×844 다크: 시트 폭 366px · 내부 스크롤 0 · 가로 넘침 0',
               abs(L['sheet']['w'] - 366) <= 1.5 and layout_ok(L),
               {'sheet': L['sheet'], 'scroll': L['innerScroll'], 'docX': L['docOverflowX'], 'tight': L['tight']})
            ck('390×844 다크: 시트 밖 잘림 0 · 글자 잘림 0 · 버튼 넘침 0 · 화면 밖 0',
               not L['clippedX'] and not L['clippedY'] and not L['textClip'] and not L['btnOver'] and not L['sheetOut'],
               {'x': L['clippedX'], 'y': L['clippedY'], 't': L['textClip'], 'b': L['btnOver'], 'out': L['sheetOut']})
            ck('390×844 다크: 배지 NEW · MULTIVIEW · 제목 "멀티뷰 탭이 새로 열렸어요!"',
               'NEW · MULTIVIEW' in L['badge'] and L['title'] == '🎥 멀티뷰 탭이 새로 열렸어요!',
               (L['badge'], L['title']))
            ck('390×844 다크: 부제에 5인 이름 · SOOP 방송 앱 안에서 바로',
               all(n in L['sub'] for n in ['도란', '카나비', '쇼메이커', '스매쉬', '딜라이트', 'SOOP', '앱 안에서 바로']), L['sub'])
            ck('390×844 다크: 미리보기 카드 캡션 · 5인 타일(도란·카나비·쇼메이커·스매쉬·딜라이트) · 45초 자동 갱신',
               '멀티뷰 미리보기' in L['pvCap'] and '45초마다 자동 갱신' in L['pvCap']
               and L['names'] == ['도란', '카나비', '쇼메이커', '스매쉬', '딜라이트']
               and L['avs'] == ['도', '카', '쇼', '스', '딜'], (L['pvCap'], L['names'], L['avs']))
            ck('390×844 다크: 핵심 3줄(한 화면에 · 2분할/2×2 · PC 크롬 확장 준비 중 · 45초마다 자동 감지)',
               len(L['rows']) == 3 and '한 화면에' in L['rows'][0] and '2분할' in L['rows'][1] and '바둑판 2×2' in L['rows'][1]
               and '크롬 확장' in L['rows'][2] and '45초마다 자동 감지' in L['rowSubs'][1]
               and '통합 채팅' in L['rowSubs'][2] and '번역' in L['rowSubs'][2] and '음량' in L['rowSubs'][2] and '싱크' in L['rowSubs'][2],
               (L['rows'], L['rowSubs']))
            ck('390×844 다크: 버튼 2개(닫기 · 🎥 멀티뷰 보러 가기)',
               [b['id'] for b in L['btns']] == ['mvNoticeClose', 'mvNoticeGo']
               and L['btns'][0]['text'] == '닫기' and '멀티뷰 보러 가기' in L['btns'][1]['text'], [(b['id'], b['text']) for b in L['btns']])
            ck('390×844 다크: 시그널 민트 포인트(--accent #88DBE1 · .mvn-em rgb(136,219,225))',
               L['accentVar'].lower() == '#88dbe1' and L['emColor'].replace(' ', '') == 'rgb(136,219,225)',
               (L['accentVar'], L['emColor']))
            ck('390×844 다크: body.is-sheet · 시트가 화면 안', L['bodySheet'] and not L['sheetOut'], L['sheet'])
            p_mobile = await shoot(pg, 'popup-multiview-mobile.png')
            print('SHOT', p_mobile)

            # 화이트 테마
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'white')")
            await pg.wait_for_timeout(400)
            Lw = await pg.evaluate(LAYOUT_JS)
            ck('390×844 화이트: 스크롤 0 · 잘림 0 · 화면 밖 0 · 포인트 #0B6B75',
               layout_ok(Lw) and Lw['accentVar'].lower() == '#0b6b75', {'p': layout_probs(Lw), 'accent': Lw['accentVar']})
            await shoot(pg, 'popup-multiview-mobile-white.png')
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'black')")
            await pg.wait_for_timeout(300)

            # 360×640 축소
            await pg.set_viewport_size({'width': 360, 'height': 640})
            await pg.wait_for_timeout(400)
            Ls = await pg.evaluate(LAYOUT_JS)
            ck('360×640: 시트 336px · 스크롤 0 · 잘림 0 · 화면 밖 0',
               abs(Ls['sheet']['w'] - 336) <= 1.5 and layout_ok(Ls),
               {'sheet': Ls['sheet'], 'p': layout_probs(Ls)})
            await shoot(pg, 'popup-multiview-360x640.png')
            await pg.set_viewport_size({'width': 390, 'height': 844})
            await pg.wait_for_timeout(350)

            # ─────────────── 2) 10개국어 (390×844) ───────────────
            lang_bad = []
            lang_info = {}
            for code in LANGS:
                await pg.evaluate("(c) => window.I18N.setLang(c, { persist: false })", code)
                await pg.wait_for_timeout(700)
                Lg = await pg.evaluate(LAYOUT_JS)
                probs = layout_probs(Lg)
                if code != 'ko' and any('\uac00' <= ch <= '\ud7a3' for ch in Lg['visibleText']):
                    probs.append('hangul')
                if code == 'ko' and Lg['names'] != ['도란', '카나비', '쇼메이커', '스매쉬', '딜라이트']:
                    probs.append('names=%s' % Lg['names'])
                if code != 'ko' and Lg['names'] != ['Doran', 'Kanavi', 'ShowMaker', 'Smash', 'Delight']:
                    probs.append('names=%s' % Lg['names'])
                if '멀티뷰 보러 가기' in Lg['visibleText'] and code != 'ko':
                    probs.append('ko-cta')
                lang_info[code] = {'tight': Lg['tight'], 'h': Lg['sheet']['h'], 'scroll': Lg['innerScroll'],
                                   'title': Lg['title'], 'go': Lg['btns'][1]['text'] if len(Lg['btns']) > 1 else ''}
                if probs:
                    lang_bad.append('%s: %s' % (code, ', '.join(probs)))
                if code in ('en', 'ja', 'th', 'zh', 'es'):
                    await shoot(pg, 'popup-multiview-mobile-%s.png' % code)
            ck('10개국어: 번역·선수 이름·한국어 잔존 0 · 넘침/잘림/스크롤 0 (ko/en/ja/zh/tw/vi/es/pt/th/id)',
               not lang_bad, ' | '.join(lang_bad[:6]))
            ck('en/ja 넘침 확인: en·ja 모두 스크롤 0 · 잘림 0', not any(x.startswith('en:') or x.startswith('ja:') for x in lang_bad),
               {k: lang_info[k] for k in ('en', 'ja')})
            print('LANG-INFO', json.dumps(lang_info, ensure_ascii=False))
            await pg.evaluate("() => window.I18N.setLang('ko', { persist: false })")
            await pg.wait_for_timeout(350)
            ck('390×844: 콘솔·페이지 오류 / 4xx·5xx 없음', not errs, errs[:4])
            await ctx.close()

            # ─────────────── 3) PC 1280×800 ───────────────
            ctxp = await br.new_context(viewport={'width': 1280, 'height': 800}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
            await ctxp.add_init_script(SEED_SKIP_PRIOR)
            pgp = await ctxp.new_page()
            errsp = []
            watch(pgp, errsp)
            await pgp.goto(BASE + '/index.html', wait_until='load')
            okp = await wait_visible(pgp, 'mvNoticePop')
            ck('PC 1280×800: 멀티뷰 출시 안내 팝업 노출', okp, await visible(pgp))
            await pgp.wait_for_timeout(550)
            Lp = await pgp.evaluate(LAYOUT_JS)
            ck('PC 1280×800: 시트 436px 이하 · 가운데 정렬 · 스크롤/잘림/넘침 0',
               Lp['sheet']['w'] <= 436.5 and abs((Lp['sheet']['l'] + Lp['sheet']['r']) / 2 - 640) <= 2 and layout_ok(Lp),
               {'sheet': Lp['sheet'], 'p': layout_probs(Lp)})
            p_desktop = await shoot(pgp, 'popup-multiview-desktop.png')
            print('SHOT', p_desktop)
            ck('PC 1280×800: 콘솔·오류 없음', not errsp, errsp[:4])
            await ctxp.close()

            # ─────────────── 4) 버튼 2개 · 닫기 경로 ───────────────
            async def fresh_seeded(ctx_opts):
                c = await br.new_context(**ctx_opts)
                await c.add_init_script(SEED_SKIP_PRIOR)
                p = await c.new_page()
                errlist = []
                watch(p, errlist)
                await p.goto(BASE + '/index.html', wait_until='load')
                await wait_visible(p, 'mvNoticePop')
                await p.wait_for_timeout(400)
                return c, p, errlist

            opts = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                        locale='ko-KR', timezone_id='Asia/Seoul', user_agent=ANDROID_UA)

            async def ls(page, key):
                return await page.evaluate("(k) => localStorage.getItem(k)", key)

            # [🎥 멀티뷰 보러 가기] → 팝업 닫고 멀티뷰 탭 이동
            c, p, e0 = await fresh_seeded(opts)
            await p.click('#mvNoticeGo')
            await p.wait_for_timeout(900)
            go_state = await p.evaluate("""() => ({
              modals: Array.from(document.querySelectorAll('.lg-modal')).filter(m => !m.hidden && getComputedStyle(m).display !== 'none').map(m => m.id),
              seen: localStorage.getItem('dk.signal.mvnotice.seen'),
              tabOn: (document.querySelector('.tab.is-active') || {}).getAttribute ? document.querySelector('.tab.is-active').getAttribute('data-tab') : '',
              mvPanelHidden: document.querySelector('#panel-multiview').hidden,
              mvPanelActive: document.querySelector('#panel-multiview').classList.contains('is-active'),
              mvRootText: (document.querySelector('#mvRoot').innerText || '').slice(0, 120),
              bodySheet: document.body.classList.contains('is-sheet'),
              search: location.search,
              tabBtnOn: !!document.querySelector('.tab[data-tab="multiview"].is-active')
            })""")
            ck('[멀티뷰 보러 가기] seen 저장 · 팝업 닫힘 · 멀티뷰 탭으로 이동(switchTab) · 7탭 버튼 활성',
               go_state['seen'] == 'mv-26752' and go_state['modals'] == [] and go_state['tabOn'] == 'multiview'
               and go_state['mvPanelHidden'] is False and go_state['mvPanelActive'] and go_state['tabBtnOn']
               and go_state['bodySheet'] is False and 'tab=multiview' in go_state['search'],
               go_state)
            await shoot(p, 'popup-multiview-go-tab.png')
            await p.reload(wait_until='load')
            await p.wait_for_timeout(2200)
            ck('[멀티뷰 보러 가기] 새로고침 뒤 팝업 다시 안 뜸', (await visible(p)) == [], await visible(p))
            ck('[멀티뷰 보러 가기] 콘솔·오류 없음', not e0, e0[:4])
            await c.close()

            # [닫기]
            c, p, e1 = await fresh_seeded(opts)
            await p.click('#mvNoticeClose')
            await p.wait_for_timeout(350)
            ck('[닫기] 팝업 닫힘 · seen=mv-26752 · is-sheet 해제',
               (await visible(p)) == [] and (await ls(p, 'dk.signal.mvnotice.seen')) == 'mv-26752'
               and (await p.evaluate("() => document.body.classList.contains('is-sheet')")) is False, await visible(p))
            await p.reload(wait_until='load')
            await p.wait_for_timeout(2200)
            ck('[닫기] 새로고침 뒤 다시 안 뜸', (await visible(p)) == [], await visible(p))
            await c.close()

            # ✕
            c, p, _ = await fresh_seeded(opts)
            await p.click('#mvNoticeX')
            await p.wait_for_timeout(300)
            ck('[✕] 닫힘 · seen=mv-26752', (await visible(p)) == [] and (await ls(p, 'dk.signal.mvnotice.seen')) == 'mv-26752', await visible(p))
            await c.close()

            # 배경
            c, p, _ = await fresh_seeded(opts)
            await p.click('#mvNoticeVeil', position={'x': 12, 'y': 12})
            await p.wait_for_timeout(300)
            ck('[배경(#mvNoticeVeil)] 닫힘 · seen=mv-26752', (await visible(p)) == [] and (await ls(p, 'dk.signal.mvnotice.seen')) == 'mv-26752', await visible(p))
            await c.close()

            # Esc
            c, p, _ = await fresh_seeded(opts)
            await p.keyboard.press('Escape')
            await p.wait_for_timeout(300)
            ck('[Esc] 닫힘 · seen=mv-26752', (await visible(p)) == [] and (await ls(p, 'dk.signal.mvnotice.seen')) == 'mv-26752', await visible(p))
            await c.close()

            # ─────────────── 5) 진입 팝업 체인: aramNoticePop → 닫으면 → mvNoticePop ───────────────
            SEED_UNTIL_ARAM = SEED_SKIP_PRIOR.replace("localStorage.setItem('dk.signal.aramnotice.seen', 'aram-26744');", "")
            ctxc = await br.new_context(viewport={'width': 1280, 'height': 800}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
            await ctxc.add_init_script(SEED_UNTIL_ARAM)
            pgc = await ctxc.new_page()
            errsc = []
            watch(pgc, errsc)
            await pgc.goto(BASE + '/index.html', wait_until='load')
            ok1 = await wait_visible(pgc, 'aramNoticePop')
            v1 = await visible(pgc)
            ck('[체인] 칼바람 공지 팝업이 먼저 뜨고 한 번에 하나만', ok1 and v1 == ['aramNoticePop'], v1)
            await pgc.click('#arnClose')
            ok2 = await wait_visible(pgc, 'mvNoticePop')
            v2 = await visible(pgc)
            ck('[체인] 칼바람 공지를 닫으면 이어서 멀티뷰 출시 안내 팝업(한 번에 하나만)', ok2 and v2 == ['mvNoticePop'], v2)
            ck('[체인] 콘솔·오류 없음', not errsc, errsc[:4])
            await ctxc.close()

            await br.close()
    finally:
        if srv:
            srv.terminate()

    print('\n== e2e v3.67.52 multiview notice ==')
    print('%d passed, %d failed' % (len(PASS), len(FAIL)))
    if FAIL:
        print('failed: ' + ' | '.join(FAIL))
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
