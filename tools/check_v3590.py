"""📊 v3.59.0 로컬 검증 — 기록실 3화면(통산 리포트·챔피언 도감·시즌 책장) + 앱 전체 5인 고유 컬러

    sh tools/with_dev.sh 8798 python3 tools/check_v3590.py 8798

 · ① 버전 배선(/api/config 3.59.0 · package.json · FC_APP_VERSION · sw v103 · career.js 정적 번들)
 · ② 기록실 3탭: 통산 리포트 | 챔피언 도감 | 시즌 책장 · 390px 넘침 0
 · ③ 통산 리포트: 시그니처 히어로 · 승률 링 · 커리어 타임라인(팀 구간 정확) · 모스트 픽 · 5인 비교
 · ④ 챔피언 도감: 5인 합산/선수별 · 한 장 점등 · 수집 그리드 · 미수집 · 공유 카드(canvas 1080×1350)
 · ⑤ 시즌 책장: 프로필(2026 소속 / 2027 DK) · 연도 책등 펼치기 · 챔피언 폭 차트
 · ⑥ 5인 고유 컬러(도란 노랑 · 카나비 파랑 · 쇼메이커 민트 · 스매쉬 보라 · 딜라이트 핑크) 앱 전체
 · ⑦ 10개국어: 비한국어 화면 한글 누수 0 · 가로 넘침 0
 · ⑧ 다크/화이트 · PC(1280) 캡처
"""
import asyncio, json, os, pathlib, re, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []

DORAN, KANAVI, SHOWMAKER, SMASH, DELIGHT = (246, 197, 68), (88, 171, 247), (136, 219, 225), (177, 140, 255), (255, 143, 186)

SKIP = """() => { const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0'); localStorage.setItem('dk.signal.votePop.hide',ymd); localStorage.setItem('dk.signal.supPop.hide',ymd); }"""
DISMISS = """() => { ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{const e=document.getElementById(id); if(e) e.hidden=true;});
  document.body.classList.remove('is-sheet'); document.body.style.overflow=''; }"""


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:280]) if detail else ''))


def api(path):
    with urllib.request.urlopen(BASE + path, timeout=15) as r:
        return json.loads(r.read().decode())


async def prep(pg, lang='ko', base='black', point='signal'):
    await pg.evaluate("([l,b,p]) => { localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', b); localStorage.setItem('dk.signal.point', p); }", [lang, base, point])
    await pg.goto(BASE + '/?tab=records', wait_until='networkidle')
    await pg.evaluate(SKIP)
    await pg.evaluate(DISMISS)
    await pg.wait_for_timeout(420)


async def pane_text(pg, sel):
    return await pg.eval_on_selector_all(sel, """els => { const out=[]; const walk=(n)=>{ if(n.nodeType===3) out.push(n.textContent);
      if(n.nodeType===1){ const st=getComputedStyle(n); if(st.display==='none'||st.visibility==='hidden') return; for(const c of n.childNodes) walk(c);} };
      els.forEach(walk); return out.join(' ').replace(/\\s+/g,' '); }""")


async def main():
    cfg = json.loads((ROOT / 'career.js').read_text().split('window.CAREER = ', 1)[1].rsplit(';', 1)[0])
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/', wait_until='domcontentloaded')

        # ============ ① 버전 배선 ============
        c = api('/api/config')
        ck('① /api/config 3.59.0', c.get('version') == '3.59.0', c.get('version'))
        ck('① package.json 3.59.0', json.loads((ROOT / 'package.json').read_text())['version'] == '3.59.0')
        app_src = (ROOT / 'app.js').read_text()
        ck('① FC_APP_VERSION 3.59.0', bool(re.search(r"FC_APP_VERSION = '3\.59\.0'", app_src)))
        sw_src = (ROOT / 'sw.js').read_text()
        ck('① sw 캐시 v103', 'dk-signal-v103' in sw_src)
        ck('① career.js 프리캐시', "'./career.js'" in sw_src)
        ck('① 정적 번들 5인', sorted(cfg['players'].keys()) == ['delight', 'doran', 'kanavi', 'showmaker', 'smash'], list(cfg['players']))
        ck('① 합산 151/154 · 전체 173', (cfg['unionTier1'], cfg['unionAll'], cfg['total']) == (151, 154, 173), (cfg['unionTier1'], cfg['unionAll'], cfg['total']))

        # ============ ② 기록실 3탭 ============
        await prep(pg)
        await pg.wait_for_timeout(400)
        tabs = await pg.eval_on_selector_all('#rcTabs .rc-tab', 'e=>e.map(x=>x.textContent.trim())')
        ck('② 3탭 라벨', tabs == ['📊통산 리포트', '🏆챔피언 도감', '📚시즌 책장'], tabs)
        ck('② 리포트 기본 표시', await pg.is_visible('#rcPaneReport') and await pg.is_hidden('#rcPaneDex'))
        ov = await pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        ck('② 390px 가로 넘침 0', ov <= 391, ov)
        ck('② 5인+비교 버튼 6칸', await pg.eval_on_selector_all('#rcPaneReport .rc-p', 'e=>e.length') == 6)
        await pg.screenshot(path=str(OUT / 'v3590-local-01-report-390-ko.png'), full_page=True)

        # ============ ③ 통산 리포트 ============
        hero = await pg.inner_text('#rcPaneReport .rc-hero')
        for v in ['나르', '972', '63', '621', '351', '63.9%', '2018–2026']:
            ck('③ 히어로 ' + v, v in hero, hero.replace('\n', ' ')[:90])
        teams = await pg.eval_on_selector_all('#rcPaneReport .rc-team', 'e=>e.map(x=>x.textContent)')
        ck('③ 타임라인 팀 구간 정확', teams == ['그리핀 2019', 'DRX 2019–20', 'kt 롤스터 2020–21', '젠지 2022–23', '한화생명 2024', 'T1 2025–26', '디플러스 기아 2027–'], teams)
        rep = await pane_text(pg, '#recordsPane')
        ck('③ 2026 DK 오표기 0', '2026 DK' not in rep and 'DK 2026' not in rep)
        ck('③ 차트 9개 연도', await pg.eval_on_selector_all('#rcPaneReport .rc-chart text.y', 'e=>e.length') == 9)
        vals = await pg.eval_on_selector_all('#rcPaneReport .rc-chart text.v', 'e=>e.map(x=>x.textContent)')
        ck('③ 차트 챔피언 폭 값', vals == ['4', '14', '24', '22', '19', '20', '21', '25', '27'], vals)
        ck('③ 모스트 픽 6', await pg.eval_on_selector_all('#rcPaneReport .rc-tp', 'e=>e.length') == 6)
        await pg.click('#rcPaneReport [data-rc-topmore]')
        await pg.wait_for_timeout(250)
        ck('③ 모스트 픽 더보기 63', await pg.eval_on_selector_all('#rcPaneReport .rc-tp', 'e=>e.length') == 63)
        await pg.click('#rcPaneReport [data-rc-cmp]')
        await pg.wait_for_timeout(300)
        ck('③ 5인 비교 15행', await pg.eval_on_selector_all('#rcPaneReport .rc-cmp-row', 'e=>e.length') == 15)
        ck('③ 5인 비교 시그니처 태그 5', await pg.eval_on_selector_all('#rcPaneReport .rc-cmp-sub .rc-tag', 'e=>e.length') == 5)
        await pg.click('#rcPaneReport [data-rc-cmp]')
        await pg.wait_for_timeout(200)

        # ============ ④ 챔피언 도감 ============
        await pg.click('#rcTabs [data-rc-tab=dex]')
        await pg.wait_for_timeout(350)
        head = (await pg.inner_text('#rcPaneDex .rc-dex-head')).replace('\n', ' ')
        ck('④ 도란 63/173 · 36.4%', '63' in head and '173' in head and '36.4' in head, head[:80])
        ck('④ 5인 칩 수', await pg.eval_on_selector_all('#rcPaneDex .rc-dex-chip', 'e=>e.length') == 5)
        ck('④ 수집 그리드 16', await pg.eval_on_selector_all('#rcPaneDex .rc-dex-grid .rc-dx', 'e=>e.length') == 20)
        ck('④ 한 장 점등 5명', await pg.eval_on_selector_all('#rcPaneDex .rc-light-grid .rc-lit', 'e=>e.length') == 5)
        sum1 = await pg.inner_text('#rcPaneDex .rc-light-sum')
        await pg.click('#rcPaneDex .rc-light-chips .rc-lc:nth-child(3)')
        await pg.wait_for_timeout(250)
        sum2 = await pg.inner_text('#rcPaneDex .rc-light-sum')
        ck('④ 한 장 점등 전환', sum1 != sum2, sum1[:40] + ' → ' + sum2[:40])
        await pg.click('#rcPaneDex [data-rc-dexmore]')
        await pg.wait_for_timeout(250)
        ck('④ 수집 더보기 63칸', await pg.eval_on_selector_all('#rcPaneDex .rc-dex-grid .rc-dx', 'e=>e.length') >= 63)
        await pg.click('#rcPaneDex [data-rc-lockmore]')
        await pg.wait_for_timeout(250)
        locks = await pg.eval_on_selector_all('#rcPaneDex .rc-dx.is-lock', 'e=>e.length')
        ck('④ 미수집 전체 110', locks == 110, locks)
        await pg.screenshot(path=str(OUT / 'v3590-local-02-dex-390-ko.png'), full_page=True)
        await pg.click('#rcPaneDex [data-rc-share]')
        await pg.wait_for_timeout(1500)
        ck('④ 공유 카드 시트', await pg.is_visible('#rcShareVeil'))
        ck('④ 공유 캔버스 1080×1350', await pg.evaluate("() => { const c=document.getElementById('rcShareCv'); return c && c.width===1080 && c.height===1350; }"))
        await pg.screenshot(path=str(OUT / 'v3590-local-03-share-390-ko.png'))
        await pg.evaluate("() => { const e=document.getElementById('rcShareVeil'); if(e) e.remove(); }")
        # 전체 5인
        await pg.click('#rcPaneDex [data-rc-all]')
        await pg.wait_for_timeout(350)
        head = (await pg.inner_text('#rcPaneDex .rc-dex-head')).replace('\n', ' ')
        ck('④ 전체 5인 151종', '151' in head and '87.3' in head, head[:90])

        # ============ ⑤ 시즌 책장 ============
        await pg.click('#rcTabs [data-rc-tab=shelf]')
        await pg.wait_for_timeout(300)
        await pg.click('#rcPaneShelf [data-rc-p=doran]')
        await pg.wait_for_timeout(350)
        pf = (await pg.inner_text('#rcPaneShelf .rc-pf')).replace('\n', ' ')
        ck('⑤ 프로필 2026 T1', '2026' in pf and 'T1' in pf and '168' in pf, pf[:110])
        ck('⑤ 프로필 2027 DK', '2027' in pf and 'Dplus Kia' in pf, pf[-90:])
        ck('⑤ 생일·데뷔', '2000.07.22' in pf and '2018.12.18' in pf, pf[:150])
        ck('⑤ 책등 9권', await pg.eval_on_selector_all('#rcPaneShelf .rc-spine', 'e=>e.length') == 9)
        y26 = await pg.inner_text('#rcPaneShelf .rc-year')
        ck('⑤ 2026 책 펼침 기본', 'VOL. 2026' in y26 and 'T1' in y26 and '168' in y26, y26.replace('\n', ' ')[:90])
        await pg.click('#rcPaneShelf .rc-spine:first-child')
        await pg.wait_for_timeout(300)
        y18 = await pg.inner_text('#rcPaneShelf .rc-year')
        ck('⑤ 2018 책 펼침', 'VOL. 2018' in y18 and '서울' in y18, y18.replace('\n', ' ')[:90])
        ck('⑤ 연도 차트 9', await pg.eval_on_selector_all('#rcPaneShelf .rc-chart text.y', 'e=>e.length') == 9)
        # 스매쉬 2021 = 2군 연도(37경기 56.8% · 2군 배지)
        await pg.click('#rcPaneShelf [data-rc-p=smash]')
        await pg.wait_for_timeout(400)
        await pg.click('#rcPaneShelf .rc-spine:first-child')
        await pg.wait_for_timeout(350)
        y21 = (await pg.inner_text('#rcPaneShelf .rc-year')).replace('\n', ' ')
        ck('⑤ 2군 연도(스매쉬 2021) 37경기 56.8%', '37' in y21 and '56.8%' in y21 and '2군' in y21, y21[:80])
        await pg.click('#rcPaneShelf [data-rc-p=doran]')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT / 'v3590-local-04-shelf-390-ko.png'), full_page=True)

        # ============ ⑥ 5인 고유 컬러 ============
        def has_rgb(s, rgb):
            return ('rgb(%d, %d, %d)' % rgb) in s or ('%d, %d, %d' % rgb) in s
        await pg.click('#rcTabs [data-rc-tab=report]')
        await pg.wait_for_timeout(300)
        bg = await pg.evaluate("() => getComputedStyle(document.querySelector('#rcPaneReport .rc-p.is-on .rc-av')).backgroundImage")
        ck('⑥ 도란 노랑', has_rgb(bg, DORAN), bg)
        await pg.click('#rcPaneReport [data-rc-p=kanavi]')
        await pg.wait_for_timeout(350)
        bg = await pg.evaluate("() => getComputedStyle(document.querySelector('#rcPaneReport .rc-p.is-on .rc-av')).backgroundImage")
        ck('⑥ 카나비 파랑', has_rgb(bg, KANAVI), bg)
        await pg.click('#rcPaneReport [data-rc-p=showmaker]')
        await pg.wait_for_timeout(350)
        bg = await pg.evaluate("() => getComputedStyle(document.querySelector('#rcPaneReport .rc-p.is-on .rc-av')).backgroundImage")
        ck('⑥ 쇼메이커 민트', has_rgb(bg, SHOWMAKER), bg)
        # 앱 전체: 홈 MY PICK · 5인 보드 · 팬 응원 칩
        await pg.click('.tab[data-tab=feed]') if await pg.query_selector('.tab[data-tab=feed]') else await pg.click('[data-tab=feed]')
        await pg.wait_for_timeout(400)
        dp = await pg.get_attribute('#pickBanner', 'data-p')
        ck('⑥ MY PICK data-p', dp == 'showmaker', dp)
        rows = await pg.eval_on_selector_all('#statusGrid .hm-row', 'e=>e.map(x=>x.getAttribute("data-p"))')
        ck('⑥ 5인 보드 data-p', rows == ['doran', 'kanavi', 'showmaker', 'smash', 'delight'], rows)
        # 솔로랭크 5인 버튼 컬러
        await pg.click('[data-tab=solo]') if await pg.query_selector('[data-tab=solo]') else None
        await pg.wait_for_timeout(300)
        pill = await pg.evaluate("() => { const e=document.querySelector('#pillsSolo .pill.is-active'); return e ? getComputedStyle(e).backgroundImage : ''; }")
        ck('⑥ 솔로랭크 활성 pill 컬러', has_rgb(pill, SHOWMAKER), pill)

        # ============ ⑦ 10개국어 ============
        bad_lang = []
        for lang in LANGS:
            await prep(pg, lang)
            leaks, ovs = [], []
            for view in ['report', 'dex', 'shelf']:
                await pg.click('#rcTabs [data-rc-tab=%s]' % view)
                await pg.wait_for_timeout(230)
                if lang != 'ko':
                    txt = await pane_text(pg, '#recordsPane')
                    hits = HANGUL.findall(txt)
                    if hits:
                        leaks.append(view + ':' + ''.join(hits[:12]))
                ovs.append(await pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)"))
            if leaks or max(ovs) > 391:
                bad_lang.append((lang, leaks, max(ovs)))
        ck('⑦ 10개국어 한글 누수·넘침 0', not bad_lang, bad_lang)
        await prep(pg, 'en')
        await pg.click('#rcTabs [data-rc-tab=dex]')
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=str(OUT / 'v3590-local-05-dex-390-en.png'), full_page=True)

        # ============ ⑧ 화이트 · PC ============
        await prep(pg, 'ko', 'white')
        await pg.click('#rcTabs [data-rc-tab=report]')
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=str(OUT / 'v3590-local-06-report-390-white.png'), full_page=True)
        await pg.click('#rcTabs [data-rc-tab=shelf]')
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=str(OUT / 'v3590-local-07-shelf-390-white.png'), full_page=True)
        await ctx.close()

        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1)
        pg2 = await ctx2.new_page()
        pg2.on('pageerror', lambda e: errs.append('PC: ' + str(e)))
        await pg2.goto(BASE + '/?tab=records', wait_until='networkidle')
        await pg2.evaluate(SKIP); await pg2.evaluate(DISMISS)
        await pg2.wait_for_timeout(500)
        await pg2.screenshot(path=str(OUT / 'v3590-local-08-report-1280.png'), full_page=True)
        await pg2.click('#rcTabs [data-rc-tab=dex]')
        await pg2.wait_for_timeout(350)
        await pg2.screenshot(path=str(OUT / 'v3590-local-09-dex-1280.png'), full_page=True)
        ov = await pg2.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        ck('⑧ PC 1280 넘침 0', ov <= 1281, ov)
        await ctx2.close()
        await b.close()

        ck('⑨ JS 오류 0', not errs, errs[:3])

    print('\n===== RESULT: %d PASS / %d FAIL =====' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED:', FAIL)
        sys.exit(1)


asyncio.run(main())
