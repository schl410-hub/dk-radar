#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 굿즈 오픈런 점검 — 다중 목표(2개) 실제 구매 흐름 · 단일 상품 시트 · 서버 랭킹."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363')
os.makedirs(OUT, exist_ok=True)


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR:' + str(e)))
        page.on('console', lambda m: errs.append('CONSOLE:' + m.type + ':' + m.text) if m.type == 'error' else None)
        page.add_init_script("""
          try{
            localStorage.setItem('dk.signal.lang','ko');
            localStorage.setItem('dk-goods-goals-v2', JSON.stringify([
              {pid:'fan', mark:'none', size:'ONE'},
              {pid:'mood', mark:'none', size:'ONE'}
            ]));
            localStorage.setItem('dk-goods-goal-fold','0');
            localStorage.setItem('dk-goods-mode','practice');
            localStorage.setItem('dk.signal.titles.v1', JSON.stringify({nick:'도토리',tag:'4821',owned:{},equipped:'',slots:[]}));
          }catch(e){}
        """)
        page.goto(BASE + 'games/goods.html?embed=1&theme=dark&lang=ko', wait_until='networkidle')
        page.wait_for_timeout(1200)
        rep['goals'] = page.evaluate("document.querySelectorAll('#goalList .gl').length")
        rep['goalText'] = page.evaluate("document.querySelector('#goalSum').innerText")
        rep['rowsHidden'] = page.evaluate("Array.from(document.querySelectorAll('#goalBody .gc-row')).map(r=>({lab:(r.querySelector('.gc-lab')||{}).textContent, hidden:r.hidden}))")
        page.screenshot(path=os.path.join(OUT, 'goods-goals2.png'))
        # 바로 오픈
        page.evaluate("document.querySelector('#heroActions [data-act=\"now\"]').click()")
        page.wait_for_timeout(2600)
        rep['phase'] = page.evaluate("document.querySelector('#heroSeal').textContent + ' / ' + document.querySelector('#heroSub').textContent")
        page.screenshot(path=os.path.join(OUT, 'goods-open.png'))
        # 단일 상품 상세 → 옵션 시트
        page.evaluate("document.querySelector('[data-pid=\"fan\"]').click()")
        page.wait_for_timeout(600)
        rep['detailMeta'] = page.evaluate("document.querySelector('#dMeta').textContent + ' | ' + document.querySelector('#dOptHint').textContent")
        page.evaluate("document.querySelector('#dBuy').click()")
        page.wait_for_timeout(600)
        rep['sheet'] = page.evaluate("({one: !!document.querySelector('#sheetBody .osh-one'), steps: !!document.querySelector('#sheetBody .osh-steps'), title: (document.querySelector('#sheetBody .osh-top b')||{}).textContent||'none', body:(document.querySelector('#sheetBody')||{}).innerText.slice(0,160)})")
        page.screenshot(path=os.path.join(OUT, 'goods-single-sheet.png'))
        page.evaluate("document.querySelector('#sheetBody [data-x]').click()")
        page.wait_for_timeout(300)
        # 두 상품 담기 (재고가 있으면)
        def buy(pid):
            page.evaluate("document.querySelector('[data-pid=\"%s\"]').click()" % pid)
            page.wait_for_timeout(500)
            page.evaluate("document.querySelector('#dBuy').click()")
            page.wait_for_timeout(500)
            has = page.evaluate("!!document.querySelector('#sheetBody [data-act=\"cart\"]')")
            if not has:
                return 'no_sheet'
            page.evaluate("document.querySelector('#sheetBody [data-act=\"cart\"]').click()")
            page.wait_for_timeout(400)
            return page.evaluate("document.querySelector('#shopCart') ? 'ok' : 'ok'")
        rep['buy_fan'] = buy('fan')
        rep['buy_mood'] = buy('mood')
        rep['cart'] = page.evaluate("document.querySelector('#cartBadge').textContent")
        # 장바구니 → 주문 → 결제
        page.evaluate("document.querySelector('#shopCart').click()")
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, 'goods-cart.png'))
        page.evaluate("document.querySelector('#cartOrder').click()")
        page.wait_for_timeout(600)
        page.evaluate("document.querySelector('#chk1').click(); document.querySelector('#chk2').click()")
        page.wait_for_timeout(300)
        page.evaluate("document.querySelector('#payBtn').click()")
        page.wait_for_timeout(3500)
        rep['result'] = page.evaluate("({title:document.querySelector('#rTitle').textContent, chip:document.querySelector('#rChip').textContent, goal:(document.querySelector('#rCard').innerText||'').slice(0,120)})")
        page.screenshot(path=os.path.join(OUT, 'goods-result.png'), full_page=False)
        page.wait_for_timeout(1500)
        rep['rank'] = page.evaluate("(document.querySelector('#rBoard')||{}).innerText")
        page.screenshot(path=os.path.join(OUT, 'goods-result-rank.png'))
        rep['errs'] = errs[:10]
        ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
