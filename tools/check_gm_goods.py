#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""게임 탭 굿즈 카드 썸네일 실제 계산값 확인(라이브/로컬)."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://dk-signal.vercel.app/'
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-3621')
os.makedirs(OUT, exist_ok=True)

JS = """() => {
  const art = document.querySelector('.gm-goods');
  const thumb = document.querySelector('.gm-goods .gm-thumb');
  const row = document.querySelector('.gm-goods .gd-row');
  const tiles = [...document.querySelectorAll('.gm-goods .gd-tile')];
  const r = e => e ? (b => ({x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}))(e.getBoundingClientRect()) : null;
  const cs = e => e ? (s => ({pos:s.position, w:s.width, maxW:s.maxWidth, ar:s.aspectRatio, disp:s.display, inset:s.inset, pad:s.padding, gap:s.gap, align:s.alignItems}))(getComputedStyle(e)) : null;
  return {
    art: r(art), thumb: r(thumb), thumbCS: cs(thumb), row: r(row), rowCS: cs(row),
    tiles: tiles.map(t => r(t)), tileCS: cs(tiles[0]),
    tops: [...document.querySelectorAll('.gm-goods .gm-top, .gm-goods .gm-seatcap, .gm-goods .gm-live, .gm-goods .gm-diff')].map(e => ({cls:e.className, box:r(e)})),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
}"""

work = """() => {
  const el = document.querySelector('.gm-goods');
  if (!el) return 'no card';
  const imgs = [...el.querySelectorAll('.gm-thumb img')];
  return imgs.map(i => ({src: i.currentSrc.split('/').pop(), cs: (s=>({w:s.width,h:s.height,fit:s.objectFit}))(getComputedStyle(i)), box: (b=>({w:Math.round(b.width),h:Math.round(b.height)}))(i.getBoundingClientRect()), natural: i.naturalWidth + 'x' + i.naturalHeight}));
}"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul')
        page = ctx.new_page()
        page.goto(BASE + '?tab=game', wait_until='networkidle')
        page.wait_for_timeout(2200)
        page.evaluate("document.querySelectorAll('#supPop,#votePop,#upPop,#themeModal').forEach(e=>{e.hidden=true;e.style.display='none';})")
        page.wait_for_timeout(300)
        card = page.query_selector('.gm-goods')
        if card:
            card.scroll_into_view_if_needed()
            page.wait_for_timeout(400)
            card.screenshot(path=os.path.join(OUT, 'gm-goods-card.png'))
        page.screenshot(path=os.path.join(OUT, 'game-tab.png'))
        print(json.dumps({'layout': page.evaluate(JS), 'imgs': page.evaluate(work)}, ensure_ascii=False, indent=1))
        css = page.evaluate("fetch('/v362/titles.css?x=1').then(r=>r.text()).then(t=>t.slice(t.indexOf('gd-tile')-260, t.indexOf('gd-tile')+320))")
        print('--- css snippet ---'); print(css)
        b.close()


if __name__ == '__main__':
    main()
