#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.1 긴급 수정 검증 — 라이브 홈 MY PICK 카드의 칩 줄(#guideBn) 겹침 확인.
   390x844 모바일 · 한국어 · 스크린샷 + 겹침 자동 판정(사각형 교차)."""
import os, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-3621')
os.makedirs(OUT, exist_ok=True)
BASE = 'https://dk-signal.vercel.app/'

KILL_POPS = """() => {
  document.querySelectorAll('#supPop,#votePop,#upPop,#themeModal,.lg-modal').forEach(e=>{e.hidden=true;e.style.display='none';});
  document.body.classList.remove('is-sheet');
}"""

# #guideBn(칩 줄)과 카드 안 다른 박스들이 실제로 겹치는지
OVERLAP_JS = """() => {
  const r = el => { const b = el.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height,t:b.top,b:b.bottom}; };
  const inter = (a,c) => {
    const w = Math.min(a.x+a.w, c.x+c.w) - Math.max(a.x, c.x);
    const h = Math.min(a.y+a.h, c.y+c.h) - Math.max(a.y, c.y);
    return (w > 1 && h > 1) ? +(w*h).toFixed(1) : 0;
  };
  const gd = document.querySelector('#guideBn');
  const out = {guide:null, hidden: !gd || gd.hidden, hits: []};
  if(!gd || gd.hidden) return out;
  const g = r(gd); out.guide = g;
  const cands = document.querySelectorAll('.hero .hero-dday, .hero .hero-live, .hero .hero-links, .hero .hero-top, .hero .hero-chips, .hm-block, #ddayBn, #gameBn');
  cands.forEach(el => {
    if (!el || el.hidden) return;
    const b = r(el);
    const a = inter(g, b);
    if (a > 0) out.hits.push({cls: (el.className||el.id||'').toString(), area: a, box: b});
  });
  out.offsetTop = g.top; out.height = g.h;
  return out;
}"""


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        page.goto(BASE, wait_until='networkidle')
        page.wait_for_timeout(2500)
        page.evaluate(KILL_POPS)
        page.wait_for_timeout(400)
        rep['version'] = page.evaluate("fetch('/api/config').then(r=>r.json()).then(d=>d.version)")
        rep['sw'] = page.evaluate("navigator.serviceWorker.getRegistrations().then(rs=>rs.length)")
        page.screenshot(path=os.path.join(OUT, 'home-ko-mobile.png'))
        hero = page.query_selector('.hero')
        if hero:
            hero.screenshot(path=os.path.join(OUT, 'mypick-ko-mobile.png'))
        rep['overlap'] = page.evaluate(OVERLAP_JS)
        rep['errors'] = errs[:6]
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
