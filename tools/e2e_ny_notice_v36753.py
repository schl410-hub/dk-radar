#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 v3.67.53 — 🎉 2027 새해 인사 팝업(#nyPop) Playwright E2E

    python3 tools/e2e_ny_notice_v36753.py

검증
  1) 레이아웃: 390×844 다크/화이트 · 360×640 · PC 1280×800 — 내부 스크롤 0 · 가로 넘침 0 · 잘림 0 · 화면 밖 0
     · 6인 콜라주 사진 비율 2048/1708 유지(크롭 0) · naturalWidth 2048
  2) 10개국어(ko·en·ja·zh·tw·vi·es·pt·th·id): 한국어 잔존 0(비ko) · 넘침/잘림 0 · alt/aria 번역
  3) 닫기 경로: 닫기 · ✕ · 배경 · Esc → 닫힘 · dk.signal.ny.hide 저장 안 함(이번 세션만) · 새로고침 뒤 다시 뜸
  4) [오늘 하루 보지 않기] → dk.signal.ny.hide = KST 오늘 날짜 · 새로고침 뒤 안 뜸
  5) 노출 기간: KST 2027-01-01 00:00:00 ~ 2027-01-03 23:59:59 — 전(12-31 23:59:59)·후(01-04 00:00:00)에는 안 뜸
  6) 진입 팝업 체인: … → mvNoticePop → 닫으면 → nyPop (한 번에 하나만)
  7) 콘솔·페이지 오류 / 4xx·5xx 없음
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

NODE_BIN = '/workspace/work/.node/node-v20.18.1-linux-x64/bin'
if os.path.isdir(NODE_BIN) and NODE_BIN not in os.environ.get('PATH', ''):
    os.environ['PATH'] = NODE_BIN + ':' + os.environ.get('PATH', '')
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = int(os.environ.get('DK_E2E_PORT', '8798'))
BASE = "http://127.0.0.1:%d" % PORT
SHOT_DIR = os.environ.get("DK_SHOT_DIR", "/workspace/downloads/dk-signal/v36753")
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
    log = open("/workspace/tmp/dev%d-nynotice.log" % PORT, "wb")
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(100):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


# 앞선 진입 팝업은 모두 본 것으로 시드 → 2027 새해 인사 팝업이 첫 팝업이 됩니다.
SEED_ALL_PRIOR = {
    'sup_hide': 'dk.signal.supPop.hide',
    'sup_last': 'dk.signal.supPop.lastHour',
    'vote_hide': 'dk.signal.votePop.hide',
    'up_hide': 'dk.signal.update.hideUntil',
    'apklaunch_seen': 'dk.signal.apklaunch.seen',
    'apkup_hide': 'dk.signal.apkup.hideUntil',
    'wk_seen': 'dk.signal.weekly.pop.seen',
    'wk_open_seen': 'dk.signal.weekly.pop.openSeen',
    'aram_seen': 'dk.signal.aramnotice.seen',
    'mv_seen': 'dk.signal.mvnotice.seen',
}


def seed_script(until=None):
    """until: 이 키까지는 '봤음'으로 시드하고 그 뒤(체인 뒤쪽)는 비워 둡니다.
    until=None 이면 모든 앞선 팝업을 본 것으로 시드. until='mv' 면 mvNoticePop 이전까지만 시드."""
    order = ['sup', 'vote', 'up', 'apkup', 'apklaunch', 'wk', 'aram', 'mv']
    skip = set()
    if until is not None:
        cut = order.index(until)
        skip = set(order[cut:])
    return """(() => {
  try {
    const skip = new Set(%s);
    const kst = (off) => { const d = new Date(Date.now() + 9 * 3600 * 1000 + off); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
    const today = kst(0);
    const d0 = new Date();
    const devToday = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0');
    if (!skip.has('sup')) { localStorage.setItem('dk.signal.supPop.hide', devToday); }
    if (!skip.has('vote')) { localStorage.setItem('dk.signal.votePop.hide', devToday); }
    if (!skip.has('up')) { localStorage.setItem('dk.signal.update.hideUntil', String(Date.now() + 86400000)); }
    if (!skip.has('apkup')) { localStorage.setItem('dk.signal.apkup.hideUntil', String(Date.now() + 86400000)); }
    if (!skip.has('apklaunch')) { localStorage.setItem('dk.signal.apklaunch.seen', '1'); }
    if (!skip.has('wk')) { localStorage.setItem('dk.signal.weekly.pop.seen', 'W99'); localStorage.setItem('dk.signal.weekly.pop.openSeen', 'W99'); }
    if (!skip.has('aram')) { localStorage.setItem('dk.signal.aramnotice.seen', 'aram-26744'); }
    if (!skip.has('mv')) { localStorage.setItem('dk.signal.mvnotice.seen', 'mv-26752'); }
  } catch (e) {}
})();""" % json.dumps(sorted(skip))


SEED_SKIP_PRIOR = seed_script(None)

VISIBLE_MODALS_JS = """() => Array.from(document.querySelectorAll('.lg-modal'))
  .filter(m => !m.hidden && getComputedStyle(m).display !== 'none')
  .map(m => m.id)"""

LAYOUT_JS = r"""() => {
  const q = s => document.querySelector(s);
  const qa = s => Array.from(document.querySelectorAll(s));
  const modal = q('#nyPop');
  const sheet = q('#nySheet');
  const sr = sheet.getBoundingClientRect();
  const R = el => { const r = el.getBoundingClientRect(); return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
  const img = q('#nyPop .ny-hero img');
  const hero = q('#nyPop .ny-hero');
  const out = {
    hidden: modal.hidden,
    display: getComputedStyle(modal).display,
    viewport: { w: innerWidth, h: innerHeight },
    sheet: R(sheet),
    innerScroll: sheet.scrollHeight - sheet.clientHeight,
    scrollH: sheet.scrollHeight, clientH: sheet.clientHeight,
    docOverflowX: document.documentElement.scrollWidth - innerWidth,
    tight: sheet.classList.contains('ny-tight'),
    bodySheet: document.body.classList.contains('is-sheet'),
    badge: q('#nyPop .up-badge').textContent.replace(/\s+/g, ' ').trim(),
    title: q('#nyTitle').textContent.replace(/\s+/g, ' ').trim(),
    sub: q('#nySub').textContent.replace(/\s+/g, ' ').trim(),
    note: q('#nyPop .up-note').textContent.replace(/\s+/g, ' ').trim(),
    noteSpans: qa('#nyPop .up-note span').map(e => e.textContent.trim()),
    btns: qa('#nyPop .up-actions > *').map(b => ({ id: b.id, text: b.textContent.replace(/\s+/g, ' ').trim(), ...R(b) })),
    xAria: q('#nyX').getAttribute('aria-label'),
    imgAlt: img.getAttribute('alt'),
    imgSrc: img.currentSrc || img.src,
    imgComplete: img.complete,
    imgNatural: [img.naturalWidth, img.naturalHeight],
    heroRatio: +(hero.getBoundingClientRect().width / hero.getBoundingClientRect().height).toFixed(4),
    natRatio: +(img.naturalWidth / img.naturalHeight).toFixed(4),
    imgFit: getComputedStyle(img).objectFit,
    accentVar: getComputedStyle(modal).getPropertyValue('--accent').trim(),
    emColor: getComputedStyle(q('#nyPop .ny-em')).color,
    visibleText: sheet.innerText
  };
  out.clippedX = qa('#nyPop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < sr.left - 0.5 || r.right > sr.right + 0.5); }).map(el => el.className || el.tagName);
  out.clippedY = qa('#nyPop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5); }).map(el => el.className || el.tagName);
  out.textClip = qa('#nyPop .up-sheet b, #nyPop .up-sheet span, #nyPop .up-sheet p, #nyPop .up-sheet h2, #nyPop .up-sheet em, #nyPop .up-sheet button')
    .filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1)
    .map(el => ({ cls: el.className || el.tagName, sw: el.scrollWidth, cw: el.clientWidth, text: (el.textContent || '').trim().slice(0, 40) }));
  out.btnOver = qa('#nyPop button').filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id || b.className);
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
            ok = await wait_visible(pg, 'nyPop')
            ck('390×844: 앞선 팝업 시드 뒤 2027 새해 인사 팝업이 바로 뜸', ok, await visible(pg))
            await pg.wait_for_timeout(600)
            L = await pg.evaluate(LAYOUT_JS)
            ck('390×844 다크: 시트 폭 366px · 내부 스크롤 0 · 가로 넘침 0',
               abs(L['sheet']['w'] - 366) <= 1.5 and layout_ok(L),
               {'sheet': L['sheet'], 'scroll': L['innerScroll'], 'docX': L['docOverflowX'], 'tight': L['tight']})
            ck('390×844 다크: 시트 밖 잘림 0 · 글자 잘림 0 · 버튼 넘침 0 · 화면 밖 0',
               not L['clippedX'] and not L['clippedY'] and not L['textClip'] and not L['btnOver'] and not L['sheetOut'],
               {'x': L['clippedX'], 'y': L['clippedY'], 't': L['textClip'], 'b': L['btnOver'], 'out': L['sheetOut']})
            ck('390×844 다크: 배지 🎉 2027 NEW YEAR · 제목 "HAPPY NEW YEAR 2027!"',
               '2027 NEW YEAR' in L['badge'] and '🎉' in L['badge'] and L['title'] == 'HAPPY NEW YEAR 2027!',
               (L['badge'], L['title']))
            ck('390×844 다크: 본문에 6인·씨맥(cvMax) 감독님·딮기 시그널',
               all(x in L['sub'] for x in ['2027년에는 도란', '카나비', '쇼메이커', '스매쉬', '딜라이트', '씨맥(cvMax) 감독님', '딮기 시그널', '🩵']), L['sub'])
            ck('390×844 다크: 안내 2줄(3일간만 보여요 · 기간이 지나면 자동으로 닫혀요)',
               len(L['noteSpans']) == 2 and '2027-01-01 ~ 01-03' in L['noteSpans'][0] and '3일간만' in L['noteSpans'][0]
               and '자동으로 닫혀요' in L['noteSpans'][1], L['noteSpans'])
            ck('390×844 다크: 버튼 2개(오늘 하루 보지 않기 · 닫기)',
               [b['id'] for b in L['btns']] == ['nyHide', 'nyClose']
               and L['btns'][0]['text'] == '오늘 하루 보지 않기' and L['btns'][1]['text'] == '닫기',
               [(b['id'], b['text']) for b in L['btns']])
            ck('390×844 다크: 6인 콜라주 사진 로드(2048×1708) · 비율 유지(크롭 0 · object-fit cover)',
               L['imgComplete'] and L['imgNatural'] == [2048, 1708] and L['imgFit'] == 'cover'
               and abs(L['heroRatio'] - L['natRatio']) < 0.01 and 'assets/newyear-2027-hero.jpg' in L['imgSrc'],
               {'nat': L['imgNatural'], 'ratio': (L['heroRatio'], L['natRatio']), 'src': L['imgSrc'][-60:]})
            ck('390×844 다크: 시그널 민트 포인트(--accent #88DBE1 · .ny-em rgb(136,219,225))',
               L['accentVar'].lower() == '#88dbe1' and L['emColor'].replace(' ', '') == 'rgb(136,219,225)',
               (L['accentVar'], L['emColor']))
            ck('390×844 다크: body.is-sheet · 시트가 화면 안', L['bodySheet'] and not L['sheetOut'], L['sheet'])
            p_mobile = await shoot(pg, 'popup-newyear2027-mobile.png')
            print('SHOT', p_mobile)

            # 화이트 테마
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'white')")
            await pg.wait_for_timeout(400)
            Lw = await pg.evaluate(LAYOUT_JS)
            ck('390×844 화이트: 스크롤 0 · 잘림 0 · 화면 밖 0 · 포인트 #0B6B75',
               layout_ok(Lw) and Lw['accentVar'].lower() == '#0b6b75', {'p': layout_probs(Lw), 'accent': Lw['accentVar']})
            await shoot(pg, 'popup-newyear2027-mobile-white.png')
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'black')")
            await pg.wait_for_timeout(300)

            # 360×640 축소
            await pg.set_viewport_size({'width': 360, 'height': 640})
            await pg.wait_for_timeout(400)
            Ls = await pg.evaluate(LAYOUT_JS)
            ck('360×640: 시트 336px · 스크롤 0 · 잘림 0 · 화면 밖 0 · 사진 비율 유지',
               abs(Ls['sheet']['w'] - 336) <= 1.5 and layout_ok(Ls) and abs(Ls['heroRatio'] - Ls['natRatio']) < 0.01,
               {'sheet': Ls['sheet'], 'p': layout_probs(Ls), 'ratio': (Ls['heroRatio'], Ls['natRatio'])})
            await shoot(pg, 'popup-newyear2027-360x640.png')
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
                if code != 'ko' and any('\uac00' <= ch <= '\ud7a3' for ch in Lg['visibleText'] + Lg['imgAlt'] + Lg['xAria']):
                    probs.append('hangul')
                if code == 'ko' and not ('도란' in Lg['sub'] and '딮기 시그널' in Lg['sub']):
                    probs.append('ko-sub')
                if code != 'ko' and '딮기 시그널' in Lg['visibleText']:
                    probs.append('ko-appname')
                if '오늘 하루 보지 않기' in Lg['visibleText'] and code != 'ko':
                    probs.append('ko-btn')
                if abs(Lg['heroRatio'] - Lg['natRatio']) >= 0.01:
                    probs.append('ratio')
                lang_info[code] = {'tight': Lg['tight'], 'h': Lg['sheet']['h'], 'scroll': Lg['innerScroll'],
                                   'title': Lg['title'], 'hide': Lg['btns'][0]['text'], 'close': Lg['btns'][1]['text']}
                if probs:
                    lang_bad.append('%s: %s' % (code, ', '.join(probs)))
                if code in ('en', 'ja', 'th', 'zh', 'es'):
                    await shoot(pg, 'popup-newyear2027-mobile-%s.png' % code)
            ck('10개국어: 번역·한국어 잔존 0 · 넘침/잘림/스크롤 0 (ko/en/ja/zh/tw/vi/es/pt/th/id)',
               not lang_bad, ' | '.join(lang_bad[:6]))
            ck('10개국어: 제목 전 언어 "HAPPY NEW YEAR 2027!" 동일',
               all(lang_info[c]['title'] == 'HAPPY NEW YEAR 2027!' for c in LANGS),
               {c: lang_info[c]['title'] for c in ('en', 'ja', 'th')})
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
            okp = await wait_visible(pgp, 'nyPop')
            ck('PC 1280×800: 2027 새해 인사 팝업 노출', okp, await visible(pgp))
            await pgp.wait_for_timeout(550)
            Lp = await pgp.evaluate(LAYOUT_JS)
            ck('PC 1280×800: 시트 436px 이하 · 가운데 정렬 · 스크롤/잘림/넘침 0',
               Lp['sheet']['w'] <= 436.5 and abs((Lp['sheet']['l'] + Lp['sheet']['r']) / 2 - 640) <= 2 and layout_ok(Lp),
               {'sheet': Lp['sheet'], 'p': layout_probs(Lp)})
            p_desktop = await shoot(pgp, 'popup-newyear2027-desktop.png')
            print('SHOT', p_desktop)
            ck('PC 1280×800: 콘솔·오류 없음', not errsp, errsp[:4])
            await ctxp.close()

            # ─────────────── 4) 버튼 2개 · 닫기 경로 ───────────────
            opts = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                        locale='ko-KR', timezone_id='Asia/Seoul', user_agent=ANDROID_UA)

            async def fresh_seeded(ctx_opts=opts, init_js=SEED_SKIP_PRIOR):
                c = await br.new_context(**ctx_opts)
                await c.add_init_script(init_js)
                p = await c.new_page()
                errlist = []
                watch(p, errlist)
                await p.goto(BASE + '/index.html', wait_until='load')
                await wait_visible(p, 'nyPop')
                await p.wait_for_timeout(400)
                return c, p, errlist

            async def ls(page, key):
                return await page.evaluate("(k) => localStorage.getItem(k)", key)

            _c0 = await br.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul')
            _p0 = await _c0.new_page()
            kst_today = await _p0.evaluate("""() => { const d = new Date(Date.now() + 9 * 3600 * 1000); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }""")
            await _c0.close()
            ck('오늘 KST 날짜가 노출 기간(2027-01-01 ~ 01-03) 안', '2027-01-01' <= kst_today <= '2027-01-03', kst_today)

            # [닫기] — 이번 세션만 · 저장값 없음 · 새로고침하면 다시 뜸
            c, p, e1 = await fresh_seeded()
            await p.click('#nyClose')
            await p.wait_for_timeout(350)
            ck('[닫기] 팝업 닫힘 · dk.signal.ny.hide 저장 안 함 · is-sheet 해제',
               (await visible(p)) == [] and (await ls(p, 'dk.signal.ny.hide')) is None
               and (await p.evaluate("() => document.body.classList.contains('is-sheet')")) is False, await visible(p))
            await p.reload(wait_until='load')
            ok_re = await wait_visible(p, 'nyPop')
            ck('[닫기] 새로고침 뒤 다시 뜸(이번 세션만 닫힘)', ok_re, await visible(p))
            ck('[닫기] 콘솔·오류 없음', not e1, e1[:4])
            await c.close()

            # ✕
            c, p, _ = await fresh_seeded()
            await p.click('#nyX')
            await p.wait_for_timeout(300)
            ck('[✕] 닫힘 · 저장값 없음', (await visible(p)) == [] and (await ls(p, 'dk.signal.ny.hide')) is None, await visible(p))
            await c.close()

            # 배경
            c, p, _ = await fresh_seeded()
            await p.click('#nyVeil', position={'x': 12, 'y': 12})
            await p.wait_for_timeout(300)
            ck('[배경(#nyVeil)] 닫힘 · 저장값 없음', (await visible(p)) == [] and (await ls(p, 'dk.signal.ny.hide')) is None, await visible(p))
            await c.close()

            # Esc
            c, p, _ = await fresh_seeded()
            await p.keyboard.press('Escape')
            await p.wait_for_timeout(300)
            ck('[Esc] 닫힘 · 저장값 없음', (await visible(p)) == [] and (await ls(p, 'dk.signal.ny.hide')) is None, await visible(p))
            await c.close()

            # [오늘 하루 보지 않기] → dk.signal.ny.hide = KST 오늘 날짜 · 새로고침 뒤 안 뜸
            c, p, e2 = await fresh_seeded()
            await p.click('#nyHide')
            await p.wait_for_timeout(350)
            hide_val = await ls(p, 'dk.signal.ny.hide')
            ck('[오늘 하루 보지 않기] 닫힘 · dk.signal.ny.hide = KST 오늘 날짜(%s)' % kst_today,
               (await visible(p)) == [] and hide_val == kst_today, hide_val)
            await p.reload(wait_until='load')
            await p.wait_for_timeout(2600)
            ck('[오늘 하루 보지 않기] 새로고침 뒤 다시 안 뜸', (await visible(p)) == [], await visible(p))
            # 저장값이 '어제' 날짜면 오늘은 다시 뜬다
            await p.evaluate("() => localStorage.setItem('dk.signal.ny.hide', '2026-12-31')")
            await p.reload(wait_until='load')
            ok_next = await wait_visible(p, 'nyPop')
            ck('[오늘 하루 보지 않기] 저장값이 어제 날짜면 오늘 다시 뜸', ok_next, await visible(p))
            ck('[오늘 하루 보지 않기] 콘솔·오류 없음', not e2, e2[:4])
            await c.close()

            # ─────────────── 5) 노출 기간 (KST 2027-01-01 00:00:00 ~ 2027-01-03 23:59:59) ───────────────
            # Date.now 만 고정해 기간 경계를 검사합니다.
            async def at_time(iso_js):
                c = await br.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
                await c.add_init_script("(() => { const FIXED = %s; Date.now = () => FIXED; })();" % iso_js)
                await c.add_init_script(SEED_SKIP_PRIOR)
                p = await c.new_page()
                await p.goto(BASE + '/index.html', wait_until='load')
                await p.wait_for_timeout(2600)
                v = await visible(p)
                await c.close()
                return v

            v_before = await at_time("Date.parse('2026-12-31T12:00:00+09:00')")
            ck('기간 전(2026-12-31 12:00 KST): 안 뜸', 'nyPop' not in v_before, v_before)
            v_start = await at_time("Date.parse('2027-01-01T00:00:00+09:00')")
            ck('기간 시작(2027-01-01 00:00:00 KST): 뜸', v_start == ['nyPop'], v_start)
            v_end = await at_time("Date.parse('2027-01-04T00:00:00+09:00') - 1000")
            ck('기간 끝(2027-01-03 23:59:59 KST): 뜸', 'nyPop' in v_end, v_end)
            v_after = await at_time("Date.parse('2027-01-04T00:00:00+09:00')")
            ck('기간 후(2027-01-04 00:00:00 KST): 안 뜸', 'nyPop' not in v_after, v_after)

            # ─────────────── 6) 진입 팝업 체인: mvNoticePop → 닫으면 → nyPop ───────────────
            SEED_UNTIL_MV = seed_script('mv')
            ctxc = await br.new_context(viewport={'width': 1280, 'height': 800}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
            await ctxc.add_init_script(SEED_UNTIL_MV)
            pgc = await ctxc.new_page()
            errsc = []
            watch(pgc, errsc)
            await pgc.goto(BASE + '/index.html', wait_until='load')
            ok1 = await wait_visible(pgc, 'mvNoticePop')
            v1 = await visible(pgc)
            ck('[체인] 멀티뷰 출시 안내 팝업이 먼저 뜨고 한 번에 하나만', ok1 and v1 == ['mvNoticePop'], v1)
            await pgc.click('#mvNoticeClose')
            ok2 = await wait_visible(pgc, 'nyPop')
            v2 = await visible(pgc)
            ck('[체인] 멀티뷰 안내를 닫으면 이어서 2027 새해 인사 팝업(한 번에 하나만)', ok2 and v2 == ['nyPop'], v2)
            await pgc.click('#nyClose')
            await pgc.wait_for_timeout(500)
            ck('[체인] 새해 인사 팝업을 닫으면 더 뜨는 팝업 없음', (await visible(pgc)) == [], await visible(pgc))
            ck('[체인] 콘솔·오류 없음', not errsc, errsc[:4])
            await ctxc.close()

            await br.close()
    finally:
        if srv:
            srv.terminate()

    print('\n== e2e v3.67.53 newyear 2027 notice ==')
    print('%d passed, %d failed' % (len(PASS), len(FAIL)))
    if FAIL:
        print('failed: ' + ' | '.join(FAIL))
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
