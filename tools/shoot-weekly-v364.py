#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.64.0 주간 한정 히든 — 4단계 흐름 검수 (390×844 · 1280 · 10개국어)
  서버: DK_SIM=1 PORT=8791 node tools/dev_server.js  (모의 시계 ?wn=)
  실행: python3 tools/shoot-weekly-v364.py
"""
import os, sys, json, time, urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791')
OUT = '/workspace/downloads/dk-signal/weekly'
os.makedirs(OUT, exist_ok=True)

KST = 9 * 3600 * 1000
def kst(y, mo, d, h, mi, s=0): return int((time.mktime((y, mo, d, h, mi, s, 0, 0, 0))) * 1000)
def kst_utc(y, mo, d, h, mi, s=0):
    import datetime
    return int(datetime.datetime(y, mo, d, h, mi, s, tzinfo=datetime.timezone(datetime.timedelta(hours=9))).timestamp() * 1000)

SUN = kst_utc(2026, 12, 13, 17, 52)
MON_1930 = kst_utc(2026, 12, 14, 19, 30)
OPEN = kst_utc(2026, 12, 14, 20, 0)
report = {}

def api(path, method='GET', body=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        print('  ! api %s %s → %s %s' % (method, path, e.code, body[:160]))
        return {'ok': False, 'error': 'http_%d' % e.code}

def goods(page, wn, lang='ko', w=390, h=844):
    page.set_viewport_size({'width': w, 'height': h})
    page.goto(BASE + '/games/goods.html?embed=1&theme=dark&lang=%s&v=3640&wn=%d' % (lang, wn), wait_until='networkidle')
    page.wait_for_timeout(900)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR:' + str(e)))
        page.on('console', lambda m: errs.append('CONSOLE:' + m.text) if m.type == 'error' else None)
        page.add_init_script("""
          try{
            localStorage.setItem('dk.signal.lang','ko');
            localStorage.setItem('dk.signal.device','dev-e2e-0001');
            localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'',slots:[]}));
            localStorage.removeItem('dk.signal.weekly.v1');
          }catch(e){}
        """)

        # ── 1) 평소(일요일 오후) — 완전 숨김
        goods(page, SUN)
        report['hidden'] = page.evaluate("() => ({hidden: document.getElementById('wkc').hidden, html: document.getElementById('wkc').innerHTML.length, bodyHas: document.body.innerText.includes('주간 한정')})")
        page.screenshot(path=OUT + '/01-sunday-hidden-390.png', full_page=False)
        print('1 hidden', report['hidden'])

        # ── 2) 월 19:30 예고 카드
        goods(page, MON_1930)
        report['preview'] = page.evaluate("() => ({hidden: document.getElementById('wkc').hidden, text: document.querySelector('#wkc .w3c-t') && document.querySelector('#wkc .w3c-t').textContent, chip: document.querySelector('#wkc .w3c-chip') && document.querySelector('#wkc .w3c-chip').textContent, btn: document.querySelector('#wkc .w3c-b.main') && document.querySelector('#wkc .w3c-b.main').textContent})")
        page.screenshot(path=OUT + '/02-monday-1930-preview-390.png', full_page=False)
        print('2 preview', report['preview'])
        # 예고 화면(카드 → 화면)
        page.click('#wkc [data-w3="how"]')
        page.wait_for_timeout(400)
        page.screenshot(path=OUT + '/03-how-sheet-390.png')
        page.keyboard.press('Escape')
        page.wait_for_timeout(300)

        # ── 3) 월 20:00 오픈 — 대기열 → 키패드 → 번호판 → 확정 → 영수증
        goods(page, OPEN + 5000)
        report['openCard'] = page.evaluate("() => document.querySelector('#wkc .w3c-b.main').textContent.trim()")
        page.click('#wkc [data-w3="open"]')
        page.wait_for_timeout(120)
        report['queue'] = page.evaluate("() => { const o=document.querySelector('.w3ov'); return o? {k:o.querySelector('.k').textContent, n:o.querySelector('.n').textContent, s:o.querySelector('.s').textContent} : null; }")
        page.screenshot(path=OUT + '/04-queue-390.png')
        print('3 queue', report['queue'])
        page.wait_for_selector('#w3code', timeout=6000)
        page.wait_for_timeout(300)
        page.screenshot(path=OUT + '/05-keypad-390.png')
        code = page.evaluate("() => document.getElementById('w3code').textContent.replace(/ /g,'')")
        report['codeLen'] = len(code)
        for d in code:
            page.click('#w3pad [data-w3k="%s"]' % d)
            page.wait_for_timeout(90)
        page.wait_for_selector('#w3sg', timeout=4000)
        page.wait_for_timeout(500)
        report['board'] = page.evaluate("() => ({seats: document.querySelectorAll('#w3sg .w3seat').length, locked: document.querySelectorAll('#w3sg .w3seat.lock').length, remain: document.querySelector('.w3sc-h .n').textContent})")
        page.screenshot(path=OUT + '/06-seatboard-390.png')
        print('4 board', report['board'])
        page.click('#w3sg [data-seat="7"]')
        page.wait_for_timeout(250)
        page.screenshot(path=OUT + '/07-seat-selected-390.png')
        page.click('#wkBody .w3cta-b')
        page.wait_for_timeout(500)
        report['confirm'] = page.evaluate("() => ({no: document.querySelector('.w3cf-no') && document.querySelector('.w3cf-no').textContent, tag: document.querySelector('.w3cf-tag') && document.querySelector('.w3cf-tag').textContent, final: document.querySelector('#w3final').textContent})")
        page.screenshot(path=OUT + '/08-confirm-390.png')
        print('5 confirm', report['confirm'])
        page.click('#w3agree')
        page.wait_for_timeout(250)
        page.screenshot(path=OUT + '/09-confirm-agree-390.png')
        page.click('#w3final')
        page.wait_for_timeout(1600)
        report['receipt'] = page.evaluate("() => ({no: document.querySelector('.w3rc-no') && document.querySelector('.w3rc-no').textContent, name: document.querySelector('.w3rc-name span') && document.querySelector('.w3rc-name span').textContent, title: document.title, store: localStorage.getItem('dk.signal.weekly.v1')})")
        page.screenshot(path=OUT + '/10-receipt-390.png', full_page=True)
        print('6 receipt', report['receipt'])

        # ── 4) 취소표 3차 — 40석 채우기 (API) → +70초 화면
        filled = 0
        for i in range(1, 41):
            out = api('/api/ticketing', 'POST', {'action': 'weekly', 'week': 'W01', 'seat': i, 'device': 'filler-%03d' % i, 'now': OPEN + 2000})
            if out.get('ok'): filled += 1
        print('  filled', filled, '/40')
        st = api('/api/ticketing?weekly=1&device=dev-e2e-0001&now=%d' % (OPEN + 70000))
        report['after40'] = {'sold': st['weeks'][0]['sold'], 'openMax': st['weeks'][0]['openMax'], 'base': st['base']}
        # 이 기기는 이미 #7 이라 영수증이 뜨므로, 다른 기기로 번호판을 봅니다
        ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
        page2 = ctx2.new_page()
        page2.on('pageerror', lambda e: errs.append('PAGE2ERR:' + str(e)))
        page2.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.device','dev-e2e-0002');}catch(e){}")
        goods(page2, OPEN + 70000)
        page2.click('#wkc [data-w3="open"]')
        page2.wait_for_selector('#w3code', timeout=6000)
        page2.wait_for_timeout(400)
        code2 = page2.evaluate("() => document.getElementById('w3code').textContent.replace(/ /g,'')")
        for d in code2:
            page2.click('#w3pad [data-w3k="%s"]' % d)
            page2.wait_for_timeout(80)
        page2.wait_for_selector('#w3sg', timeout=4000)
        page2.wait_for_timeout(600)
        report['wave'] = page2.evaluate("() => ({locked: document.querySelectorAll('#w3sg .w3seat.lock').length, cancel: document.querySelector('.w3cancel') ? document.querySelector('.w3cancel').innerText : '', legend: document.querySelector('.w3sc-h .n').textContent})")
        page2.screenshot(path=OUT + '/11-cancel-wave-390.png')
        print('7 wave', report['wave'])
        # 취소표 #41 확정
        page2.click('#w3sg [data-seat="41"]')
        page2.wait_for_timeout(200)
        page2.click('#wkBody .w3cta-b')
        page2.wait_for_timeout(400)
        page2.click('#w3agree')
        page2.wait_for_timeout(200)
        page2.click('#w3final')
        page2.wait_for_timeout(1500)
        report['cancelSeat'] = page2.evaluate("() => document.querySelector('.w3rc-no') && document.querySelector('.w3rc-no').textContent")
        page2.screenshot(path=OUT + '/12-cancel-seat-receipt-390.png', full_page=True)
        print('8 cancel seat', report['cancelSeat'])

        # ── 5) 50/50 완판 봉인 해제
        for n in range(42, 51):
            api('/api/ticketing', 'POST', {'action': 'weekly', 'week': 'W01', 'seat': n, 'device': 'filler-%03d' % n, 'now': OPEN + 200000})
        ctx3 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
        page3 = ctx3.new_page()
        page3.on('pageerror', lambda e: errs.append('PAGE3ERR:' + str(e)))
        page3.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.device','dev-e2e-0003');}catch(e){}")
        goods(page3, OPEN + 210000)
        report['soldoutCard'] = page3.evaluate("() => ({name: document.querySelector('#wkc .w3c-t').textContent, btn: document.querySelector('#wkc .w3c-b.main').textContent.trim()})")
        page3.screenshot(path=OUT + '/13-soldout-card-390.png')
        page3.click('#wkc [data-w3="open"]')
        page3.wait_for_timeout(700)
        report['soldoutView'] = page3.evaluate("() => ({sold: document.querySelector('.w3so-sold') && document.querySelector('.w3so-sold').textContent, name: document.querySelector('.w3so-name span') && document.querySelector('.w3so-name span').textContent})")
        page3.screenshot(path=OUT + '/14-unseal-390.png', full_page=True)
        print('9 soldout', report['soldoutCard'], report['soldoutView'])

        # ── 6) 1280 PC · 10개국어 (예고 카드)
        ctx4 = b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1, timezone_id='Asia/Seoul', locale='ko-KR')
        page4 = ctx4.new_page()
        page4.add_init_script("try{localStorage.setItem('dk.signal.device','dev-e2e-0004');}catch(e){}")
        goods(page4, MON_1930, 'ko', 1280, 900)
        page4.screenshot(path=OUT + '/15-preview-1280.png')
        report['wide'] = page4.evaluate("() => ({scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, cardW: document.querySelector('#wkc .w3card').getBoundingClientRect().width})")
        print('10 wide', report['wide'])

        langs = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
        langrep = {}
        for lg in langs:
            ctx5 = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR')
            p5 = ctx5.new_page()
            p5.add_init_script("try{localStorage.setItem('dk.signal.device','dev-lang-%s');}catch(e){}" % lg)
            goods(p5, MON_1930, lg)
            txt = p5.evaluate("() => document.getElementById('wkc').innerText")
            kor = sum(1 for ch in txt if '\uac00' <= ch <= '\ud7a3')
            rawkey = 'dkt.' in txt
            langrep[lg] = {'kor': kor, 'rawkey': rawkey, 'text': txt.replace('\n', ' | ')[:160]}
            p5.screenshot(path=OUT + '/16-preview-%s.png' % lg)
            ctx5.close()
        report['langs'] = langrep
        print('11 langs', {k: (v['kor'], v['rawkey']) for k, v in langrep.items()})

        # ── 7) 앱 진입 팝업(19:30 · 1주차 D안) — 시계 대신 직접 열어 확인
        ctx6 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
        p6 = ctx6.new_page()
        p6.on('pageerror', lambda e: errs.append('PAGE6ERR:' + str(e)))
        p6.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');localStorage.setItem('dk.signal.device','dev-pop-1');}catch(e){}")
        p6.goto(BASE + '/index.html', wait_until='networkidle')
        p6.wait_for_timeout(1500)
        p6.evaluate("() => { try{ document.querySelectorAll('.lg-modal').forEach(m=>m.hidden=true); document.body.classList.remove('is-sheet'); }catch(e){} window.DKG.weekPop.open({week:'W01', open: Date.now()+29*60*1000}); }")
        p6.wait_for_timeout(600)
        report['popup'] = p6.evaluate("() => ({title: document.getElementById('wkPopTitle').textContent, body: document.getElementById('wkPopBody').textContent, go: document.getElementById('wkPopGo').textContent, shown: !document.getElementById('wkPop').hidden})")
        p6.screenshot(path=OUT + '/17-app-popup-1930-390.png')
        print('12 popup', report['popup'])
        ctx6.close()

        # ── 8) 롤파크 티켓팅 연습 — 통합 닉네임 칩
        ctx7 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
        p7 = ctx7.new_page()
        p7.on('pageerror', lambda e: errs.append('PAGE7ERR:' + str(e)))
        p7.add_init_script("""try{
          localStorage.setItem('dk.signal.lang','ko');
          localStorage.setItem('dk.signal.device','dev-tk-1');
          localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'t001',slots:[]}));
          localStorage.setItem('dk.signal.titles.badge', JSON.stringify({id:'t001',text:'도란의 첫 팬'}));
          localStorage.setItem('tk_nick','옛닉네임');
        }catch(e){}""")
        p7.goto(BASE + '/games/ticketing.html?embed=1&theme=dark&lang=ko', wait_until='networkidle')
        p7.wait_for_timeout(900)
        report['nick'] = p7.evaluate("() => ({text: document.getElementById('nickNow').innerText, hasInput: !!document.getElementById('nickInput'), hasSave: !!document.getElementById('nickSave'), btn: document.getElementById('nickEdit') && document.getElementById('nickEdit').textContent})")
        p7.screenshot(path=OUT + '/18-ticketing-nick-390.png')
        print('13 nick', report['nick'])
        ctx7.close()

        report['errors'] = errs
        print('errors:', errs[:8])
        b.close()

    with open('/workspace/work/dk-radar/.scratch-wk/weekly-report.json', 'w') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('saved', OUT)

if __name__ == '__main__':
    main()
