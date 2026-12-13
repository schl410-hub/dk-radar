#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.65.4 — 랭킹 칭호 10개국어 자동 변환 검증 (로컬 · 라이브)

  · 문제: 굿즈 오픈런 · 롤파크 티켓팅 랭킹의 칭호가 그 기록을 남긴 사람의 기기 언어 그대로 저장·노출.
    (베트남 팬 Yuu #1281 의 '🧘 Hoàn thành một phát' 가 한국어 화면에도 그대로)
  · 확인: 같은 칭호가 ko/en/ja/zh/vi 화면에서 각각 그 언어로 보이는지, 옛 기록(ID 없음)도 바뀌는지.

  사용
    python3 tools/check_v3654_titles.py            # 로컬(메모리 저장소 + 시드 기록) 390×844
    python3 tools/check_v3654_titles.py --live     # 프로덕션(dk-signal.vercel.app) 실제 랭킹

  · 로컬은 tools/dev_server.js 를 메모리 저장소로 띄웁니다(운영 Redis 에 쓰지 않음).
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
NODE = os.environ.get('NODE_BIN') or '/workspace/.node/bin/node'
OUT = '/workspace/downloads/dk-signal/v3654'
os.makedirs(OUT, exist_ok=True)

LIVE = '--live' in sys.argv
BASE = 'https://dk-signal.vercel.app' if LIVE else 'http://127.0.0.1:8774'
PORT = 8774
PASS, FAIL = [], []

# 시드 — 실제 프로덕션에서 본 모양 그대로:
#   ① 옛 기록(칭호 이름만 · 베트남어) ② 새 기록(칭호 ID t090) ③ 칭호 없음
#   ④ 완주 칭호 s101(예전 t101 로 보내도 s101) ⑤ 잘못된 ID 는 버려지는지
SEED = [
    {'action': 'goods', 'mode': 'easy', 'success': True, 'durationMs': 5106, 'nickname': 'Yuu',
     'tag': '1281', 'title': '🧘 Hoàn thành một phát', 'lang': 'vi'},
    {'action': 'goods', 'mode': 'easy', 'success': True, 'durationMs': 6255, 'nickname': '수아',
     'tag': '9719', 'title': '🧘 Hoàn thành một phát', 'titleId': 't090', 'lang': 'vi'},
    {'action': 'goods', 'mode': 'easy', 'success': True, 'durationMs': 7412, 'nickname': 'RanRan',
     'tag': '6702', 'title': '', 'lang': 'ko'},
    {'action': 'goods', 'mode': 'easy', 'success': True, 'durationMs': 8130, 'nickname': 'Legacy',
     'tag': '5555', 'title': 'ワンショットクリア', 'lang': 'ja'},
    {'mode': 'easy', 'success': True, 'durationMs': 5106, 'nickname': 'Yuu', 'tag': '1281',
     'title': '🧘 Hoàn thành một phát', 'lang': 'vi'},
    {'mode': 'normal', 'success': True, 'durationMs': 3475, 'nickname': 'Yuu', 'tag': '1281',
     'title': '🧘 Hoàn thành một phát', 'titleId': 't090', 'lang': 'vi'},
    {'mode': 'normal', 'success': True, 'durationMs': 5010, 'nickname': 'Legacy', 'tag': '5555',
     'title': '🧘 Hoàn thành một phát', 'lang': 'vi'},
    {'action': 'goods', 'mode': 'final', 'success': True, 'durationMs': 4038, 'nickname': 'Yuu', 'tag': '1281',
     'title': '🚗 DKBungi1', 'titleId': 't101', 'lang': 'en'},
    {'action': 'goods', 'mode': 'final', 'success': True, 'durationMs': 9999, 'nickname': 'Hack',
     'tag': '9999', 'title': '침입', 'titleId': 'zzz9', 'lang': 'ko'},
]


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail != '' else ''))


def post(body):
    req = urllib.request.Request(BASE + '/api/ticketing', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode())


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=25) as r:
        return json.loads(r.read().decode())


def start_local():
    env = dict(os.environ)
    env['PORT'] = str(PORT)
    env.pop('UPSTASH_REDIS_REST_URL', None)
    env.pop('UPSTASH_REDIS_REST_TOKEN', None)
    env.pop('KV_REST_API_URL', None)
    env.pop('KV_REST_API_TOKEN', None)
    env['NODE_ENV'] = 'test'
    p = subprocess.Popen([NODE, os.path.join(HERE, 'dev_server.js')], cwd=ROOT, env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(60):
        try:
            get('/api/config')
            return p
        except Exception:
            time.sleep(0.4)
    raise SystemExit('로컬 dev_server 가 뜨지 않았습니다')


def board(mode_key, goods=False):
    d = get('/api/ticketing?goods=1' if goods else '/api/ticketing')
    return d['leaderboard'][mode_key]


def find(rows, nick):
    for r in rows:
        if r.get('nick') == nick:
            return r
    return None


def shoot(pg, url, selectors, prefix):
    pg.goto(url, wait_until='load')
    pg.wait_for_timeout(2200)
    paths = []
    for i, sel in enumerate(selectors):
        el = pg.query_selector(sel)
        if not el:
            paths.append(None)
            continue
        f = os.path.join(OUT, '%s-%d.png' % (prefix, i))
        el.screenshot(path=f)
        paths.append(f)
    f = os.path.join(OUT, '%s-full.png' % prefix)
    pg.screenshot(path=f, full_page=False)
    paths.append(f)
    return paths


def main():
    proc = None
    if not LIVE:
        proc = start_local()
        for b in SEED:
            post(b)
        time.sleep(0.3)

    # ---------- ① 서버: 저장·반환 ----------
    if not LIVE:
        rows = board('easy', goods=True)
        yuu = find(rows, 'Yuu')
        ck('옛 기록(이름만)은 titleId 없이 그대로 저장', yuu and yuu.get('titleId') in ('', None) and 'Hoàn thành' in yuu.get('title', ''), yuu)
        sua = find(rows, '수아')
        ck('새 기록은 titleId 를 함께 돌려줌(t090)', sua and sua.get('titleId') == 't090', sua)
        leg = find(rows, 'Legacy')
        ck('일본어 옛 기록도 그대로 보관(역매칭은 화면 몫)', leg and leg.get('titleId') in ('', None) and leg.get('title') == 'ワンショットクリア', leg)
        fin = board('final', goods=True)
        hack = find(fin, 'Hack')
        ck('모양이 틀린 titleId 는 버림(zzz9 → 빈 값)', hack and hack.get('titleId') in ('', None), hack)
        y2 = find(fin, 'Yuu')
        ck('완주 칭호 t101 → s101 로 정규화', y2 and y2.get('titleId') == 's101', y2)
        tk_rows = board('normal')
        ck('티켓팅 랭킹도 titleId 반환', find(tk_rows, 'Yuu') and find(tk_rows, 'Yuu').get('titleId') == 't090', find(tk_rows, 'Yuu'))
        ck('티켓팅 옛 기록(이름만)은 titleId 없음', find(tk_rows, 'Legacy') and find(tk_rows, 'Legacy').get('titleId') in ('', None), find(tk_rows, 'Legacy'))

    # ---------- ② 화면: 보는 사람 언어 ----------
    goods_txt = {}
    tick_txt = {}
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for lang in ['ko', 'en', 'ja', 'vi']:
            pg = br.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg.goto(BASE + '/games/goods.html?lang=' + lang, wait_until='load')
            pg.wait_for_timeout(2500)
            rows = pg.eval_on_selector_all('#grList .grrow', """els => els.map(e => ({
                nick: (e.querySelector('.nm')||{}).textContent || '',
                title: (e.querySelector('.tt')||{}).textContent || '' }))""")
            goods_txt[lang] = rows
            pg.screenshot(path=os.path.join(OUT, 'goods-%s.png' % lang), full_page=False)
            lst = pg.query_selector('#grList')
            if lst:
                lst.screenshot(path=os.path.join(OUT, 'goods-rank-%s.png' % lang))
            pg.close()

            pg = br.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg.goto(BASE + '/games/ticketing.html?lang=' + lang, wait_until='load')
            pg.wait_for_timeout(2600)
            trows = pg.eval_on_selector_all('#lbList li', """els => els.map(e => ({
                nick: ((e.querySelector('.rk-name')||{}).textContent || '').trim(),
                title: (e.querySelector('.lb-badge')||{}).textContent || '' }))""")
            tick_txt[lang] = trows
            el = pg.query_selector('.lbcard')
            if el:
                el.screenshot(path=os.path.join(OUT, 'ticketing-rank-%s.png' % lang))
            pg.screenshot(path=os.path.join(OUT, 'ticketing-%s.png' % lang), full_page=False)
            pg.close()
        br.close()

    expect = {
        'ko': '🧘 원샷 클리어',
        'en': '🧘 One-shot clear',
        'ja': '🧘 ワンショットクリア',
        'vi': '🧘 Hoàn thành một phát',
    }
    # 칭호 t090(원샷 클리어)의 10개국어 표기 — 이 중 하나라도 보이면 '보는 사람 언어'로 바뀌어야 합니다.
    ONE = ['🧘 원샷 클리어', '🧘 One-shot clear', '🧘 ワンショットクリア', '🧘 一击通关', '🧘 一擊通關',
           '🧘 Hoàn thành một phát', '🧘 Victoria de un solo tiro', '🧘 Vitória de um só golpe',
           '🧘 จบในครั้งเดียว', '🧘 Tuntas sekali klik']

    for lang, want in expect.items():
        for label, rows in (('굿즈', goods_txt.get(lang) or []), ('티켓팅', tick_txt.get(lang) or [])):
            hits = [r for r in rows if r['title'].strip() in ONE]
            bad = [r for r in hits if r['title'].strip() != want]
            ck('%s 랭킹 %s · 원샷 클리어 칭호가 모두 이 언어로 (%s)' % (label, lang, want),
               bool(hits) or LIVE, hits)
            ck('%s 랭킹 %s · 다른 언어 표기 잔류 없음' % (label, lang), not bad, bad)

    for lang in ['ko', 'en', 'ja', 'vi']:
        goods_rows = goods_txt.get(lang) or []
        ran = next((r for r in goods_rows if r['nick'] == 'RanRan'), None)
        if not LIVE:
            ck('굿즈 랭킹 %s · 칭호 없는 줄은 그대로' % lang, bool(ran) and ran['title'].strip() == '', ran)
        nama = next((r for r in goods_rows if r['nick'] == '수아'), None)
        if not LIVE:
            ck('굿즈 랭킹 %s · titleId 기록 → %s' % (lang, expect[lang]),
               bool(nama) and nama['title'].strip() == expect[lang], nama)
            leg = next((r for r in goods_rows if r['nick'] == 'Legacy'), None)
            ck('굿즈 랭킹 %s · 일본어 옛 기록 → %s' % (lang, expect[lang]),
               bool(leg) and leg['title'].strip() == expect[lang], leg)
            tyuu = next((r for r in (tick_txt.get(lang) or []) if r['nick'] == 'Yuu'), None)
            ck('티켓팅 랭킹 %s · titleId 기록 → %s' % (lang, expect[lang]),
               bool(tyuu) and tyuu['title'].strip() == expect[lang], tyuu)

    # 한국어 화면에 다른 언어 칭호가 남지 않는지
    ko_all = [r['title'] for r in (goods_txt.get('ko') or [])] + [r['title'] for r in (tick_txt.get('ko') or [])]
    ck('한국어 화면에 다른 언어 칭호 잔류 없음', not any(t in ONE[1:] for t in ko_all), ko_all)

    # ---------- ③ 서버 버전 ----------
    v = get('/api/config').get('version')
    ck('서버 버전 3.65.4', v == '3.65.4', v)

    if proc:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    print('\n%d PASS · %d FAIL' % (len(PASS), len(FAIL)))
    if FAIL:
        print('실패: ' + ', '.join(FAIL))
        sys.exit(1)


if __name__ == '__main__':
    main()
