#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.1 전수 점검 — 모바일 390x844 로 모든 탭을 순회하며
   · 콘솔/페이지 에러
   · 가로 넘침(스크롤 폭 > 화면 폭)
   · 요소 겹침(카드 안 서로 다른 박스가 실제로 교차)
   · 화면에 남은 '-->' 같은 깨진 텍스트
   를 모아 스크린샷과 함께 보고합니다.
   사용: python3 tools/sweep_3621.py [base_url] [lang,lang,...]"""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://dk-signal.vercel.app/'
LANGS = (sys.argv[2].split(',') if len(sys.argv) > 2 else ['ko', 'en', 'ja'])
OUT = os.path.join(APP, 'tools', 'shots-3621', 'sweep')
os.makedirs(OUT, exist_ok=True)

KILL = """() => {
  document.querySelectorAll('#supPop,#votePop,#upPop,#themeModal,.lg-modal').forEach(e=>{e.hidden=true;e.style.display='none';});
  document.body.classList.remove('is-sheet');
}"""

# 같은 카드/패널 안에서 '형제 박스'끼리 실제로 겹치는지(의도된 absolute 배지류는 제외)
OVERLAP = """() => {
  const bad = [];
  const inFlow = el => getComputedStyle(el).position === 'static';
  const boxes = [...document.querySelectorAll('.card, .hero, .panel-head, .tabbar, .hm-block, .today, .home-date')];
  const area = (a,b) => {
    const w = Math.min(a.right,b.right) - Math.max(a.left,b.left);
    const h = Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top);
    return (w > 1 && h > 1) ? w*h : 0;
  };
  for (const host of boxes) {
    const kids = [...host.children].filter(e => e.offsetParent && inFlow(e) && e.getBoundingClientRect().height > 4);
    for (let i=0;i<kids.length;i++) for (let j=i+1;j<kids.length;j++) {
      const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
      if (area(a,b) > 6) bad.push({host: host.className.slice(0,40), a: kids[i].className.slice(0,32), b: kids[j].className.slice(0,32), over: Math.round(area(a,b))});
    }
  }
  return bad.slice(0, 12);
}"""

JUNK = """() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const t = (n.nodeValue || '').trim();
    if (!t || t.length > 120) continue;
    if (/^(-->|->|<!--)$/.test(t) || t.includes('-->')) out.push(t);
  }
  return [...new Set(out)].slice(0, 8);
}"""

TABS = [('home', 'feed'), ('calendar', 'official'), ('cheer', 'cheer'), ('video', 'video'), ('records', 'solo'), ('game', 'game')]


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for lang in LANGS:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)[:160]))
            page.on('console', lambda m: errs.append('CONSOLE ' + m.text[:160]) if m.type == 'error' else None)
            langrep = {}
            for name, tab in TABS:
                page.goto(BASE + '?tab=' + tab + '&lang=' + lang, wait_until='networkidle')
                page.wait_for_timeout(2000)
                page.evaluate(KILL)
                page.wait_for_timeout(500)
                sw = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                shot = os.path.join(OUT, '%s-%s.png' % (name, lang))
                page.screenshot(path=shot)
                langrep[name] = {
                    'overflowX': sw,
                    'overlap': page.evaluate(OVERLAP),
                    'junk': page.evaluate(JUNK),
                    'shot': shot,
                }
            # 게임 탭 안의 도감·칭호 / 친구들 도감
            try:
                page.goto(BASE + '?tab=game', wait_until='networkidle')
                page.wait_for_timeout(1600)
                page.evaluate(KILL)
                page.evaluate("document.querySelector('#gpSwitch [data-gp-view=\"title\"]').click()")
                page.wait_for_timeout(1500)
                s1 = os.path.join(OUT, 'titles-%s.png' % lang)
                page.screenshot(path=s1)
                langrep['titles'] = {'overflowX': page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth"),
                                     'junk': page.evaluate(JUNK), 'shot': s1}
                page.evaluate("document.querySelector('#gpSwitch [data-gp-sub=\"friends\"]').click()")
                page.wait_for_timeout(1200)
                s2 = os.path.join(OUT, 'friends-%s.png' % lang)
                page.screenshot(path=s2)
                langrep['friends'] = {'shot': s2}
            except Exception as e:
                langrep['titlesErr'] = str(e)[:200]
            langrep['errors'] = errs[:8]
            rep[lang] = langrep
            ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
