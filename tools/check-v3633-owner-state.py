#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63.3 — 이미 주인장 인증된 기기에서 닉네임 시트가 '해제' 옵션만 깔끔하게 보이는지 확인.

/api/ticketing?owner=1 응답만 흉내 내고(토큰 살아 있음), 해제를 누르면 일반 모드로 돌아가는지 봅니다.
"""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.environ.get('DK_OUT', os.path.join(APP, 'tools', 'shots-3633'))
os.makedirs(OUT, exist_ok=True)
rep = {}
def vis(page, sel):
    return page.eval_on_selector(sel, "e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length)")

STUB = """
try{localStorage.setItem('dk.signal.owner','true');localStorage.setItem('dk.signal.owner.token','"testtoken"');}catch(e){}
const _f = window.fetch;
window.fetch = function(u, o){
  const s = String((u && u.url) || u);
  if (s.indexOf('/api/ticketing') > -1) {
    return Promise.resolve(new Response(JSON.stringify({ok:true, owner:true, token:'testtoken'}), {status:200, headers:{'content-type':'application/json'}}));
  }
  return _f.apply(this, arguments);
};
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script(STUB)
    page.goto(BASE + 'index.html', wait_until='networkidle')
    page.wait_for_timeout(1800)
    for _ in range(6):
        done = True
        for sel, btn in [('#supPop', '#supPopClose'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()", btn)
                    page.wait_for_timeout(400)
                    done = False
            except Exception:
                pass
        if done:
            break
    page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
    page.wait_for_timeout(500)
    page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()")
    page.wait_for_timeout(900)
    rep['ownerBadge'] = page.evaluate("[...document.querySelectorAll('#dktMe .cp-owner-row')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())")
    page.evaluate("document.getElementById('dktNickBtn').click()")
    page.wait_for_timeout(400)
    rep['owner'] = {
        'lineVisible': vis(page, '#dktOwnerLine'),
        'pinBtnVisible': vis(page, '#dktOwnerBtn'),
        'pinBoxVisible': vis(page, '#dktOwnerBox'),
        'offVisible': vis(page, '#dktOwnerOff'),
        'stateText': page.eval_on_selector('#dktOwnerState', "e=>e.textContent"),
        'text': page.eval_on_selector('#dktNickSheet', "e=>e.innerText.replace(/\\n+/g,' | ').trim()"),
    }
    page.screenshot(path=os.path.join(OUT, 'nick-owner-on-ko.png'))
    page.evaluate("document.getElementById('dktOwnerOff').click()")
    page.wait_for_timeout(400)
    rep['afterOff'] = {
        'lineVisible': vis(page, '#dktOwnerLine'),
        'offVisible': vis(page, '#dktOwnerOff'),
        'pinBtnVisible': vis(page, '#dktOwnerBtn'),
        'ownerFlag': page.evaluate("localStorage.getItem('dk.signal.owner')"),
        'token': page.evaluate("localStorage.getItem('dk.signal.owner.token')"),
        'ownerRowCount': page.evaluate("document.querySelectorAll('#dktMe .cp-owner-row').length"),
    }
    page.screenshot(path=os.path.join(OUT, 'nick-owner-off-ko.png'))
    rep['pageErrors'] = errs
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    b.close()
