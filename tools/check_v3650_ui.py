#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.65.0 통합 검수 — 390×844
  ① Sumika 응원 카드 한국어 번역(서버 번역 경로 · 실제 호출)
  ② 팬 응원 탭 메시지북 참여 바 슬림(수정 전/후 높이 비교) + '02 이번 주 팬 앙케이트'
  ③ 칭호 배지 — 기존 글(타 언어 문자열)도 보는 언어로(딮붕이1 ↔ DKBungi1, 101종 역매핑)
  ④ 솔랭 카드에 가짜 📺 리플레이 버튼이 없는지
서버: DK_SEED=1 PORT=8792 node tools/dev_server.js
실행: python3 tools/check_v3650_ui.py
"""
import os, sys, json, time, subprocess, urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8792')
OUT = '/workspace/downloads/dk-signal/v3650'
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'vi']


def api(path, method='GET', body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def start_server():
    env = dict(os.environ, DK_SIM='1', DK_SEED='1', PORT='8792', DK_FIXTURE='none')
    p = subprocess.Popen(['node', 'tools/dev_server.js'], cwd=os.path.join(os.path.dirname(__file__), '..'),
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + '/api/config', timeout=2).read()
            return p
        except Exception:
            time.sleep(0.3)
    raise SystemExit('dev server did not start')


SEED = [
    # ① 쇼메이커 카드 — 베트남어 'Sumika' 응원(오역 교정 대상)
    {'player': 'showmaker', 'nick': 'Linh', 'lang': 'vi', 'time': '18:10',
     'text': 'Sumika cố lên nhé', 'id': 'seedsumika1'},
    # ③ 칭호 배지 — ① 타 언어 문자열만 저장된 기존 글 ② 새 글(titleId 동봉) ③ 한국어 문자열
    {'player': 'doran', 'nick': 'cá cơm', 'lang': 'vi', 'time': '17:40',
     'text': 'Doran ơi cố lên!', 'title': 'Ddimbungi 1', 'tag': '4821', 'id': 'seedtitle1'},
    {'player': 'doran', 'nick': '도토리', 'lang': 'ko', 'time': '17:20',
     'text': '도란 오늘도 화이팅!', 'title': '🌰 풀스택 도토리', 'titleId': 't002', 'tag': '7777', 'id': 'seedtitle2'},
    {'player': 'doran', 'nick': 'アキ', 'lang': 'ja', 'time': '17:00',
     'text': 'ドラン、今日も頑張って！', 'title': 'Dorotidan joined', 'tag': '3030', 'id': 'seedtitle3'},
    {'player': 'doran', 'nick': 'Hana', 'lang': 'en', 'time': '16:40',
     'text': 'Let’s go Doran!', 'title': 'ドトリ団 入団', 'tag': '9090', 'id': 'seedtitle4'},
]


CLOSE_JS = """() => {
  ['supPop','votePop','upPop'].forEach(id => { const el = document.getElementById(id); if (el) el.hidden = true; });
  document.body.classList.remove('is-sheet');
  return true;
}"""


def main():
    srv = start_server()
    report = {'errors': [], 'shots': []}
    try:
        api('/__seed', 'POST', {'items': SEED})

        # 서버 번역 경로 확인(실제 번역 API 사용)
        tr = api('/api/cheer?tr=1&to=ko&from=vi&text=' + urllib.parse.quote('Sumika cố lên nhé'))
        report['translate'] = tr

        with sync_playwright() as p:
            b = p.chromium.launch(args=['--no-sandbox'])
            for lang in LANGS:
                ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                    timezone_id='Asia/Seoul', locale='ko-KR')
                page = ctx.new_page()
                page.on('pageerror', lambda e: report['errors'].append('PAGEERR: ' + str(e)))
                page.on('console', lambda m: report['errors'].append('CONSOLE: ' + m.text) if m.type == 'error' else None)
                page.add_init_script("""
                  try{
                    localStorage.setItem('dk.signal.lang','%s');
                    localStorage.setItem('dk.signal.device','dev-v3650-check');
                    localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'',slots:[]}));
                    localStorage.setItem('dk.signal.update.seen','3.65.0');
                    localStorage.setItem('dk.signal.tr.on','false');
                  }catch(e){}
                """ % lang)
                page.goto(BASE + '/index.html?tab=cheer&v=3650', wait_until='domcontentloaded')
                page.wait_for_timeout(2600)
                # 응원 탭 열기
                page.evaluate("() => { const t=document.querySelector('[data-tab=\"cheer\"]'); if(t) t.click(); }")
                page.wait_for_timeout(700)
                page.evaluate(CLOSE_JS)
                page.wait_for_timeout(600)

                info = page.evaluate("""() => {
                  /* v3.65.1 — 참여 바(#mkJoin)·코너 칩(#mkQuick)은 삭제. 없음을 함께 확인합니다. */
                  const bar = document.querySelector('#mkJoin .mk-join-in');
                  const chip = document.querySelector('.mk-q[data-mk-corner="poll"]');
                  const r = bar ? bar.getBoundingClientRect() : null;
                  return {
                    barGone: !document.getElementById('mkJoin') && !document.getElementById('mkQuick'),
                    barH: r ? Math.round(r.height) : null,
                    barText: bar ? bar.innerText.replace(/\\n/g, ' | ') : '',
                    chip02: chip ? chip.innerText.replace(/\\n/g, ' ') : '',
                    joinSub: (document.querySelector('#mkJoinSub') || {}).textContent || ''
                  };
                }""")
                report['layout_' + lang] = info
                page.screenshot(path=OUT + '/01-cheer-top-%s.png' % lang)

                # 수정 전(옛 CSS) 높이 비교 — 같은 화면에 옛 규칙을 덮어씌워 측정
                old_h = page.evaluate("""() => {
                  const st = document.createElement('style');
                  st.id='oldcss';
                  st.textContent = `.mk-join-in{padding:10px 12px !important;border-radius:16px !important;gap:10px !important}
                    .mk-bk{width:34px !important;height:34px !important;font-size:calc(16px*var(--fs)) !important;border-radius:11px !important}
                    .mk-tx{display:block !important}.mk-t{display:flex !important;font-size:calc(12px*var(--fs)) !important}
                    .mk-s{display:block !important;margin-top:3px !important;font-size:calc(9px*var(--fs)) !important}`;
                  document.head.appendChild(st);
                  const bar = document.querySelector('#mkJoin .mk-join-in');
                  const h = bar ? Math.round(bar.getBoundingClientRect().height) : null;
                  st.remove();
                  return h;
                }""")
                report['oldH_' + lang] = old_h

                # ③ 칭호 배지 — 응원 카드
                badges = page.evaluate("""() => {
                  return Array.from(document.querySelectorAll('#fcList > li')).map(el => {
                    const nick = el.querySelector('b, .an');
                    const ann = el.querySelector('.ann.cpw');
                    return { nick: nick ? nick.textContent : '', badge: ann ? ann.textContent : '', all: el.innerText.replace(/\\n/g, ' | ').slice(0, 90) };
                  });
                }""")
                report['badges_' + lang] = badges

                if lang in ('ko', 'en'):
                    page.screenshot(path=OUT + '/02-cheer-cards-%s.png' % lang, full_page=False)
                ctx.close()

            # ① 쇼메이커 카드 번역문 확인(KO)
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul')
            page = ctx.new_page()
            page.add_init_script("""try{
                localStorage.setItem('dk.signal.lang','ko');
                localStorage.setItem('dk.signal.device','dev-v3650-check');
                localStorage.setItem('dk.signal.tr.on','true');
              }catch(e){}""")
            page.goto(BASE + '/index.html?tab=cheer&v=3650', wait_until='domcontentloaded')
            page.wait_for_timeout(2000)
            page.evaluate("() => { const t=document.querySelector('[data-tab=\"cheer\"]'); if(t) t.click(); }")
            page.wait_for_timeout(1200)
            page.evaluate(CLOSE_JS)
            # 쇼메이커 선택
            page.evaluate("() => { const b=document.querySelector('[data-player=\"showmaker\"]'); if(b) b.click(); }")
            page.wait_for_timeout(3500)
            sm = page.evaluate("""() => Array.from(document.querySelectorAll('#fcList > li')).map(el => el.innerText.replace(/\\n/g, ' | ')).filter(t => t.indexOf('Sumika') > -1 || t.indexOf('스미카') > -1 || t.indexOf('쇼메이커') > -1)""")
            report['sumika_card'] = sm
            page.screenshot(path=OUT + '/03-sumika-ko.png')

            # ④ 솔랭 카드 — 가짜 리플레이 버튼 없음
            page.goto(BASE + '/index.html?tab=solo&v=3650', wait_until='domcontentloaded')
            page.wait_for_timeout(3500)
            page.evaluate(CLOSE_JS)
            page.wait_for_timeout(500)
            rep = page.evaluate("""() => {
              const btn = document.querySelectorAll('[data-replay], .si-replay-tag, .si-replay-btn');
              const rows = document.querySelectorAll('.si-row, .sd-row, .sol-row, table tr, li').length;
              return { fakeReplay: btn.length, rows: rows, soloVisible: !!document.querySelector('#solPane, #soloPane, .solo-card'),
                       hasReplayWord: document.body.innerText.indexOf('리플레이') > -1 };
            }""")
            report['solo'] = rep
            page.screenshot(path=OUT + '/04-solo-no-replay.png')
            ctx.close()
            b.close()
    finally:
        srv.terminate()

    print(json.dumps(report, ensure_ascii=False, indent=1))
    with open(OUT + '/report.json', 'w') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    import urllib.parse
    main()
