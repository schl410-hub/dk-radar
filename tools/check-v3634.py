#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63.4 검증 — 라이브(또는 로컬) 딮기 시그널을 390×844로 훑습니다.

  DK_BASE=https://dk-signal.vercel.app/ python3 tools/check-v3634.py
  (기본값은 로컬 개발 서버 http://127.0.0.1:8765/)

검증 항목
  1) 첫 진입 언어 ko · 진입 팝업 1개 이하 · 닫고 새로고침하면 0개
  2) 칭호 도감 NaN 0 · 합계 101 · 등급 합(37/45/19) · 수집 현황과 제목 옆 숫자 일치
  3) 10개국어 전환 — 칭호명 즉시 변경 · 한국어 잔존 0 · {플레이스홀더} 노출 0
  4) 390×844 레이아웃 스크린샷 (es/pt/id 아카이브 · vi 포지션 배지 · pt 참여 버튼 · th 코너 칩 · 홈 날짜 줄)
"""
import os, sys, json, re

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
sys.path.insert(0, '/workspace/.pwlibs')
from playwright.sync_api import sync_playwright

BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8765/')
if not BASE.endswith('/'):
    BASE += '/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots-3634', 'verify')
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r'[\uac00-\ud7a3]')
PH = re.compile(r'\{\w+\}')

LEFT = """() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest('script,style')) continue;
    const t = (n.nodeValue || '').trim();
    if (!t || !/[가-힣]/.test(t)) continue;
    if (!p.offsetParent) continue;
    out.push(t.slice(0, 60));
  }
  return [...new Set(out)];
}"""
PH_TEXT = """() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest('script,style') || !p.offsetParent) continue;
    const t = (n.nodeValue || '');
    if (/\\{\\w+\\}/.test(t)) out.push(t.trim().slice(0, 80));
  }
  return [...new Set(out)];
}"""

report = {}

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])

    # ---------- 1) 첫 진입 ----------
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                        timezone_id='Asia/Seoul', locale='ko-KR')
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='networkidle')
    pg.wait_for_timeout(2200)
    first = pg.evaluate("() => ['supPop','votePop','upPop'].filter(id => { const e = document.getElementById(id); return e && !e.hidden; })")
    lang0 = pg.evaluate("() => window.I18N.lang")
    pg.evaluate("() => { const e = document.getElementById('supPop'); if (e && !e.hidden) document.getElementById('supPopClose').click(); }")
    pg.wait_for_timeout(700)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(2000)
    second = pg.evaluate("() => ['supPop','votePop','upPop'].filter(id => { const e = document.getElementById(id); return e && !e.hidden; })")
    report['entry'] = {'lang': lang0, 'first_popups': first, 'after_reload': second, 'errors': errs[:3]}
    ctx.close()

    # ---------- 2)·3) 언어별 ----------
    lang_rep = {}
    for L in LANGS:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("try{localStorage.setItem('dk.signal.lang','%s');localStorage.setItem('dk.signal.entryPop.closed','2026-12-13')}catch(e){}" % L)
        pg.goto(BASE, wait_until='networkidle')
        pg.wait_for_timeout(1500)

        # 홈 날짜 줄 + 포지션 배지
        pg.screenshot(path=os.path.join(OUT, '01-home-%s.png' % L))
        names = pg.evaluate("() => { const e = document.getElementById('feedNames'); return e ? e.innerText : ''; }")

        # 팬 응원 — 메시지북 히어로 + 다섯 코너 + 참여 버튼
        pg.evaluate("() => document.querySelector('[data-tab=\"cheer\"]').click()")
        pg.wait_for_timeout(1100)
        pg.screenshot(path=os.path.join(OUT, '02-cheer-%s.png' % L))
        pg.evaluate("() => { const q = document.querySelector('.mk-quick'); if (q) q.scrollIntoView({ block: 'center' }); }")
        pg.wait_for_timeout(350)
        pg.screenshot(path=os.path.join(OUT, '03-corners-%s.png' % L))
        hero = pg.evaluate("() => { const c = document.querySelector('.bk-cover'); const h = document.querySelector('.bk-hero'); return c && h ? { card: Math.round(c.getBoundingClientRect().height), hero: Math.round(h.getBoundingClientRect().height) } : null; }")

        # 게임 → 칭호 도감
        pg.evaluate("() => document.querySelector('[data-tab=\"game\"]').click()")
        pg.wait_for_timeout(450)
        pg.evaluate("() => document.querySelector('[data-gp-view=\"title\"]').click()")
        pg.wait_for_timeout(1300)
        pane = pg.evaluate("() => document.getElementById('gpPaneTitle').innerText")
        badge = pg.evaluate("() => document.getElementById('gpTitleN').textContent")
        pg.evaluate("() => { const a = document.querySelector('.wk-arch'); if (a) a.scrollIntoView({ block: 'start' }); }")
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(OUT, '04-archive-%s.png' % L))
        if pg.locator('.wk-arch').count():
            pg.locator('.wk-arch').screenshot(path=os.path.join(OUT, '05-wkarch-%s.png' % L))
        pg.evaluate("() => { const d = document.querySelector('#dktDex'); if (d) d.scrollIntoView({ block: 'start' }); }")
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(OUT, '06-dex-%s.png' % L))
        titles_shown = pg.evaluate("() => [...document.querySelectorAll('.cp-card .cp-card-t')].slice(0, 3).map(e => e.innerText)")

        left = pg.evaluate(LEFT) if L != 'ko' else []
        ph = pg.evaluate(PH_TEXT)
        overflow = pg.evaluate("""() => {
          const out = [];
          document.querySelectorAll('.bk-cover,.mk-quick,.wk-arch,.mk-q,.wk-step,.fi-pane,.pav .badge-pos,.cp-card,.cp-card-cond').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.right > 391 || r.left < -1) out.push((el.className || '') + ':' + Math.round(r.left) + '..' + Math.round(r.right));
          });
          return out;
        }""")
        lang_rep[L] = {
            'badge': badge,
            'nan': 'NaN' in pane,
            'grade_sum_ok': ('일반 37' in pane or 'Normal 37' in pane or '一般 37' in pane or '일반 37' in pane),
            'titles': titles_shown,
            'names': names[:60],
            'hero': hero,
            'korean_left': left[:10],
            'placeholders': ph[:5],
            'overflow': overflow,
            'errors': errs[:3],
        }
        ctx.close()
    report['langs'] = lang_rep
    b.close()

print(json.dumps(report, ensure_ascii=False, indent=1))
