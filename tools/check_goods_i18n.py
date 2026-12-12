#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.1 — 굿즈 미니게임 10개국어 화면 점검(로컬/라이브 공용).
   390x844 · 언어별 상점 화면 + 상세/주문 화면 스크린샷, 남은 한국어 문구 수집."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8099/'
OUT = os.path.join(APP, 'tools', 'shots-3621', 'goods')
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']

LEFT_KO = """() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest('script,style')) continue;
    const t = (n.nodeValue||'').trim();
    if (!t || !/[가-힣]/.test(t)) continue;
    if (!p.offsetParent && p.tagName !== 'BODY') continue;   /* 숨은 화면 제외 */
    out.push(t.slice(0, 70));
  }
  return [...new Set(out)];
}"""


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for lang in LANGS:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                timezone_id='Asia/Seoul')
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.goto(BASE + 'games/goods.html?embed=1&theme=dark&lang=' + lang, wait_until='networkidle')
            page.wait_for_timeout(1600)
            page.screenshot(path=os.path.join(OUT, 'shop-%s.png' % lang))
            left = page.evaluate(LEFT_KO)
            rep[lang] = {'left': left, 'errs': errs[:3]}
            # 상품 상세 → 구매 시트
            try:
                page.evaluate("document.querySelectorAll('#grid .card, #grid [data-pid]').length")
                card = page.query_selector('#grid > *')
                if card:
                    card.click()
                    page.wait_for_timeout(900)
                    page.screenshot(path=os.path.join(OUT, 'detail-%s.png' % lang))
                    rep[lang]['detailLeft'] = page.evaluate(LEFT_KO)
            except Exception as e:
                rep[lang]['detailErr'] = str(e)
            ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
