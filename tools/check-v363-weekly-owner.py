#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 — 주인장 모드에서 주간 한정 12주가 미리보기로 보이는지 (라이브/로컬 공용)."""
import os, json, hashlib
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE=os.environ.get('DK_BASE','http://127.0.0.1:8791/')
APP=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
OUT=os.path.join(APP,'tools','shots-363')
PIN=os.environ.get('DK_PIN','1215')
h=hashlib.sha256(('dk-signal-admin:v1:'+PIN).encode()).hexdigest()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page=ctx.new_page(); errs=[]
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');}catch(e){}")
    page.goto(BASE+'index.html', wait_until='networkidle'); page.wait_for_timeout(1500)
    tok=page.evaluate("""async (h)=>{
      const r=await fetch('/api/ticketing',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Pin':h},body:JSON.stringify({action:'owner'})});
      const d=await r.json(); return d.token||'';
    }""", h)
    page.evaluate("""(t)=>{localStorage.setItem('dk.signal.owner','true');localStorage.setItem('dk.signal.owner.token',JSON.stringify(t));}""", tok)
    page.reload(wait_until='networkidle'); page.wait_for_timeout(2000)
    for _ in range(5):
        done=True
        for sel,btn in [('#supPop','#supPopClose'),('#votePop','#votePopHide'),('#upPop','#upPopOk')]:
            try:
                if page.eval_on_selector(sel,"e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()",btn); page.wait_for_timeout(400); done=False
            except Exception: pass
        if done: break
    page.evaluate("document.querySelector('[data-tab=\"game\"]').click()"); page.wait_for_timeout(600)
    page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()"); page.wait_for_timeout(1800)
    rep={'owner': page.evaluate("localStorage.getItem('dk.signal.owner')"),
         'weekly': page.evaluate("(document.getElementById('wkMount').innerText||'').slice(0,300)")}
    page.screenshot(path=os.path.join(OUT,'owner-weekly-live.png'))
    rep['errs']=errs[:5]
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    ctx.close(); b.close()
