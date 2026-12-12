#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 — 라이브 굿즈 페이지 1회 로드: 콘솔 오류 0 · 랭킹 카드 · 목표 1/3 확인."""
import os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE=os.environ.get('DK_BASE','https://dk-signal.vercel.app/')
APP=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
OUT=os.path.join(APP,'tools','shots-363')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, timezone_id='Asia/Seoul', locale='ko-KR')
    page=ctx.new_page(); errs=[]
    page.on('pageerror', lambda e: errs.append('PAGEERR:'+str(e)))
    page.on('console', lambda m: errs.append('CONSOLE:'+m.text) if m.type=='error' else None)
    page.goto(BASE+'games/goods.html?embed=1&theme=dark&lang=ko&v=3632', wait_until='networkidle')
    page.wait_for_timeout(1600)
    rep={'errs':errs[:6],
         'rank': page.evaluate("(document.getElementById('gRank')||{}).innerText.slice(0,120)"),
         'goalMeta': page.evaluate("document.getElementById('goalAddN').textContent"),
         'products': page.evaluate("document.querySelectorAll('#grid .card').length")}
    page.screenshot(path=os.path.join(OUT,'live','goods-live-3632.png'))
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    ctx.close(); b.close()
