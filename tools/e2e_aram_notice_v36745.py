#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 v3.67.45 — ❄️ 칼바람 나락 업데이트 공지 팝업(#aramNoticePop · A안) Playwright E2E

    node tools/dev_server.js 대신 이 스크립트가 DK_SOLO_FIXTURE=1 · DK_FIXTURE=none 로 직접 띄웁니다.
      python3 tools/e2e_aram_notice_v36745.py

검증
  1) 시안(A안) 레이아웃 · 색:
       · 390×844 모바일 다크/화이트, 360×640 축소, PC 1280×900
       · 얼음파랑 포인트(--accent #8FD4FF / 화이트 #0C4C74) · 미리보기 카드(전체 20 · 솔랭 10 · ❄️ 칼바람 10 / 증강 칼바람 조이 · 칼바람 아지르)
       · 시트 안 스크롤 0 · 가로 넘침 0 · 시트 밖 잘림 0 · 글자 잘림 0 · 버튼 넘침 0
       · 10개국어: 문구가 모두 번역되고(한국어 잔존 0) 챔피언 이름이 화면 언어로 바뀌며, 어떤 언어도 넘침·잘림 0
  2) 진입 팝업 체인(한 번에 하나만):
       · 안드로이드 웹 첫 방문: … → apkLaunchPop → aramNoticePop (닫으면 이어서)
       · PC 첫 방문: … → aramNoticePop
       · DKAndroid(최신 v1.0.2 — 업데이트 없음): apkUpPop 을 건너뛰고 aramNoticePop (끊김 없이 이어짐)
       · DKAndroid(구버전 v1.0.0): apkUpPop → 닫으면 → aramNoticePop
       · 모든 단계에서 동시에 보이는 .lg-modal 은 정확히 1개
  3) 버튼 3종 + 닫기 경로:
       · [닫기] · ✕ · 배경(#aramNoticeVeil) · Esc → dk.signal.aramnotice.seen = 'aram-26744' · 새로고침 뒤 다시 안 뜸
       · [다시 보지 않기] → dk.signal.aramnotice.hideAll = '1' (영구 숨김 · seen 을 지워도 안 뜸)
       · [❄️ 전적·기록 바로가기 ›] → seen 저장 + 전적·기록 > 솔로랭크 탭으로 이동
  4) 콘솔·페이지 오류 / 4xx·5xx 없음
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = int(os.environ.get('DK_E2E_PORT', '8795'))
BASE = "http://127.0.0.1:%d" % PORT
SHOT_DIR = os.environ.get("DK_SHOT_DIR", "/workspace/tmp/aram-notice-shots")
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
    log = open("/workspace/tmp/dev%d-aramnotice.log" % PORT, "wb")
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(100):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


SEED_SKIP_PRIOR = """(() => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem('dk.signal.supPop.hide', today);
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.apklaunch.seen', '1');
    localStorage.setItem('dk.signal.apkup.hideUntil', String(Date.now() + 86400000));
    localStorage.setItem('dk.signal.weekly.pop.seen', 'W99');
    localStorage.setItem('dk.signal.weekly.pop.openSeen', 'W99');
  } catch (e) {}
})();"""

VISIBLE_MODALS_JS = """() => Array.from(document.querySelectorAll('.lg-modal'))
  .filter(m => !m.hidden && getComputedStyle(m).display !== 'none')
  .map(m => m.id)"""

LAYOUT_JS = r"""() => {
  const q = s => document.querySelector(s);
  const qa = s => Array.from(document.querySelectorAll(s));
  const modal = q('#aramNoticePop');
  const sheet = q('#aramNoticeSheet');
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
    tight: sheet.classList.contains('arn-tight'),
    bodySheet: document.body.classList.contains('is-sheet'),
    title: q('#arnTitle').textContent.replace(/\s+/g, ' ').trim(),
    sub: q('#arnSub').textContent.replace(/\s+/g, ' ').trim(),
    pvCap: q('.arn-pv-cap').textContent.replace(/\s+/g, ' ').trim(),
    emColor: getComputedStyle(q('.arn-em')).color,
    accentVar: getComputedStyle(modal).getPropertyValue('--accent').trim(),
    ctaBg: getComputedStyle(q('#arnGo')).backgroundImage,
    btns: qa('#aramNoticePop .up-actions > *, #aramNoticePop .arn-cta > *').map(b => ({ id: b.id, text: b.textContent.replace(/\s+/g, ' ').trim(), ...R(b) })),
    chips: qa('#aramNoticePop .arn-chips .rp-chip').map(c => ({ text: c.textContent.replace(/\s+/g, ' ').trim(), ...R(c), over: c.scrollWidth - c.clientWidth })),
    rows: qa('#aramNoticePop .arn-row').map(r => ({ text: r.textContent.replace(/\s+/g, ' ').trim(), ...R(r), over: r.scrollWidth - r.clientWidth })),
    champs: [q('#arnChamp1').textContent, q('#arnChamp2').textContent],
    visibleText: sheet.innerText
  };
  out.clippedX = qa('#aramNoticePop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < sr.left - 0.5 || r.right > sr.right + 0.5); }).map(el => el.className || el.tagName);
  out.clippedY = qa('#aramNoticePop .up-sheet *').filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5); }).map(el => el.className || el.tagName);
  out.textClip = qa('#aramNoticePop .up-sheet b, #aramNoticePop .up-sheet span, #aramNoticePop .up-sheet p, #aramNoticePop .up-sheet h2, #aramNoticePop .up-sheet em, #aramNoticePop .up-sheet button')
    .filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1)
    .map(el => ({ cls: el.className || el.tagName, sw: el.scrollWidth, cw: el.clientWidth, text: (el.textContent || '').trim().slice(0, 40) }));
  out.btnOver = qa('#aramNoticePop button, #aramNoticePop .rp-chip, #aramNoticePop .si-mode').filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id || (b.className || b.tagName));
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
                # 다른 팝업이 같이 떠 있으면 잠시 더 기다려 봄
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


async def wait_any_modal(page, timeout=12.0):
    end = time.time() + timeout
    while time.time() < end:
        ids = await visible(page)
        if ids:
            return ids
        await page.wait_for_timeout(140)
    return []


async def close_current_popup(page):
    """지금 보이는 진입 팝업 하나를 '닫기'로 닫습니다 (다음 팝업이 이어서 뜨게)."""
    ids = await visible(page)
    if not ids:
        return None
    m = ids[0]
    if m == 'supPop':
        await page.click('#supPopDone')
    elif m == 'votePop':
        await page.click('#votePopDone')
    elif m == 'upPop':
        await page.click('#upPopOk')
    elif m == 'apkUpPop':
        await page.click('#apkUpClose')
    elif m == 'apkLaunchPop':
        await page.click('#apkLaunchClose')
    elif m == 'aramNoticePop':
        await page.click('#arnClose')
    elif m == 'wkPop':
        await page.click('#wkPopClose')
    else:
        await page.evaluate("(id) => { var e = document.getElementById(id); if (e) e.hidden = true; }", m)
    await page.wait_for_timeout(450)
    return m


async def run_chain(page, label, expect_aram=True):
    """첫 방문 → 팝업을 하나씩 닫으며 체인을 따라가 시퀀스를 기록합니다."""
    seq = []
    only_one = True
    end = time.time() + 14.0
    while time.time() < end:
        ids = await wait_any_modal(page, timeout=3.0)
        if not ids:
            await page.wait_for_timeout(400)
            ids = await visible(page)
            if not ids:
                break
        if len(ids) != 1:
            only_one = False
        seq.append(ids[0])
        if ids[0] == 'aramNoticePop':
            break
        await close_current_popup(page)
        await page.wait_for_timeout(500)
    ck('[%s] 체인: 한 번에 팝업 1개만' % label, only_one, seq)
    ck('[%s] 체인: 마지막에 aramNoticePop' % label, seq and seq[-1] == 'aramNoticePop', ' → '.join(seq))
    return seq


async def dismiss_reload_chain(page, label):
    """새로고침 뒤 남은 진입 팝업(예: 2번째 서포트)을 닫으며 칼바람 공지가 다시 안 뜨는지 확인합니다."""
    seen = []
    end = time.time() + 12.0
    while time.time() < end:
        ids = await wait_any_modal(page, timeout=2.5)
        if not ids:
            break
        seen.append(ids[0])
        if ids[0] == 'aramNoticePop':
            break
        await close_current_popup(page)
        await page.wait_for_timeout(400)
    return seen


async def shoot(page, name):
    os.makedirs(SHOT_DIR, exist_ok=True)
    p = os.path.join(SHOT_DIR, name)
    await page.screenshot(path=p)
    return p


async def main():
    srv = start_server()
    os.makedirs(SHOT_DIR, exist_ok=True)
    all_errs = []
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])

            def watch(page, bucket):
                page.on('pageerror', lambda e: bucket.append('pageerror: ' + str(e)[:200]))
                page.on('console', lambda m: bucket.append('console: ' + m.text[:200]) if m.type == 'error' else None)
                page.on('response', lambda r: bucket.append('%d %s' % (r.status, r.url)) if r.status >= 400 else None)

            # ─────────────── 1) 레이아웃: 390×844 다크/화이트 · 360×640 · PC 1280 ───────────────
            # 1-a. 모바일 390×844 (안드로이드 UA · 이전 팝업은 모두 본 것으로 시드 → 칼바람 공지가 첫 팝업)
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True,
                                       has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=ANDROID_UA)
            await ctx.add_init_script(SEED_SKIP_PRIOR)
            pg = await ctx.new_page()
            errs = []
            watch(pg, errs)
            await pg.goto(BASE + '/index.html', wait_until='load')
            ok = await wait_visible(pg, 'aramNoticePop')
            ck('390×844: 시드 뒤 칼바람 공지가 바로 뜸', ok, await visible(pg))
            await pg.wait_for_timeout(500)
            L = await pg.evaluate(LAYOUT_JS)
            ck('390×844 다크: 시트 366px · 높이 575.8px(A안 시안)', abs(L['sheet']['w'] - 366) <= 1.5 and abs(L['sheet']['h'] - 575.8) <= 14, L['sheet'])
            ck('390×844 다크: 내부 스크롤 0 · 가로 넘침 0', L['innerScroll'] <= 0 and L['docOverflowX'] <= 0, (L['innerScroll'], L['docOverflowX']))
            ck('390×844 다크: 시트 밖 잘림 0 · 글자 잘림 0 · 버튼 넘침 0 · 화면 밖 0',
               not L['clippedX'] and not L['clippedY'] and not L['textClip'] and not L['btnOver'] and not L['sheetOut'],
               {'x': L['clippedX'], 'y': L['clippedY'], 't': L['textClip'], 'b': L['btnOver'], 'out': L['sheetOut']})
            ch = [c['text'] for c in L['chips']]
            ck('390×844 다크: 제목·부제·미리보기 캡션 시안 그대로',
               '칼바람 나락도' in L['title'] and '이제 딮기 시그널에서!' in L['title'] and '칼바람 나락을 지원해요' in L['sub'] and
               '전적·기록 미리보기 · 스매쉬' in L['pvCap'] and '❄️ 칼바람 10' in L['pvCap'],
               (L['title'], L['sub'], L['pvCap']))
            ck('390×844 다크: 미리보기 칩(전체 20 · 솔랭 10 · ❄️ 칼바람 10)',
               len(ch) == 3 and '전체' in ch[0] and '20' in ch[0] and '솔랭' in ch[1] and '10' in ch[1] and '❄️' in ch[2] and '칼바람' in ch[2] and '10' in ch[2],
               ch)
            ck('390×844 다크: 행 문구(증강 칼바람 · 조이 / 칼바람 · 아지르) · 시간',
               '증강 칼바람' in L['rows'][0]['text'] and '조이' in L['rows'][0]['text'] and '12.21. 02:18 · 12:59' in L['rows'][0]['text'] and
               '아지르' in L['rows'][1]['text'] and '6.24. 00:00 · 28:56' in L['rows'][1]['text'], [r['text'] for r in L['rows']])
            ck('390×844 다크: 얼음파랑 포인트(--accent #8FD4FF · .arn-em rgb(143,212,255))',
               L['accentVar'].lower() == '#8fd4ff' and L['emColor'].replace(' ', '') == 'rgb(143,212,255)', (L['accentVar'], L['emColor']))
            ck('390×844 다크: 버튼 3종(다시 보지 않기 · 닫기 · ❄️ 전적·기록 바로가기 ›)',
               len(L['btns']) == 3 and [b['id'] for b in L['btns']] == ['arnNever', 'arnClose', 'arnGo'] and
               L['btns'][0]['text'] == '다시 보지 않기' and L['btns'][1]['text'] == '닫기' and
               '❄️' in L['btns'][2]['text'] and '전적·기록 바로가기' in L['btns'][2]['text'] and '›' in L['btns'][2]['text'],
               [(b['id'], b['text']) for b in L['btns']])
            ck('390×844 다크: body.is-sheet · 시트가 화면 안', L['bodySheet'] and not L['sheetOut'], L['sheet'])
            await shoot(pg, 'v36745-aram-notice-390-dark.png')

            # 화이트 테마
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'white')")
            await pg.wait_for_timeout(350)
            Lw = await pg.evaluate(LAYOUT_JS)
            ck('390×844 화이트: 내부 스크롤 0 · 잘림 0 · 화면 밖 0',
               Lw['innerScroll'] <= 0 and not Lw['clippedX'] and not Lw['clippedY'] and not Lw['textClip'] and not Lw['btnOver'] and not Lw['sheetOut'] and Lw['docOverflowX'] <= 0,
               {'s': Lw['innerScroll'], 'x': Lw['clippedX'], 'y': Lw['clippedY'], 't': Lw['textClip'], 'b': Lw['btnOver']})
            ck('390×844 화이트: 포인트 #0C4C74 · 강조 글자 rgba(12,76,116)',
               Lw['accentVar'].lower() == '#0c4c74' and Lw['emColor'].replace(' ', '') == 'rgb(12,76,116)', (Lw['accentVar'], Lw['emColor']))
            await shoot(pg, 'v36745-aram-notice-390-white.png')
            await pg.evaluate("() => document.documentElement.setAttribute('data-base', 'black')")
            await pg.wait_for_timeout(250)

            # 360×640 축소
            await pg.set_viewport_size({'width': 360, 'height': 640})
            await pg.wait_for_timeout(350)
            Ls = await pg.evaluate(LAYOUT_JS)
            ck('360×640: 시트 336px · 높이 ≤ 470px(축소) · 스크롤 0 · 잘림 0',
               abs(Ls['sheet']['w'] - 336) <= 1.5 and Ls['sheet']['h'] <= 470 and Ls['innerScroll'] <= 0 and not Ls['clippedX'] and not Ls['clippedY'] and not Ls['textClip'] and not Ls['btnOver'] and not Ls['sheetOut'] and Ls['docOverflowX'] <= 0,
               {'sheet': Ls['sheet'], 'scroll': Ls['innerScroll'], 't': Ls['textClip'], 'x': Ls['clippedX'], 'y': Ls['clippedY'], 'b': Ls['btnOver']})
            await shoot(pg, 'v36745-aram-notice-360x640.png')
            await pg.set_viewport_size({'width': 390, 'height': 844})
            await pg.wait_for_timeout(300)

            # 10개국어 (390×844)
            lang_bad = []
            for code in LANGS:
                await pg.evaluate("(c) => window.I18N.setLang(c, { persist: false })", code)
                await pg.wait_for_timeout(650)
                Lg = await pg.evaluate(LAYOUT_JS)
                probs = []
                if Lg['hidden']: probs.append('hidden')
                if Lg['innerScroll'] > 0: probs.append('scroll=%s' % Lg['innerScroll'])
                if Lg['docOverflowX'] > 0: probs.append('docX=%s' % Lg['docOverflowX'])
                if Lg['clippedX']: probs.append('clipX=%s' % Lg['clippedX'][:2])
                if Lg['clippedY']: probs.append('clipY=%s' % Lg['clippedY'][:2])
                if Lg['textClip']: probs.append('text=%s' % Lg['textClip'][:2])
                if Lg['btnOver']: probs.append('btn=%s' % Lg['btnOver'][:2])
                if Lg['sheetOut']: probs.append('out')
                if code != 'ko' and any('\uac00' <= ch <= '\ud7a3' for ch in Lg['visibleText']): probs.append('hangul')
                if code == 'en' and not (Lg['champs'] == ['Zoe', 'Azir']): probs.append('champs=%s' % Lg['champs'])
                if code == 'ja' and not (Lg['champs'] == ['ゾーイ', 'アジール']): probs.append('champs=%s' % Lg['champs'])
                if code == 'zh' and not (Lg['champs'] == ['暮光星灵', '沙漠皇帝']): probs.append('champs=%s' % Lg['champs'])
                if probs: lang_bad.append('%s: %s' % (code, ', '.join(probs)))
                if code in ('en', 'th', 'zh'):
                    await shoot(pg, 'v36745-aram-notice-390-%s.png' % code)
            ck('10개국어: 번역·챔피언 이름·넘침/잘림 0 (ko/en/ja/zh/tw/vi/es/pt/th/id)', not lang_bad, ' | '.join(lang_bad[:6]))
            await pg.evaluate("() => window.I18N.setLang('ko', { persist: false })")
            await pg.wait_for_timeout(300)
            ck('390×844: 콘솔·페이지 오류 / 4xx·5xx 없음', not errs, errs[:4])
            await ctx.close()

            # 1-b. PC 1280×900
            ctxp = await br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
            await ctxp.add_init_script(SEED_SKIP_PRIOR)
            pgp = await ctxp.new_page()
            errsp = []
            watch(pgp, errsp)
            await pgp.goto(BASE + '/index.html', wait_until='load')
            okp = await wait_visible(pgp, 'aramNoticePop')
            ck('PC 1280×900: 칼바람 공지 노출', okp, await visible(pgp))
            await pgp.wait_for_timeout(450)
            Lp = await pgp.evaluate(LAYOUT_JS)
            ck('PC 1280×900: 시트 436px 이하 · 가운데 정렬 · 스크롤/잘림/넘침 0',
               Lp['sheet']['w'] <= 436.5 and abs((Lp['sheet']['l'] + Lp['sheet']['r']) / 2 - 640) <= 2 and Lp['innerScroll'] <= 0 and
               not Lp['clippedX'] and not Lp['clippedY'] and not Lp['textClip'] and not Lp['btnOver'] and not Lp['sheetOut'] and Lp['docOverflowX'] <= 0,
               {'sheet': Lp['sheet'], 't': Lp['textClip'], 'b': Lp['btnOver']})
            await shoot(pgp, 'v36745-aram-notice-pc1280.png')
            ck('PC 1280×900: 콘솔·오류 없음', not errsp, errsp[:4])
            await ctxp.close()

            # ─────────────── 2) 진입 팝업 체인 ───────────────
            # 2-a. 안드로이드 웹 첫 방문 (저장값 없음)
            ctxa = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR',
                                        timezone_id='Asia/Seoul', user_agent=ANDROID_UA)
            pga = await ctxa.new_page()
            errsa = []
            watch(pga, errsa)
            await pga.goto(BASE + '/index.html', wait_until='load')
            seq_a = await run_chain(pga, 'Android 웹 첫 방문')
            ck('[Android 웹 첫 방문] apkLaunchPop 다음에 aramNoticePop',
               seq_a and 'apkLaunchPop' in seq_a and seq_a[-1] == 'aramNoticePop' and seq_a[-2:-1] == ['apkLaunchPop'], ' → '.join(seq_a))
            # 닫고 새로고침 → 칼바람 공지는 다시 안 뜸 (다른 진입 팝업이 남아 있으면 닫아가며 확인)
            await pga.click('#arnClose')
            await pga.wait_for_timeout(350)
            await pga.reload(wait_until='load')
            seen_after = await dismiss_reload_chain(pga, 'Android 웹 reload')
            ck('[Android 웹 첫 방문] 닫은 뒤 새로고침 → aramNoticePop 다시 안 뜸', 'aramNoticePop' not in seen_after, seen_after)
            ck('[Android 웹 첫 방문] 콘솔·오류 없음', not errsa, errsa[:4])
            await ctxa.close()

            # 2-b. PC 첫 방문
            ctxd = await br.new_context(viewport={'width': 1280, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=PC_UA)
            pgd = await ctxd.new_page()
            errsd = []
            watch(pgd, errsd)
            await pgd.goto(BASE + '/index.html', wait_until='load')
            seq_d = await run_chain(pgd, 'PC 첫 방문')
            ck('[PC 첫 방문] apkLaunchPop 없음', 'apkLaunchPop' not in seq_d, ' → '.join(seq_d))
            ck('[PC 첫 방문] 콘솔·오류 없음', not errsd, errsd[:4])
            await ctxd.close()

            # 2-c. DKAndroid 최신 v1.0.2 (업데이트 없음 → apkUpPop 건너뛰고 칼바람 공지로 이어짐)
            ctxn = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR',
                                        timezone_id='Asia/Seoul', user_agent=ANDROID_UA)
            await ctxn.add_init_script("window.DKAndroid = { getAppVersion: function () { return '1.0.2'; } };")
            pgn = await ctxn.new_page()
            errsn = []
            watch(pgn, errsn)
            await pgn.goto(BASE + '/index.html', wait_until='load')
            seq_n = await run_chain(pgn, 'DKAndroid 최신(업데이트 없음)')
            ck('[DKAndroid 최신] apkUpPop 없이 aramNoticePop까지 끊김 없이', 'apkUpPop' not in seq_n and seq_n and seq_n[-1] == 'aramNoticePop', ' → '.join(seq_n))
            await ctxn.close()

            # 2-d. DKAndroid 구버전 v1.0.0 → apkUpPop → 닫으면 aramNoticePop
            ctxo = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR',
                                        timezone_id='Asia/Seoul', user_agent=ANDROID_UA)
            await ctxo.add_init_script("window.DKAndroid = { getAppVersion: function () { return '1.0.0'; } };")
            pgo = await ctxo.new_page()
            errso = []
            watch(pgo, errso)
            await pgo.goto(BASE + '/index.html', wait_until='load')
            seq_o = await run_chain(pgo, 'DKAndroid 구버전 v1.0.0')
            ck('[DKAndroid 구버전] apkUpPop → 닫으면 aramNoticePop',
               'apkUpPop' in seq_o and seq_o and seq_o[-1] == 'aramNoticePop' and seq_o.index('apkUpPop') + 1 == len(seq_o) - 1, ' → '.join(seq_o))
            await ctxo.close()

            # ─────────────── 3) 버튼 3종 · 닫기 경로 ───────────────
            async def fresh_seeded(ctx_opts):
                c = await br.new_context(**ctx_opts)
                await c.add_init_script(SEED_SKIP_PRIOR)
                p = await c.new_page()
                await p.goto(BASE + '/index.html', wait_until='load')
                await wait_visible(p, 'aramNoticePop')
                await p.wait_for_timeout(350)
                return c, p

            opts = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul', user_agent=ANDROID_UA)

            async def ls(page, key):
                return await page.evaluate("(k) => localStorage.getItem(k)", key)

            # [닫기]
            c, p = await fresh_seeded(opts)
            await p.click('#arnClose')
            await p.wait_for_timeout(300)
            ck('[닫기] 팝업 닫힘 · seen=aram-26744 · hideAll 없음 · is-sheet 해제',
               (await visible(p)) == [] and (await ls(p, 'dk.signal.aramnotice.seen')) == 'aram-26744' and (await ls(p, 'dk.signal.aramnotice.hideAll')) is None and
               (await p.evaluate("() => document.body.classList.contains('is-sheet')")) is False, await visible(p))
            await p.reload(wait_until='load')
            await p.wait_for_timeout(1600)
            ck('[닫기] 새로고침 뒤 다시 안 뜸', (await visible(p)) == [], await visible(p))
            await c.close()

            # ✕
            c, p = await fresh_seeded(opts)
            await p.click('#arnX')
            await p.wait_for_timeout(250)
            ck('[✕] 닫힘 · seen=aram-26744', (await visible(p)) == [] and (await ls(p, 'dk.signal.aramnotice.seen')) == 'aram-26744', await visible(p))
            await c.close()

            # 배경
            c, p = await fresh_seeded(opts)
            await p.click('#aramNoticeVeil', position={'x': 12, 'y': 12})
            await p.wait_for_timeout(250)
            ck('[배경(#aramNoticeVeil)] 닫힘 · seen=aram-26744', (await visible(p)) == [] and (await ls(p, 'dk.signal.aramnotice.seen')) == 'aram-26744', await visible(p))
            await c.close()

            # Esc
            c, p = await fresh_seeded(opts)
            await p.keyboard.press('Escape')
            await p.wait_for_timeout(250)
            ck('[Esc] 닫힘 · seen=aram-26744', (await visible(p)) == [] and (await ls(p, 'dk.signal.aramnotice.seen')) == 'aram-26744', await visible(p))
            await c.close()

            # [다시 보지 않기]
            c, p = await fresh_seeded(opts)
            await p.click('#arnNever')
            await p.wait_for_timeout(250)
            hide_all = await ls(p, 'dk.signal.aramnotice.hideAll')
            ck('[다시 보지 않기] 닫힘 · hideAll=1', (await visible(p)) == [] and hide_all == '1', hide_all)
            await p.evaluate("() => localStorage.removeItem('dk.signal.aramnotice.seen')")
            await p.reload(wait_until='load')
            await p.wait_for_timeout(1600)
            ck('[다시 보지 않기] seen 지우고 새로고침해도 영구 숨김', (await visible(p)) == [], await visible(p))
            await c.close()

            # [❄️ 전적·기록 바로가기 ›]
            c, p = await fresh_seeded(opts)
            await p.click('#arnGo')
            await p.wait_for_timeout(600)
            go_state = await p.evaluate("""() => ({
              modals: Array.from(document.querySelectorAll('.lg-modal')).filter(m => !m.hidden && getComputedStyle(m).display !== 'none').map(m => m.id),
              seen: localStorage.getItem('dk.signal.aramnotice.seen'),
              tabOn: (document.querySelector('.tab.is-active') || {}).getAttribute ? document.querySelector('.tab.is-active').getAttribute('data-tab') : '',
              soloPanelHidden: document.querySelector('#panel-solo').hidden,
              soloBtnOn: !!document.querySelector('#matchSwitch [data-match-view="solo"].is-on'),
              soloSelected: document.querySelector('#matchSwitch [data-match-view="solo"]').getAttribute('aria-selected'),
              soloPaneHidden: document.querySelector('#soloPane').hidden,
              bodySheet: document.body.classList.contains('is-sheet'),
              hash: location.hash
            })""")
            ck('[전적·기록 바로가기] seen 저장 · 팝업 닫힘 · 전적·기록 > 솔로랭크로 이동',
               go_state['seen'] == 'aram-26744' and go_state['modals'] == [] and go_state['tabOn'] == 'solo' and go_state['soloPanelHidden'] is False and
               go_state['soloBtnOn'] and go_state['soloSelected'] == 'true' and go_state['soloPaneHidden'] is False and go_state['bodySheet'] is False,
               go_state)
            await shoot(p, 'v36745-aram-notice-go-solo.png')
            await p.reload(wait_until='load')
            await p.wait_for_timeout(1600)
            ck('[전적·기록 바로가기] 새로고침 뒤 팝업 다시 안 뜸', (await visible(p)) == [], await visible(p))
            await c.close()

            await br.close()
    finally:
        if srv:
            srv.terminate()

    print('\n== e2e v3.67.45 aram notice ==')
    print('%d passed, %d failed' % (len(PASS), len(FAIL)))
    if FAIL:
        print('failed: ' + ' | '.join(FAIL))
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
