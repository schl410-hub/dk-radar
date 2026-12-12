#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.63 주인장 모드(PIN) 점검 — PIN 인증 → 칭호 전체 열람 → 주간 미리보기 → 예약 닉네임."""
import os, sys, json
from playwright.sync_api import sync_playwright

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
BASE = os.environ.get('DK_BASE', 'http://127.0.0.1:8791/')
PIN = os.environ.get('DK_PIN', '1215')
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(APP, 'tools', 'shots-363')
os.makedirs(OUT, exist_ok=True)


def close_popups(page):
    for _ in range(5):
        closed = False
        for sel, btn in [('#supPop', '#supPopClose'), ('#votePop', '#votePopHide'), ('#upPop', '#upPopOk')]:
            try:
                if page.eval_on_selector(sel, "e=>!e.hidden"):
                    page.evaluate("(s)=>document.querySelector(s).click()", btn)
                    page.wait_for_timeout(500)
                    closed = True
            except Exception:
                pass
        if not closed:
            return


def main():
    rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            timezone_id='Asia/Seoul', locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR:' + str(e)))
        page.add_init_script("try{localStorage.setItem('dk.signal.lang','ko');}catch(e){}")
        page.goto(BASE + 'index.html', wait_until='networkidle')
        page.wait_for_timeout(2000)
        close_popups(page)
        page.evaluate("document.querySelector('[data-tab=\"game\"]').click()")
        page.wait_for_timeout(600)
        page.evaluate("document.querySelector('[data-gp-view=\"title\"]').click()")
        page.wait_for_timeout(900)
        # 예약 닉네임은 PIN 전 저장이 막혀야 합니다
        page.evaluate("document.getElementById('dktNickBtn').click()")
        page.wait_for_timeout(400)
        page.fill('#dktNickInput', '딮그널 주인장')
        page.evaluate("document.getElementById('dktNickSave').click()")
        page.wait_for_timeout(300)
        rep['blockedBefore'] = page.evaluate("({err: document.getElementById('dktNickErr').hidden ? '' : document.getElementById('dktNickErr').textContent, nick: JSON.parse(localStorage.getItem('dk.signal.titles.v1')||'{}').nick})")
        rep['errShot'] = os.path.join(OUT, 'owner-nick-blocked.png')
        page.screenshot(path=rep['errShot'])
        # PIN 인증
        page.evaluate("document.getElementById('dktOwnerBtn').click()")
        page.wait_for_timeout(300)
        page.fill('#dktOwnerPin', PIN)
        page.evaluate("document.getElementById('dktOwnerGo').click()")
        page.wait_for_timeout(1800)
        rep['owner'] = page.evaluate("({flag: localStorage.getItem('dk.signal.owner'), token: !!localStorage.getItem('dk.signal.owner.token')})")
        page.screenshot(path=os.path.join(OUT, 'owner-on.png'))
        # 닉네임 다시 저장
        page.fill('#dktNickInput', '딮그널 주인장')
        page.evaluate("document.getElementById('dktNickSave').click()")
        page.wait_for_timeout(500)
        rep['nickAfter'] = page.evaluate("JSON.parse(localStorage.getItem('dk.signal.titles.v1')||'{}').nick")
        page.evaluate("document.querySelector('[data-dkt-close]')&&document.querySelector('[data-dkt-close]').click()")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, 'owner-title.png'))
        rep['titles'] = page.evaluate("document.querySelector('#gpTitleN').textContent")
        rep['hiddenRevealed'] = page.evaluate("document.querySelectorAll('#dktDex .cp-card').length ? Array.from(document.querySelectorAll('#dktDex .cp-card-t')).slice(0,6).map(e=>e.textContent) : []")
        rep['badge'] = page.evaluate("localStorage.getItem('dk.signal.titles.badge')")
        rep['weekly'] = page.evaluate("(document.getElementById('wkMount').innerText||'').slice(0,400)")
        page.screenshot(path=os.path.join(OUT, 'owner-weekly.png'))
        rep['errs'] = errs[:8]
        ctx.close()
        b.close()
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
