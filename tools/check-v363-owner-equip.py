#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 — 주인장 모드에서 잠긴 히든 칭호를 열어 보고 장착까지 되는지."""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363')
PIN = os.environ.get('DK_PIN', '1215')

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page = ctx.new_page(); errs=[]
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');}catch(e){}")
    page.goto(BASE + 'index.html', wait_until='networkidle'); page.wait_for_timeout(1800)
    for _ in range(5):
        done=True
        for sel,btn in [('#supPop','#supPopClose'),('#votePop','#votePopHide'),('#upPop','#upPopOk')]:
            try:
                if page.eval_on_selector(sel,"e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()",btn); page.wait_for_timeout(500); done=False
            except Exception: pass
        if done: break
    page.evaluate("document.querySelector('[data-tab=\"game\"]').click()"); page.wait_for_timeout(600)
    page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()"); page.wait_for_timeout(900)
    rep={}
    rep['secretLockedBefore'] = page.evaluate("[...document.querySelectorAll('#dktDex .cp-card.is-lock .cp-card-t')].slice(0,3).map(e=>e.textContent)")
    # PIN
    page.evaluate("document.getElementById('dktNickBtn').click()"); page.wait_for_timeout(300)
    page.evaluate("document.getElementById('dktOwnerBtn').click()"); page.wait_for_timeout(200)
    page.fill('#dktOwnerPin', PIN)
    page.evaluate("document.getElementById('dktOwnerGo').click()"); page.wait_for_timeout(1600)
    page.evaluate("document.querySelector('#dktNickSheet [data-dkt-close]').click()"); page.wait_for_timeout(300)
    rep['secretLockedAfter'] = page.evaluate() if False else page.evaluate("[...document.querySelectorAll('#dktDex .cp-card.is-lock')].length")
    rep['secretShown'] = page.evaluate("[...document.querySelectorAll('#dktDex .cp-card .cp-card-t')].filter(e=>e.textContent!=='???').slice(0,5).map(e=>e.textContent)")
    # 잠긴 히든 하나 열어 장착
    rep['open'] = page.evaluate("""(()=>{ const c=[...document.querySelectorAll('#dktDex .cp-card')].find(x=>x.getAttribute('data-title')==='t021'); if(!c) return 'no_card'; c.click(); return 'ok'; })()""")
    page.wait_for_timeout(400)
    rep['detail'] = page.evaluate("(document.getElementById('dktSheetBody')||{}).innerText.slice(0,180)")
    page.screenshot(path=os.path.join(OUT,'owner-locked-detail.png'))
    rep['equipBtn'] = page.evaluate("!!document.querySelector('#dktSheetBody [data-dkt-equip]')")
    page.evaluate("document.querySelector('#dktSheetBody [data-dkt-equip]').click()"); page.wait_for_timeout(600)
    rep['equipped'] = page.evaluate("JSON.parse(localStorage.getItem('dk.signal.titles.v1')||'{}').equipped")
    rep['badge'] = page.evaluate("localStorage.getItem('dk.signal.titles.badge')")
    page.screenshot(path=os.path.join(OUT,'owner-equipped.png'))
    rep['errs']=errs[:5]
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    ctx.close(); b.close()
