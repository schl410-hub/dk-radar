#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.65.2 — 🏠 인게임 중 카드가 홈 맨 꼭대기(메시지북·MY PICK 위)인지 390×844 로 확인
  · ingame : /api/solo 를 인게임 픽스처로 갈아끼워 카드가 1번째인지
  · nogame : /api/solo 를 liveGames:[] 로 갈아끼워 카드가 숨겨지고 빈 자리가 없는지
  · real   : 실제 라이브 그대로
  사용: python3 tools/check_v3652_home.py --mode ingame --local | --mode nogame --local | --mode real
  픽스처: tools/fixtures/v3652/{solo_ingame,solo_nogame}.json · api/*.json (로컬 정적 서버용)
"""
import os, sys, json, time, subprocess, argparse, threading, functools, http.server, socketserver
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
FIX = os.path.join(HERE, 'fixtures', 'v3652')
OUT = '/workspace/downloads/dk-signal/v3652'
os.makedirs(OUT, exist_ok=True)
API = os.path.join(FIX, 'api')
PORT = int(os.environ.get('DK_TEST_PORT', '0')) or 0

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    class Q(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
        def log_message(self, *a): pass
    class S(socketserver.TCPServer):
        allow_reuse_address = True
    global PORT
    srv = S(('127.0.0.1', PORT), Q)
    PORT = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True); t.start()
    return srv

def api_body(path, mode):
    name = path.split('?')[0].replace('/api/', '')
    if name == 'solo' and mode == 'ingame':
        return open(os.path.join(FIX, 'solo_ingame.json'), 'rb').read()
    if name == 'solo' and mode == 'nogame':
        return open(os.path.join(FIX, 'solo_nogame.json'), 'rb').read()
    f = os.path.join(API, name + '.json')
    if os.path.exists(f):
        return open(f, 'rb').read()
    return b'{"ok":false}'

def measure(pg):
    return pg.evaluate("""() => {
      const grid = document.querySelector('#homeGrid');
      const items = [...grid.querySelectorAll(':scope > [data-col] > *')]
        .map(e => ({id: e.id || '', cls: (e.className||'').toString().slice(0,40),
                    hidden: !!e.hidden, order: getComputedStyle(e).order,
                    top: Math.round(e.getBoundingClientRect().top),
                    h: Math.round(e.getBoundingClientRect().height),
                    text: (e.innerText||'').replace(/\\s+/g,' ').slice(0,50)}))
        .filter(x => !x.hidden).sort((a,b) => a.top - b.top);
      return { items,
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        vw: window.innerWidth,
        igHidden: document.getElementById('igHomeCard').hidden,
        title: document.title };
    }""")

def close_overlays(pg):
    for sel in ['#noticePop [data-pop-close]', '#noticePop .np-x', '#votePop [data-vote-close]',
                '#supPop .sp-x', '.ov-x', '[data-ov-close]']:
        try:
            el = pg.query_selector(sel)
            if el and el.is_visible(): el.click(); pg.wait_for_timeout(250)
        except Exception: pass
    # 보이는 닫기 버튼(✕) 하나만 눌러 본다
    try:
        pg.evaluate("""() => {
          const cands=[...document.querySelectorAll('button,[role=button]')].filter(b=>{
            const t=(b.getAttribute('aria-label')||'')+(b.textContent||'');
            return /닫기|close/i.test(t) && b.offsetParent && b.getBoundingClientRect().top < 200;});
          if(cands[0]) cands[0].click();
        }"""); pg.wait_for_timeout(300)
    except Exception: pass

def run(mode, base, tag):
    errs, pageerrs = [], []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
                            is_mobile=True, has_touch=True, locale='ko-KR',
                            timezone_id='Asia/Seoul')
        pg = ctx.new_page()
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: pageerrs.append(str(e)))
        def handler(route):
            url = route.request.url
            path = '/api/' + url.split('/api/', 1)[1].split('#')[0]
            name = path.split('?')[0]
            if name == '/api/solo':
                body = api_body(path, mode)
                route.fulfill(status=200, content_type='application/json', body=body)
            elif base.startswith('http://127.0.0.1') and '/api/' in url:
                route.fulfill(status=200, content_type='application/json', body=api_body(path, mode))
            else:
                route.continue_()
        if mode in ('ingame', 'nogame'):
            pg.route('**/api/**', handler)
        pg.goto(base, wait_until='domcontentloaded', timeout=60000)
        if mode == 'ingame':
            try: pg.wait_for_selector('#igHomeCard:not([hidden])', timeout=25000)
            except Exception: pass
        pg.wait_for_timeout(4500)
        close_overlays(pg)
        pg.wait_for_timeout(600)
        m = measure(pg)
        sc = os.path.join(OUT, f'{tag}_top_390x844.png')
        pg.screenshot(path=sc)
        pg.screenshot(path=os.path.join(OUT, f'{tag}_full_390x844.png'), full_page=True)
        # PC 1280 (참고)
        ctx2 = b.new_context(viewport={'width':1280,'height':800}, locale='ko-KR', timezone_id='Asia/Seoul')
        pg2 = ctx2.new_page()
        if mode in ('ingame', 'nogame'):
            pg2.route('**/api/**', handler)
        pg2.goto(base, wait_until='domcontentloaded', timeout=60000)
        if mode == 'ingame':
            try: pg2.wait_for_selector('#igHomeCard:not([hidden])', timeout=25000)
            except Exception: pass
        pg2.wait_for_timeout(4000)
        m2 = measure(pg2)
        pg2.screenshot(path=os.path.join(OUT, f'{tag}_pc1280.png'))
        b.close()
    ok = True
    def fail(msg):
        nonlocal ok
        ok = False
        print('  FAIL', msg)
    print(f'[{tag}] {base} mode={mode}')
    print('  viewport', m['vw'], 'overflowX', m['overflowX'], 'igHidden', m['igHidden'])
    for it in m['items'][:6]:
        print('   ', it['top'], it['order'], it['id'] or it['cls'], '|', it['text'][:38])
    if m['overflowX'] != 0: fail(f"가로 넘침 {m['overflowX']}px")
    if errs or pageerrs: fail(f"콘솔 오류 {len(errs)+len(pageerrs)}건: {(errs+pageerrs)[:3]}")
    if m['igHidden']:
        if m['items'] and m['items'][0]['id'] in ('pickBanner', 'guideBn'):
            print('  OK 숨김 상태 — 첫 카드가 MY PICK')
        if m2['overflowX'] != 0: fail(f"PC 가로 넘침 {m2['overflowX']}px")
    else:
        first = m['items'][0] if m['items'] else {}
        if first.get('id') != 'igHomeCard': fail(f"첫 카드가 인게임이 아님: {first.get('id')}")
        else: print('  OK 인게임 카드가 홈 첫 번째')
        ig = [x for x in m['items'] if x['id'] == 'igHomeCard'][0]
        others = {x['id']: x for x in m['items'] if x['id'] in ('pickBanner', 'cheerBn')}
        for k, v in others.items():
            if ig['top'] >= v['top']: fail(f"{k}({v['top']}) 가 인게임 카드({ig['top']})보다 위")
            else: print(f'  OK {k} 보다 위 (ig {ig["top"]} < {k} {v["top"]})')
        print('  PC 첫 카드:', m2['items'][0]['id'] if m2['items'] else None)
        if m2['items'] and m2['items'][0]['id'] != 'igHomeCard': fail('PC 첫 카드가 인게임이 아님')
    print('  shot', sc)
    print('  RESULT', 'PASS' if ok else 'FAIL')
    return ok

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--mode', default='ingame', choices=['ingame', 'nogame', 'real'])
    ap.add_argument('--local', action='store_true')
    ap.add_argument('--tag', default='')
    a = ap.parse_args()
    srv = serve() if a.local else None
    base = f'http://127.0.0.1:{PORT}/index.html' if a.local else 'https://dk-signal.vercel.app/'
    try:
        ok = run(a.mode, base, a.tag or a.mode)
    finally:
        if srv: srv.shutdown()
    sys.exit(0 if ok else 1)
