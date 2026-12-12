#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 굿즈 10개국어 검수 — 상점·목표 카드·단일 상품 시트·결과 화면의 남은 한국어 수집."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363', 'langs')
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
LEFT = """() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest('script,style')) continue;
    const t = (n.nodeValue||'').trim();
    if (!t || !/[가-힣]/.test(t)) continue;
    if (!p.offsetParent && p.tagName !== 'BODY') continue;
    out.push(t.slice(0, 60));
  }
  return [...new Set(out)];
}"""


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for lang in LANGS:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                timezone_id='Asia/Seoul', locale='ko-KR')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.add_init_script("try{ localStorage.setItem('dk.signal.lang','%s'); }catch(e){}" % lang)
            page.goto(BASE + 'games/goods.html?embed=1&theme=dark&lang=' + lang, wait_until='networkidle')
            page.wait_for_timeout(1400)
            page.screenshot(path=os.path.join(OUT, 'shop-%s.png' % lang))
            shop = page.evaluate(LEFT)
            # 목표 카드 펼치기
            page.evaluate("document.querySelector('#goalToggle').click()")
            page.wait_for_timeout(300)
            goal = page.evaluate(LEFT)
            page.screenshot(path=os.path.join(OUT, 'goal-%s.png' % lang))
            # 오픈 → 단일 상품 시트
            page.evaluate("document.querySelector('#goalToggle').click()")
            page.evaluate("document.querySelector('#heroActions [data-act=\"now\"]').click()")
            page.wait_for_timeout(2400)
            page.evaluate("document.querySelector('[data-pid=\"fan\"]').click()")
            page.wait_for_timeout(500)
            page.evaluate("document.querySelector('#dBuy').click()")
            page.wait_for_timeout(500)
            sheet = page.evaluate(LEFT)
            page.screenshot(path=os.path.join(OUT, 'sheet-%s.png' % lang))
            page.evaluate("document.querySelector('#sheetBody [data-x]').click()")
            # 공식 상품 상세(마킹 있는 의류)
            page.evaluate("document.querySelector('[data-pid=\"jacket\"]').click()")
            page.wait_for_timeout(500)
            detail = page.evaluate(LEFT)
            page.screenshot(path=os.path.join(OUT, 'detail-%s.png' % lang))
            rep[lang] = {'shop': shop, 'goal': goal, 'sheet': sheet, 'detail': detail, 'errs': errs[:3]}
            ctx.close()
        b.close()
    left = {k: v for k, v in rep.items() if k != 'ko'}
    missing = {k: {s: v for s, v in d.items() if s != 'errs' and v} for k, d in left.items()}
    print(json.dumps(missing, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
