#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.62.1 굿즈 화면 집중 점검 — 접기/펼치기 · 비의류(부채) 선택 시 마킹/옵션 행 · 상세 화면."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8099/'
OUT = os.path.join(APP, 'tools', 'shots-3621', 'goods2')
os.makedirs(OUT, exist_ok=True)

ROWS = """() => {
  const rr = [...document.querySelectorAll('#goalCard .gc-row')].map(r => ({
    lab: (r.querySelector('.gc-lab')||{}).textContent, hidden: r.hidden,
    box: (b=>({h: Math.round(b.height)}))(r.getBoundingClientRect())
  }));
  const card = document.querySelector('#goalCard');
  return {folded: card.classList.contains('is-fold'), rows: rr,
          toggle: document.querySelector('#goalToggle').textContent,
          sum: document.querySelector('#goalSum').textContent,
          cardH: Math.round(card.getBoundingClientRect().height)};
}"""


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name))
    return os.path.join(OUT, name)


def main():
    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for lang in ['ko', 'en', 'ja']:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul')
            page = ctx.new_page()
            page.goto(BASE + 'games/goods.html?embed=1&theme=dark&lang=' + lang, wait_until='networkidle')
            page.wait_for_timeout(1400)
            d = {'folded': page.evaluate(ROWS)}
            shot(page, 'shop-%s.png' % lang)
            # 펼치기
            page.click('#goalToggle')
            page.wait_for_timeout(500)
            d['expanded'] = page.evaluate(ROWS)
            if lang == 'ko':
                shot(page, 'shop-ko-expanded.png')
            # 부채(비의류) 선택
            page.click('[data-gp="fan"]')
            page.wait_for_timeout(600)
            d['fan'] = page.evaluate(ROWS)
            if lang == 'ko':
                shot(page, 'shop-ko-fan.png')
            # 유니폼(의류) 선택
            page.click('[data-gp="shirt"]')
            page.wait_for_timeout(600)
            d['shirt'] = page.evaluate(ROWS)
            # 접기
            page.click('#goalToggle')
            page.wait_for_timeout(400)
            d['foldedAgain'] = page.evaluate(ROWS)
            if lang == 'ko':
                shot(page, 'shop-ko-folded-shirt.png')
                # 상세 화면
                page.click('[data-pid="mood"]')
                page.wait_for_timeout(900)
                shot(page, 'detail-ko.png')
            out[lang] = d
            ctx.close()
        b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
