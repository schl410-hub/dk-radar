"""🎟️ /api/ticketing 동작 검증 (v3.56.2) — Vercel 없이 실제 핸들러 코드 그대로

    python3 tools/check_ticketing_v3562.py

  · 공개 GET: 누적 참여 수 · 모드별 TOP 10 (최근 기록·최고 기록은 내려가지 않음)
  · POST: 성공/실패 집계 · 모드 별칭(hell → final) · 닉네임 금칙어 → 익명 · 12자 제한
  · 랭킹: 빠른 순 · 같은 닉네임은 가장 빠른 기록만 · 차단 닉네임은 랭킹에서 제외
  · 관리자 GET: 총계·오늘·모드별·최근 30건·최고 기록·차단 목록 (PIN 필요)
  · 관리자 POST blockNick / unblockNick · 게임 POST checkNick

저장소는 UPSTASH 환경변수가 없으므로 store.js 메모리 백엔드를 씁니다(한 실행 안에서만).
Node 가 없는 환경에서도 돌도록, 브라우저(Playwright)에서 CommonJS 모듈을 그대로 불러 실행합니다.
"""
import json
import os
import pathlib
import sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = [
    'api/_lib/store.js', 'api/_lib/questions.js', 'api/_lib/cheer.js',
    'api/_lib/http.js', 'api/_lib/adminauth.js', 'api/_lib/ticketing.js', 'api/ticketing.js',
]

LOADER = r"""
(function(){
  var defs = {}, cache = {};
  window.__define = function(name, fn){ defs[name] = fn; };
  function normalize(from, name){
    if (name.charAt(0) !== '.') return name;
    var base = from.split('/').slice(0, -1);
    var parts = name.split('/');
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === '.') continue;
      if (parts[i] === '..') base.pop(); else base.push(parts[i]);
    }
    return base.join('/');
  }
  var cryptoShim = { createHash: function(){ return { update: function(){ return this; }, digest: function(){ return 'a'.repeat(64); } }; } };
  function req(from, name){
    if (name === 'crypto') return cryptoShim;
    var id = normalize(from, name);
    if (id.slice(-3) !== '.js') id += '.js';
    if (!defs[id]) throw new Error('module not found: ' + id);
    if (cache[id]) return cache[id].exports;
    var m = { exports: {} };
    cache[id] = m;
    defs[id](m, m.exports, function(n){ return req(id, n); });
    return m.exports;
  }
  window.__require = function(id){ return req('', id); };
  window.__fetchCalls = 0;
  window.process = { env: {} };   /* Vercel 런타임 대신 — UPSTASH 환경변수 없음 = 메모리 백엔드 */
  // store.js 는 UPSTASH 환경변수가 없으면 메모리 백엔드라 fetch 를 부르지 않습니다.
  window.fetch = function(){ window.__fetchCalls++; return Promise.reject(new Error('network disabled in check')); };
})();
"""

TEST = r"""
window.__run = async function(){
  var tk = window.__require('api/ticketing.js');   // 핸들러
  var lib = window.__require('api/_lib/ticketing');
  var out = [];
  function ck(name, ok, detail){ out.push({ name: name, ok: !!ok, detail: detail === undefined ? null : detail }); }

  function call(method, body, opts){
    var o = opts || {};
    var headers = Object.assign({ 'x-forwarded-for': o.ip || '203.0.113.7' }, o.headers || {});
    var req = { method: method, headers: headers, socket: { remoteAddress: '203.0.113.7' } };
    if (method === 'POST') req.body = body || {};
    return new Promise(function(resolve){
      var state = { status: 0 };
      var res = {
        status: function(s){ state.status = s; return res; },
        setHeader: function(){},
        send: function(t){ var b = null; try { b = JSON.parse(t); } catch(e) { b = t; } resolve({ status: state.status, body: b }); },
        end: function(t){ var b = null; try { b = JSON.parse(t); } catch(e) { b = null; } resolve({ status: state.status, body: b }); }
      };
      Promise.resolve(tk(req, res)).catch(function(e){ resolve({ status: 500, body: { error: String(e && e.message) } }); });
    });
  }
  function play(mode, success, ms, nick, extra){
    return call('POST', Object.assign({ mode: mode, success: success, durationMs: ms, nickname: nick,
      failReason: success ? null : 'soldout', lang: 'ko', ts: Date.now() }, extra || {}));
  }

  var PIN = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45';
  var ADMIN = { headers: { 'x-admin-pin': PIN } };

  /* 1) 빈 상태 */
  var r = await call('GET');
  ck('공개 GET 200', r.status === 200 && r.body && r.body.ok === true, r.status);
  ck('빈 상태 누적 0 · 성공률 0', r.body.total.plays === 0 && r.body.total.ok === 0 && r.body.total.rate === 0, r.body.total);
  ck('빈 상태 랭킹 3모드 빈 배열', ['easy','normal','final'].every(function(m){ return Array.isArray(r.body.leaderboard[m]) && !r.body.leaderboard[m].length; }), r.body.leaderboard);
  ck('공개 GET 에 최근 기록·최고 기록 없음', r.body.recent === undefined && r.body.best === undefined && r.body.blocked === undefined, Object.keys(r.body));

  /* 2) 한 판씩 쌓기 */
  await play('easy', true, 11200, '테스터');
  await play('easy', true, 9800, '테스터');
  await play('easy', true, 13100, '민트초코러버');
  await play('chaos', true, 12000, '쵸비팬');
  await play('normal', true, 8500, '');
  await play('hell', false, 21000, '도토리단');
  await play('final', true, 26400, '도토리단');

  r = await call('GET');
  ck('누적 7판 · 성공 6', r.body.total.plays === 7 && r.body.total.ok === 6 && r.body.total.fail === 1, r.body.total);
  ck('성공률 85.7%', r.body.total.rate === 85.7, r.body.total.rate);
  ck('모드 별칭 chaos→normal', r.body.byMode.normal.plays === 2 && r.body.byMode.normal.ok === 2, r.body.byMode.normal);
  ck('모드 별칭 hell→final', r.body.byMode.final.plays === 2 && r.body.byMode.final.ok === 1 && r.body.byMode.final.fail === 1, r.body.byMode.final);
  ck('여유 3판', r.body.byMode.easy.plays === 3 && r.body.byMode.easy.ok === 3, r.body.byMode.easy);

  var easy = r.body.leaderboard.easy;
  ck('여유 랭킹 = 같은 닉네임 가장 빠른 기록만 2줄', easy.length === 2, easy);
  ck('여유 1위 테스터 9.80초', easy[0] && easy[0].nick === '테스터' && easy[0].ms === 9800 && easy[0].rank === 1, easy[0]);
  ck('여유 2위 민트초코러버 13.10초', easy[1] && easy[1].nick === '민트초코러버' && easy[1].ms === 13100 && easy[1].rank === 2, easy[1]);
  ck('빠른 순 정렬', easy[0].ms <= easy[1].ms, [easy[0].ms, easy[1].ms]);
  ck('익명 기록은 익명 팬으로', r.body.leaderboard.normal.some(function(x){ return x.nick === '익명 팬' && x.ms === 8500; }), r.body.leaderboard.normal);
  ck('실패한 판은 랭킹에 없음', r.body.leaderboard.final.length === 1 && r.body.leaderboard.final[0].ms === 26400, r.body.leaderboard.final);
  ck('랭킹 시각 형식', /^\d{4}-\d{2}-\d{2}T/.test(easy[0].at), easy[0].at);

  /* 3) 닉네임 검사 */
  var bad = await play('easy', true, 9000, '병신');
  ck('금칙어 닉네임 → 익명 처리', bad.body.ok === true && bad.body.nick === '익명 팬' && bad.body.nickError === 'nick_word', bad.body);
  var long = await play('easy', true, 9000, '가나다라마바사아자차카타파');
  ck('13자 닉네임 → 익명 처리', long.body.nick === '익명 팬' && long.body.nickError === 'nick_length', long.body);
  var twelve = await play('easy', true, 8700, '가나다라마바사아자차카타');
  ck('12자 닉네임은 저장', twelve.body.nick === '가나다라마바사아자차카타' && twelve.body.nickError === null, twelve.body);
  var reserved = await play('easy', true, 8700, '운영자');
  ck('예약어 닉네임 → 익명', reserved.body.nick === '익명 팬' && reserved.body.nickError === 'nick_reserved', reserved.body);

  var chk = await call('POST', { action: 'checkNick', nickname: '병신' });
  ck('checkNick: 금칙어는 ok:false', chk.status === 200 && chk.body.ok === false && chk.body.error === 'nick_word', chk.body);
  var chk2 = await call('POST', { action: 'checkNick', nickname: '정상닉네임' });
  ck('checkNick: 정상은 ok:true', chk2.status === 200 && chk2.body.ok === true && chk2.body.label === '정상닉네임', chk2.body);

  /* 4) 관리자 GET */
  r = await call('GET', null, ADMIN);
  ck('관리자 GET 200', r.status === 200 && r.body.ok, r.status);
  ck('관리자 최근 기록 11건', Array.isArray(r.body.recent) && r.body.recent.length === 11, r.body.recent && r.body.recent.length);
  ck('관리자 최고 기록 easy 8.70초', r.body.best.easy && r.body.best.easy.ms === 8700, r.body.best.easy);
  ck('관리자 오늘 합계 11판', r.body.today.plays === 11, r.body.today);
  ck('관리자 차단 목록 기본 빈 배열', Array.isArray(r.body.blocked) && r.body.blocked.length === 0, r.body.blocked);

  /* 5) 닉네임 차단 */
  var noPin = await call('POST', { action: 'blockNick', nickname: '테스터' });
  ck('PIN 없이 차단 → 401', noPin.status === 401, noPin.status);
  var blk = await call('POST', { action: 'blockNick', nickname: '테스터' }, ADMIN);
  ck('PIN 있으면 차단 200 · 랭킹에서 그 닉네임 제거', blk.status === 200 && blk.body.ok && blk.body.removed === 1, blk.body);
  r = await call('GET');
  ck('차단 닉네임은 공개 랭킹에서 사라짐', !r.body.leaderboard.easy.some(function(x){ return x.nick === '테스터'; }), r.body.leaderboard.easy);
  ck('차단해도 누적 수는 그대로', r.body.total.plays === 11, r.body.total.plays);
  var blockedPlay = await play('easy', true, 5000, '테스터');
  ck('차단된 닉네임으로 다시 기록 → 익명', blockedPlay.body.nick === '익명 팬' && blockedPlay.body.nickError === 'nick_blocked', blockedPlay.body);
  var unblk = await call('POST', { action: 'unblockNick', nickname: '테스터' }, ADMIN);
  ck('차단 해제 200', unblk.status === 200 && unblk.body.ok, unblk.body);
  r = await call('GET', null, ADMIN);
  ck('차단 해제 뒤 목록 비어 있음', r.body.blocked.length === 0, r.body.blocked);

  /* 6) 이상한 값 */
  var weird = await play('???', true, -50, '');
  ck('모르는 모드는 normal · 음수 시간은 0', weird.body.mode === 'normal' && weird.body.ms === 0, weird.body);
  var tooLong = await play('easy', true, 99999999, '오래걸림');
  ck('10분 넘는 시간은 잘라 냄', tooLong.body.ms === 600000, tooLong.body.ms);
  var empty = await call('POST', null);
  ck('빈 본문 → 400 (한 판으로 세지 않음)', empty.status === 400 && empty.body.ok === false, empty.body);
  var wrong = await call('DELETE');
  ck('DELETE → 405', wrong.status === 405, wrong.status);
  ck('메모리 백엔드에서 네트워크 호출 0회', window.__fetchCalls === 0, window.__fetchCalls);

  /* 7) 관리자 기록 초기화(0판) */
  await call('POST', { action: 'blockNick', nickname: '민트초코러버' }, ADMIN);
  var resetNoPin = await call('POST', { action: 'resetAll' });
  ck('PIN 없이 초기화 → 401', resetNoPin.status === 401, resetNoPin.status);
  var reset = await call('POST', { action: 'resetAll' }, ADMIN);
  ck('PIN 있으면 초기화 200', reset.status === 200 && reset.body.ok === true, reset.body);
  r = await call('GET');
  ck('초기화 뒤 누적 0판 · 성공률 0', r.body.total.plays === 0 && r.body.total.ok === 0 && r.body.total.rate === 0, r.body.total);
  ck('초기화 뒤 오늘 0판', r.body.today.plays === 0, r.body.today);
  ck('초기화 뒤 모드별 0', ['easy','normal','final'].every(function(m){ return r.body.byMode[m].plays === 0; }), r.body.byMode);
  ck('초기화 뒤 랭킹 3모드 빔', ['easy','normal','final'].every(function(m){ return !r.body.leaderboard[m].length; }), r.body.leaderboard);
  r = await call('GET', null, ADMIN);
  ck('초기화 뒤 최근 기록 0 · 최고 기록 없음', r.body.recent.length === 0 && Object.keys(r.body.best).length === 0, { recent: r.body.recent.length, best: r.body.best });
  ck('차단 목록은 남김', r.body.blocked.length === 1 && r.body.blocked[0].nick === '민트초코러버', r.body.blocked);
  await play('easy', true, 7000, '새팬');
  r = await call('GET');
  ck('초기화 뒤 새 판은 다시 쌓임', r.body.total.plays === 1 && r.body.leaderboard.easy.length === 1 && r.body.leaderboard.easy[0].nick === '새팬', { total: r.body.total, lb: r.body.leaderboard.easy });

  return out;
};
"""


def main():
    defs = {f: (ROOT / f).read_text(encoding='utf-8') for f in FILES}
    html = ['<!doctype html><meta charset="utf-8"><script>', LOADER, '</script><script>']
    for name, code in defs.items():
        html.append('window.__define(%s, function(module, exports, require){\n' % json.dumps(name))
        html.append(code)
        html.append('\n});\n')
    html.append('</script><script>')
    html.append(TEST)
    html.append('</script>')

    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        pg = b.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.set_content(''.join(html))
        results = pg.evaluate('() => window.__run()')
        b.close()

    passed = sum(1 for r in results if r['ok'])
    for r in results:
        line = ('PASS ' if r['ok'] else 'FAIL ') + r['name']
        if r['detail'] is not None:
            line += ' :: ' + json.dumps(r['detail'], ensure_ascii=False)[:220]
        print(line)
    if errs:
        print('PAGE ERRORS:', errs)
    total = len(results)
    print('\n%s — %d/%d' % ('OK' if passed == total and not errs else 'FAIL', passed, total))
    sys.exit(0 if passed == total and not errs else 1)


if __name__ == '__main__':
    main()
