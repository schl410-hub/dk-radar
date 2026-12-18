#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.3 — 🔔 푸시 구독 자동 점검·재연결 브라우저 검증 (Playwright · 가짜 구독)

  서버: DK_SIM=1 PORT=8791 node tools/dev_server.js
  실행: python3 tools/check-push-verify-v3673.py

  확인
   ① 알림이 켜진 기기에서 앱을 열면 서버에 구독 상태를 한 번 확인
   ② missing  → [테스트 알림] 없이 바로 다시 등록(POST)
   ③ gone     → unsubscribe → subscribe → 새 endpoint 로 POST
   ④ registered → 아무것도 다시 보내지 않음
   ⑤ 같은 날 새로고침 → 다시 확인하지 않음 (하루 1회)
   ⑥ 알림 권한이 없으면 확인조차 하지 않음
"""
import datetime
import json
import os
import subprocess
import time
import urllib.parse
import urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791')
OUT = os.environ.get('DK_OUT', '/workspace/downloads/dk-signal/v3673')
os.makedirs(OUT, exist_ok=True)

PUBLIC_KEY = 'BMX2RiMa3eYRgzADpJOuSc4FdizJSb_anABknKqvOa0G5xNVNnT5DK8hq7yI4BLIOvc4JP-18ACwNAWckfFBg44'
OLD_EP = 'https://fcm.googleapis.com/wp/e2e-old-endpoint'
NEW_EP = 'https://fcm.googleapis.com/wp/e2e-new-endpoint'

report = {'checks': [], 'requests': []}
fails = []


def ck(name, cond, extra=None):
    report['checks'].append({'name': name, 'ok': bool(cond), 'extra': extra})
    print(('  ✓ ' if cond else '  ✗ ') + name + ('' if cond or extra is None else '  → ' + json.dumps(extra, ensure_ascii=False)))
    if not cond:
        fails.append(name)


def start_server():
    env = dict(os.environ, DK_SIM='1', PORT='8791', DK_FIXTURE='none')
    p = subprocess.Popen(['node', 'tools/dev_server.js'], cwd=os.path.join(os.path.dirname(__file__), '..'),
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + '/api/config', timeout=2).read()
            return p
        except Exception:
            time.sleep(0.3)
    raise SystemExit('dev server did not start')


MINI = {
    'official': {'ok': True, 'next': None, 'matches': [], 'standings': []},
    'solo': {'ok': True, 'players': [], 'source': 'fixture'},
    'live': {'ok': True, 'liveCount': 0, 'stations': []},
    'dk-youtube': {'ok': True, 'players': []},
    'notices': {'ok': True, 'notices': []},
    'notiflog': {'ok': True, 'items': []},
    'questions': {'ok': True, 'today': None},
    'cheer': {'ok': True, 'items': [], 'total': 0, 'counts': {}},
    'board': {'ok': True, 'items': [], 'total': 0},
    'pop': {'ok': True, 'items': []},
    'ticketing': {'ok': True, 'visible': False, 'phase': 'hidden', 'weeks': []},
}


class Router:
    """앱이 부르는 API 를 가짜로 응답하며 호출 기록을 남깁니다."""

    def __init__(self):
        self.status = 'registered'      # registered | missing | gone
        self.gets = []
        self.posts = []
        self.permission = 'granted'

    def handler(self, route):
        req = route.request
        url = req.url
        path = url.split('?')[0].rsplit('/api/', 1)[-1]
        if path == 'config':
            body = {
                'ok': True, 'admin': False, 'version': '3.67.3',
                'push': {'ready': True, 'publicKey': PUBLIC_KEY},
                'store': {'durable': True}, 'official': MINI['official'], 'subsTotal': 1,
                'serverTime': datetime.datetime.now(datetime.timezone.utc).isoformat()
            }
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
        if path == 'subscribe':
            if req.method == 'GET':
                self.gets.append(url)
                body = {'ok': True, 'total': 1, 'durable': True, 'id': 'e2e', 'prefs': None}
                if self.status == 'gone':
                    body.update({'registered': True, 'gone': True, 'status': 'gone'})
                elif self.status == 'missing':
                    body.update({'registered': False, 'gone': False, 'status': 'missing'})
                else:
                    body.update({'registered': True, 'gone': False, 'status': 'registered'})
                return route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
            if req.method == 'POST':
                try:
                    payload = json.loads(req.post_data or '{}')
                except Exception:
                    payload = {}
                self.posts.append(payload)
                body = {'ok': True, 'created': True, 'total': 2, 'durable': True, 'pushReady': True, 'renew': False}
                return route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
            if req.method == 'DELETE':
                return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'removed': True}))
        if path in MINI:
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(MINI[path]))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))


FAKE_SW = """
  (() => {
    const state = {
      unsub: 0, subscribes: 0, gets: 0, endpoint: '%s', permission: '%s'
    };
    window.__fx = state;
    function makeSub(ep) {
      return {
        endpoint: ep,
        toJSON: function () { return { endpoint: ep, keys: { p256dh: 'BMr_e2e_p256dh_key_for_test_only_0000000000000000000000000000000000000000000000000000000000', auth: 'e2e-auth-key' } }; },
        unsubscribe: function () { state.unsub++; return Promise.resolve(true); }
      };
    }
    state.sub = makeSub('%s');
    const reg = {
      installing: null, waiting: null, active: { state: 'activated' },
      pushManager: {
        getSubscription: function () { state.gets++; return Promise.resolve(state.sub); },
        subscribe: function () {
          state.subscribes++;
          state.sub = makeSub('%s');
          return Promise.resolve(state.sub);
        }
      },
      showNotification: function () { return Promise.resolve(); },
      update: function () { return Promise.resolve(); },
      scope: location.origin + '/',
      addEventListener: function () {},
      removeEventListener: function () {}
    };
    try {
      Object.defineProperty(navigator.serviceWorker, 'ready', { get: function () { return Promise.resolve(reg); }, configurable: true });
      navigator.serviceWorker.register = function () { return Promise.resolve(reg); };
      navigator.serviceWorker.getRegistration = function () { return Promise.resolve(reg); };
    } catch (e) { window.__fxErr = String(e); }
    try {
      Object.defineProperty(window, 'Notification', {
        value: {
          permission: '%s',
          requestPermission: function () { return Promise.resolve('%s'); },
          maxActions: 2
        }, configurable: true, writable: true
      });
      if (!('PushManager' in window)) Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true });
    } catch (e) { window.__fxErr = String(e); }
  })();
"""


def open_app(page, permission='granted'):
    page.add_init_script(FAKE_SW % (OLD_EP, permission, OLD_EP, NEW_EP, permission, permission))
    page.add_init_script("""
      try{
        if(!localStorage.getItem('__e2e_push_ready')){
          localStorage.setItem('__e2e_push_ready','1');
          localStorage.removeItem('dk.signal.push.verify.v2');
          localStorage.setItem('dk.signal.entryPop.closed','2026-12-14');
          localStorage.setItem('dk.signal.update.seen','3.67.0');
        }
      }catch(e){}
    """)
    page.goto(BASE + '/?tab=feed', wait_until='domcontentloaded')
    page.wait_for_timeout(2500)


def main():
    srv = start_server()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=['--no-sandbox'])

            def ctx_new():
                c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR')
                return c, c.new_page()

            print('\n[1] 서버 목록에 없는 구독(missing) → [테스트 알림] 없이 다시 등록')
            r1 = Router(); r1.status = 'missing'
            c1, pg1 = ctx_new(); pg1.route('**/api/**', r1.handler)
            errs = []
            pg1.on('pageerror', lambda e: errs.append(str(e)))
            open_app(pg1)
            fx = pg1.evaluate("() => ({get: window.__fx.gets, sub: window.__fx.subscribes, unsub: window.__fx.unsub, ep: window.__fx.sub.endpoint, err: window.__fxErr || null})")
            ck('앱을 열면 서버에 구독 상태를 확인(GET 1회)', len(r1.gets) == 1, {'gets': len(r1.gets), 'fx': fx})
            q1 = r1.gets[0] if r1.gets else ''
            ck('GET 에 이 기기의 endpoint 를 실어 보냄',
               urllib.parse.parse_qs(urllib.parse.urlsplit(q1).query).get('endpoint', [''])[0] == OLD_EP, r1.gets[:1])
            ck('missing 이면 새 구독을 만들지 않고 그대로 다시 등록(POST)', fx['sub'] == 0 and fx['unsub'] == 0, fx)
            ck('v3.67.26 점검 GET 에 truth=1 (정본 확인)', urllib.parse.parse_qs(urllib.parse.urlsplit(q1).query).get('truth', [''])[0] == '1', r1.gets[:1])
            ck('재등록 POST 가 나감 (앱 열 때 1 + 점검 1)', len(r1.posts) >= 2 and any((po.get('subscription') or {}).get('endpoint') == OLD_EP for po in r1.posts),
               len(r1.posts))
            ck('v3.67.26 missing 재등록 POST 에 force:true', any(po.get('force') is True for po in r1.posts), len(r1.posts))
            ck('확인한 endpoint·시각을 기기에 남김', pg1.evaluate("() => { try { return JSON.parse(localStorage.getItem('dk.signal.push.verify.v2')).ep; } catch(e) { return String(e); } }") == OLD_EP,
               pg1.evaluate("() => localStorage.getItem('dk.signal.push.verify.v2')"))
            ck('조용히 처리 — 화면에 안내 배너 없음', pg1.evaluate("() => { const n = document.getElementById('liveNote'); return n ? (n.hidden || !n.textContent.trim()) : true; }"))
            ck('JS 오류 0', len(errs) == 0, errs[:3])
            c1.close()

            print('\n[2] 만료(410 Gone) → unsubscribe → subscribe → 새 endpoint 로 등록')
            r2 = Router(); r2.status = 'gone'
            c2, pg2 = ctx_new(); pg2.route('**/api/**', r2.handler)
            open_app(pg2)
            fx = pg2.evaluate("() => ({get: window.__fx.gets, sub: window.__fx.subscribes, unsub: window.__fx.unsub, ep: window.__fx.sub.endpoint})")
            ck('만료를 확인하고 기존 구독을 버림', fx['unsub'] >= 1, fx)
            ck('새 구독을 받음', fx['sub'] >= 1 and fx['ep'] == NEW_EP, fx)
            ck('새 endpoint 로 다시 등록', any((po.get('subscription') or {}).get('endpoint') == NEW_EP for po in r2.posts), [ (po.get('subscription') or {}).get('endpoint') for po in r2.posts ])
            ck('새 endpoint 를 확인 기록으로 남김', pg2.evaluate("() => { try { return JSON.parse(localStorage.getItem('dk.signal.push.verify.v2')).ep; } catch(e) { return String(e); } }") == NEW_EP,
               pg2.evaluate("() => localStorage.getItem('dk.signal.push.verify.v2')"))
            ck('알림 설정(prefs)을 함께 보냄', any('prefs' in po for po in r2.posts), len(r2.posts))
            c2.close()

            print('\n[3] 멀쩡한 구독(registered) → 아무것도 다시 보내지 않음')
            r3 = Router(); r3.status = 'registered'
            c3, pg3 = ctx_new(); pg3.route('**/api/**', r3.handler)
            open_app(pg3)
            fx = pg3.evaluate("() => ({get: window.__fx.gets, sub: window.__fx.subscribes, unsub: window.__fx.unsub})")
            ck('상태 확인은 함 (GET 1회)', len(r3.gets) == 1, len(r3.gets))
            ck('새 구독을 만들지 않음', fx['sub'] == 0 and fx['unsub'] == 0, fx)
            ck('앱을 열 때의 등록 1회 말고는 더 보내지 않음', len(r3.posts) == 1, len(r3.posts))
            ck('확인 시각을 남김', pg3.evaluate("() => { try { return !!JSON.parse(localStorage.getItem('dk.signal.push.verify.v2')).at; } catch(e) { return false; } }"))

            print('\n[4] 같은 날 새로고침 — 다시 확인하지 않음 (하루 1회)')
            pg3.reload(wait_until='domcontentloaded')
            pg3.wait_for_timeout(2500)
            ck('두 번째 열기에서는 GET 이 늘지 않음', len(r3.gets) == 1, len(r3.gets))
            c3.close()

            print('\n[5] 다음 날 다시 열면 한 번 더 확인')
            c5, pg5 = ctx_new(); pg5.route('**/api/**', r3.handler)
            open_app(pg5)
            pg5.evaluate("() => { const v = JSON.parse(localStorage.getItem('dk.signal.push.verify.v2')); v.at = v.at - 25 * 3600 * 1000; localStorage.setItem('dk.signal.push.verify.v2', JSON.stringify(v)); }")
            before = len(r3.gets)
            pg5.evaluate("() => window.DKPUSH.verify()")
            pg5.wait_for_timeout(1200)
            ck('하루가 지난 기록이면 다시 확인', len(r3.gets) == before + 1, {'before': before, 'after': len(r3.gets)})
            c5.close()

            print('\n[6] 알림 권한이 없는 기기 — 확인조차 하지 않음')
            r6 = Router(); r6.status = 'missing'
            c6, pg6 = ctx_new(); pg6.route('**/api/**', r6.handler)
            open_app(pg6, permission='default')
            ck('권한이 없으면 GET 0회', len(r6.gets) == 0, len(r6.gets))
            c6.close()

            print('\n[7] 알림을 모두 끈 기기 — 확인하지 않음')
            r7 = Router(); r7.status = 'missing'
            c7, pg7 = ctx_new(); pg7.route('**/api/**', r7.handler)
            pg7.add_init_script("""
              try{
                localStorage.setItem('dk.signal.official','0');
                localStorage.setItem('dk.signal.live','0');
                localStorage.setItem('dk.signal.notice','0');
                ['doran','kanavi','showmaker','smash','delight'].forEach(function(k){
                  localStorage.setItem('dk.signal.push.' + k, '0');
                });
                localStorage.setItem('dk.signal.entryPop.closed','2026-12-14');
                localStorage.setItem('dk.signal.update.seen','3.67.0');
              }catch(e){}
            """)
            pg7.add_init_script("try{ localStorage.removeItem('dk.signal.push.verify.v2'); }catch(e){}")
            open_app(pg7)
            pg7.evaluate("() => window.DKPUSH.verify()")
            pg7.wait_for_timeout(800)
            ck('이 기기는 알림이 모두 꺼진 상태', pg7.evaluate("() => window.DKPUSH.alertsOn()") is False,
               pg7.evaluate("() => window.DKPUSH.alertsOn()"))
            ck('알림을 끈 기기는 GET 0회', len(r7.gets) == 0, len(r7.gets))
            c7.close()

            b.close()
    finally:
        srv.terminate()

    report['fail'] = fails
    with open(os.path.join(OUT, 'check-push-verify.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('\n== push verify browser ==')
    print('%d passed, %d failed' % (len(report['checks']) - len(fails), len(fails)))
    if fails:
        print('failed:', ' | '.join(fails))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
