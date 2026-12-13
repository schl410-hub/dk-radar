#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.64.1 — 📸 영수증 인증샷(Canvas PNG) 검수
  · 390×844 화면에서 실제 영수증 화면 · [📸 인증샷 저장] 버튼 위치 확인
  · 금(#1)·은(#2)·동(#3)·막차(#50)·일반(#7) 카드 PNG를 실제 파일로 뽑아 눈 검수
  · 10개국어 카드(잘림·겹침) 확인
  서버: DK_SIM=1 PORT=8791 node tools/dev_server.js
  실행: python3 tools/check-v3641-shot.py
"""
import os, sys, json, time, datetime, subprocess, urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791')
OUT = '/workspace/downloads/dk-signal/receipt'
os.makedirs(OUT, exist_ok=True)

LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']


def kst(y, mo, d, h, mi, s=0):
    return int(datetime.datetime(y, mo, d, h, mi, s, tzinfo=datetime.timezone(datetime.timedelta(hours=9))).timestamp() * 1000)


OPEN = kst(2026, 12, 14, 20, 0)          # 2026-12-14(월) 20:00 KST — W01 오픈
WN = OPEN + 5000


def api(path, method='GET', body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def start_server():
    env = dict(os.environ, DK_SIM='1', PORT='8791', DK_FIXTURE='none')
    p = subprocess.Popen(['node', 'tools/dev_server.js'], cwd=os.path.join(os.path.dirname(__file__), '..'),
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + '/api/config', timeout=2).read()
            return p
        except Exception:
            time.sleep(0.3)
    raise SystemExit('dev server did not start')


def save_data_url(url, name):
    import base64
    raw = base64.b64decode(url.split(',', 1)[1])
    path = os.path.join(OUT, name)
    with open(path, 'wb') as f:
        f.write(raw)
    return path, len(raw)


def main():
    srv = start_server()
    report = {'errors': [], 'files': {}}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=['--no-sandbox'])
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                timezone_id='Asia/Seoul', locale='ko-KR', accept_downloads=True)
            page = ctx.new_page()
            page.on('pageerror', lambda e: report['errors'].append('PAGEERR: ' + str(e)))
            page.on('console', lambda m: report['errors'].append('CONSOLE: ' + m.text) if m.type == 'error' else None)
            page.add_init_script("""
              try{
                localStorage.setItem('dk.signal.lang','ko');
                localStorage.setItem('dk.signal.device','dev-shot-e2e-0001');
                localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'',slots:[]}));
                localStorage.removeItem('dk.signal.weekly.v1');
              }catch(e){}
            """)

            # 1) 서버에서 실제로 #1 자리를 하나 잡습니다(모의 시계 · 로컬 메모리 저장소)
            st = api('/api/ticketing?weekly=1&device=dev-shot-e2e-0001&now=%d' % WN)
            claim = api('/api/ticketing', 'POST', {'action': 'weekly', 'week': 'W01', 'seat': 1,
                                                   'device': 'dev-shot-e2e-0001', 'now': WN})
            report['claim'] = claim

            # 2) 영수증 화면(4단계) — 390×844
            page.goto(BASE + '/games/goods.html?embed=1&theme=dark&lang=ko&v=3641&wn=%d' % WN, wait_until='networkidle')
            page.wait_for_timeout(900)
            page.evaluate("() => { const el = document.querySelector('#wkc [data-w3]'); }")
            # 카드에서 도전하기 → 이미 내 자리가 있으면 영수증으로
            page.click('#wkc [data-w3="open"]')
            page.wait_for_timeout(700)
            report['step'] = page.evaluate("() => ({ step: (window.__dkShot && true), receipt: !!document.querySelector('.w3rc'), acts: document.querySelector('.w3acts--2') ? document.querySelector('.w3acts--2').innerText : '' })")
            page.screenshot(path=OUT + '/00-receipt-screen-390.png')

            # 3) 실제 버튼 클릭 → 다운로드(공유 시트가 없는 데스크톱 크로미움은 저장으로 떨어집니다)
            try:
                with page.expect_download(timeout=8000) as dl:
                    page.click('#w3shotBtn')
                d = dl.value
                path = OUT + '/01-click-download-' + d.suggested_filename
                d.save_as(path)
                report['files']['click'] = (path, os.path.getsize(path))
            except Exception as e:
                report['click_error'] = str(e)

            # 4) 등급별 카드 — 금(#1)·은(#2)·동(#3)·막차(#50)·일반(#7)
            seeds = [(1, 0.42), (2, 0.78), (3, 1.19), (50, 163.20), (7, 2.35)]
            for seat, elapsed in seeds:
                url = page.evaluate("([s,e]) => window.__dkShot.dataURL(s, e)", [seat, elapsed])
                if not url:
                    report['errors'].append('empty dataURL seat=%s' % seat)
                    continue
                name = '02-card-%02d-ko.png' % seat
                report['files']['seat%d' % seat] = save_data_url(url, name)

            # 5) 10개국어 카드 — 같은 #1 자리
            for lang in LANGS:
                page.goto(BASE + '/games/goods.html?embed=1&theme=dark&lang=%s&v=3641&wn=%d' % (lang, WN), wait_until='networkidle')
                page.wait_for_timeout(600)
                url = page.evaluate("() => window.__dkShot.dataURL(1, 0.42)")
                if url:
                    report['files']['lang_' + lang] = save_data_url(url, '03-card-lang-%s.png' % lang)

            # 6) 영수증 화면 390 스크린샷(다른 언어 2종 — 버튼 줄 잘림 확인)
            for lang in ['en', 'th', 'es']:
                page.goto(BASE + '/games/goods.html?embed=1&theme=dark&lang=%s&v=3641&wn=%d' % (lang, WN), wait_until='networkidle')
                page.wait_for_timeout(700)
                page.click('#wkc [data-w3="open"]')
                page.wait_for_timeout(600)
                page.screenshot(path=OUT + '/04-receipt-btn-%s.png' % lang)
                report.setdefault('btn', {})[lang] = page.evaluate("() => { const r = document.querySelector('#w3shotBtn'); if(!r) return null; const b = r.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), text: r.innerText, clip: r.scrollWidth > r.clientWidth + 1 }; }")

            # 7) 앱 안(iframe 임베드)에서도 같은 화면·버튼이 뜨는지
            page2 = ctx.new_page()
            page2.on('pageerror', lambda e: report['errors'].append('APP-PAGEERR: ' + str(e)))
            page2.on('console', lambda m: report['errors'].append('APP-CONSOLE: ' + m.text) if m.type == 'error' else None)
            page2.goto(BASE + '/index.html', wait_until='domcontentloaded')
            page2.wait_for_timeout(1500)
            page2.evaluate("""() => {
              const f = document.getElementById('gdFrame');
              f.src = './games/goods.html?embed=1&theme=dark&lang=ko&v=3641&wn=%d';
              document.getElementById('gdView').hidden = false;
            }""" % WN)
            page2.wait_for_timeout(2500)
            fr = page2.frame_locator('#gdFrame')
            rep2 = {}
            try:
                rep2['shotApi'] = page2.evaluate("() => { const f = document.getElementById('gdFrame'); return !!f && f.src.indexOf('v=3641') > -1; }")
                fr.locator('#wkc [data-w3="open"]').click(timeout=6000)
                page2.wait_for_timeout(900)
                rep2['acts'] = fr.locator('.w3acts--2').inner_text(timeout=4000)
                gf = [f for f in page2.frames if 'goods.html' in f.url][0]
                rep2['card'] = gf.evaluate("() => { const u = window.__dkShot.dataURL(3, 1.19); return typeof u === 'string' ? u.length : (u && u.then ? 'promise' : 0); }")
                page2.screenshot(path=OUT + '/06-app-iframe-390.png')
            except Exception as e:
                rep2['error'] = str(e)
            report['app'] = rep2

            b.close()
    finally:
        srv.terminate()

    print(json.dumps(report, ensure_ascii=False, indent=1))
    with open(OUT + '/report.json', 'w') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
