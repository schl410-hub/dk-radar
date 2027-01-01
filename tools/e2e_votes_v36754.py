#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 v3.67.54 — 🗳️ 진행 중 투표 3종(Heart Choice 대상 · b+PICK 막내편 · 스포츠스타 실시간 랭킹) Playwright E2E

    python3 tools/e2e_votes_v36754.py

  로컬 정적 서버 + 가짜 /api/config(heartGrandVote · bstageMengnaeVote · sportStarVote)로 확인합니다.
    ① 2027-01-02 05:30 KST (ko) : 홈 하트 배너 = 최애돌셀럽 대상 투표(도란 · 서버값 순위/표),
       진입 팝업 3건(대상 · 막내편 · 스포츠스타), 캘린더 투표 탭 진행 중 3건,
       막내편 b.stage 순위 바(★ 1위 49.5% 1,540표), 스포츠스타 '매일 23:30' 배지(2099·D-26xxx 없음),
       390×844 가로 넘침 0건, 페이지 오류 0
    ② 10개국어 : 새 투표 3종 문구가 각 언어로 나오고 가로 넘침 0 · 오류 0
    ③ 2027-01-13 23:00 KST : 막내편 마감 1시간 전 배지('마감 1시간 전' 계열)가 bstage 카드에 붙는지
"""
import datetime, functools, http.server, json, os, socketserver, threading
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.pw-browsers")
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = '/workspace/tmp/votes-e2e-36754'
os.makedirs(OUT, exist_ok=True)
PORT = 8774

KST = datetime.timezone(datetime.timedelta(hours=9))
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']

CONFIG = {
    "ok": True, "admin": False, "version": "3.67.54",
    "official": {"source": "lolesports"}, "solo": {"source": "snapshot"},
    "push": {"ready": False, "fcm": False, "publicKey": ""},
    "store": {"backend": "memory", "durable": False}, "check": {"secret": False},
    "subsTotal": 0, "subs": {"total": 0, "official": 0, "live": 0, "notice": 0, "solo": 0},
    "playerStats": [], "langStats": {"counts": {}, "total": 0},
    "notifRecent": [],
    "daily": {"date": "2027-01-02", "baseline": 0, "current": 0, "delta": 0},
    "dailyDelta": 0, "dailyHistory": [],
    "banner": {"enabled": False, "text": "", "updatedAt": None},
    "bstageVote": None,
    "heartChoiceVote": None,
    "heartGrandVote": {
        "cands": [{"key": "doran", "rank": 4, "votes": 2500000, "pct": 6.6}],
        "totalVotes": 38000000, "topVotes": 18000000, "secondVotes": 7700000,
        "updatedAt": "01.02 05:30", "ts": 1798835400000
    },
    "bstageMengnaeVote": {
        "rank": 1, "pct": 49.5, "votes": 1540, "totalVotes": 3114,
        "updatedAt": "01.02 05:30", "ts": 1798835400000
    },
    "sportStarVote": {
        "cands": [
            {"key": "doran", "rank": 2, "votes": 39918, "pct": 4.1},
            {"key": "kanavi", "rank": 20, "votes": 0, "pct": 0},
            {"key": "delight", "rank": 21, "votes": 0, "pct": 0},
            {"key": "showmaker", "rank": 23, "votes": 0, "pct": 0},
            {"key": "smash", "rank": 24, "votes": 0, "pct": 0}
        ],
        "totalVotes": 968800, "topVotes": 895961, "secondVotes": 39918,
        "updatedAt": "01.02 05:30", "ts": 1798835400000
    }
}


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.split('?')[0] == '/api/config':
            body = json.dumps(CONFIG, ensure_ascii=False).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path.startswith('/api/'):
            self.send_response(404)
            self.end_headers()
            return
        return super().do_GET()


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
httpd.daemon_threads = True
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'

PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + (' :: ' + str(detail) if detail else ''))


def open_ctx(browser, t, lang='ko'):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install(time=t)
    pg.add_init_script("try{localStorage.setItem('dk.signal.lang','%s');}catch(e){}" % lang)
    pg.goto(URL, wait_until='domcontentloaded')
    pg.clock.run_for(4000)
    pg.wait_for_timeout(1000)
    return ctx, pg, errs


def close_sup(pg):
    for _ in range(6):
        if pg.is_visible('#supPop'):
            pg.click('#supPopClose'); pg.clock.run_for(1500); pg.wait_for_timeout(500); continue
        break


def after_vote_pop_home(pg):
    """진입 팝업 체인(서포트 → 투표 → 업데이트 → 주간 → 칼바람 → 멀티뷰 → 새해 → APK)을 순서대로 모두 닫습니다."""
    pairs = [('#supPop', '#supPopClose'), ('#votePop', '#votePopDone'), ('#upPop', '#upPopClose'), ('#wkPop', '#wkPopClose'),
             ('#aramNoticePop', '#arnClose'), ('#mvNoticePop', '#mvNoticeClose'), ('#nyPop', '#nyClose'),
             ('#apkUpPop', '#apkUpLater'), ('#apkLaunchPop', '#apkLaunchX')]
    for _ in range(16):
        hit = False
        for pop, btn in pairs:
            if pg.is_visible(pop):
                try:
                    pg.click(btn, timeout=1500)
                except Exception:
                    continue
                hit = True
                pg.clock.run_for(900); pg.wait_for_timeout(350)
                break
        if not hit:
            break
    pg.clock.run_for(1200); pg.wait_for_timeout(400)


def open_votes_tab(pg):
    pg.evaluate("() => { var b=document.querySelector('[data-tab=\"official\"]'); if(b) b.click(); }")
    pg.clock.run_for(600); pg.wait_for_timeout(400)
    pg.evaluate("() => { var b=document.querySelector('[data-official-view=\"votes\"]'); if(b) b.click(); }")
    pg.clock.run_for(800); pg.wait_for_timeout(500)


def overflow_report(pg):
    return pg.evaluate("""() => {
      const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const bad = [];
      document.querySelectorAll('#heartVoteBn *, #votePop .vp-item *, #votesHost .vote-item.is-open *, #homeGrid *').forEach(e => {
        const r = e.getBoundingClientRect();
        if (r.width > 0 && r.right > window.innerWidth + 0.5) bad.push([String(e.className).slice(0, 40), Math.round(r.right)]);
      });
      return { doc: doc, bad: bad.slice(0, 8) };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=['--hide-scrollbars', '--force-color-profile=srgb'])

    # ───────────── ① 2027-01-02 05:30 KST (ko) ─────────────
    t1 = datetime.datetime(2027, 1, 2, 5, 30, 0, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t1)
    close_sup(pg)
    ck('① 진입 팝업 열림', pg.is_visible('#votePop'))
    pop_txt = pg.evaluate("() => document.getElementById('votePop').innerText")
    pop_html = pg.evaluate("() => document.getElementById('votePopList').innerHTML")
    ck('① 팝업: 진행 중 투표 3건', pg.evaluate("() => document.querySelectorAll('#votePop .vp-item').length") == 3,
       pg.evaluate("() => document.querySelectorAll('#votePop .vp-item .vp-name-row').length"))
    ck('① 팝업: 대상 투표(하트) · 막내편(b.stage) · 스포츠스타(하트 반복)',
       pg.evaluate("() => document.querySelectorAll('#votePop .vp-item.is-heart').length") == 2 and
       pg.evaluate("() => document.querySelectorAll('#votePop .vp-item.is-new:not(.is-heart)').length") == 1)
    ck('① 팝업: 대상 투표 서버값(★4위 · 6.6% · 2,500,000표) 반영',
       '4위' in pop_txt and '6.6%' in pop_txt and '2,500,000' in pop_txt)
    ck('① 팝업: 막내편 순위 바(★ 1위 · 49.5% · 1,540표)', '49.5%' in pop_txt and '1,540' in pop_txt)
    ck('① 팝업: 스포츠스타 매일 23:30 배지 · D-26xxx 없음', '매일 23:30' in pop_txt and 'D-26' not in pop_txt)
    ck('① 팝업: 5인 후보(도란·카나비·딜라이트·쇼메이커·스매쉬) 순위', all(x in pop_txt for x in ['도란', '카나비', '딜라이트', '쇼메이커', '스매쉬']) and '39,918' in pop_txt)
    pg.screenshot(path=f'{OUT}/ko_popup.png', full_page=False)
    after_vote_pop_home(pg)

    hbn = pg.evaluate("() => { const h=document.getElementById('heartVoteBn'); return h && !h.hidden ? h.innerText : ''; }")
    ck('① 홈 하트 배너 = 최애돌셀럽 대상 투표', '2026 Heart Choice Awards' in hbn and '대상 투표' in hbn)
    ck('① 홈 배너 서버값(4위 · 6.6% · 2,500,000표)', '4위' in hbn and '6.6%' in hbn and '2,500,000' in hbn, hbn.replace('\n', ' | ')[:160])
    home_txt = pg.evaluate("() => document.getElementById('homeGrid').innerText")
    ck('① 홈(기본 카드)에 2099·D-26xxx 없음', '2099' not in home_txt and 'D-26' not in home_txt)
    ck('① 홈 하트 배너에 대상 투표 마감 안내(12.31 00:00 ~ 01.13 23:30)', '12.31 00:00 ~ 01.13 23:30' in hbn, hbn[-120:].replace('\n', ' | '))
    pg.screenshot(path=f'{OUT}/ko_home.png')

    open_votes_tab(pg)
    votes_txt = pg.evaluate("() => document.getElementById('votesHost').innerText")
    ck('① 투표 탭: 진행 중 3건', pg.evaluate("() => document.querySelectorAll('#votesHost .vote-item.is-open').length") == 3,
       pg.evaluate("() => document.querySelectorAll('#votesHost .vote-item.is-open').length"))
    ck('① 투표 탭: 세 투표 모두 표시', all(x in votes_txt for x in ['대상 투표', '막내편', '스포츠스타 실시간 투표']))
    ck('① 투표 탭: 스포츠스타 행 매일 00:00~23:30 · 자정 초기화 · D-26xxx 없음', '매일 00:00 ~ 23:30' in votes_txt and '자정 초기화' in votes_txt and 'D-26' not in votes_txt and '2099' not in votes_txt, votes_txt[-500:].replace('\n',' | '))
    ck('① 투표 탭: 대상 투표 마감 안내(01.13 23:30)', '23:30' in votes_txt and '마감' in votes_txt)
    pg.screenshot(path=f'{OUT}/ko_votes.png', full_page=False)
    ov = overflow_report(pg)
    ck('① 390px 가로 넘침 0 (문서·카드)', ov['doc'] <= 0 and not ov['bad'], ov)
    ck('① 페이지 오류 0', len(errs) == 0, errs[:3])
    ctx.close()

    # ───────────── ② 10개국어 ─────────────
    expect = {
        'ko': ['대상 투표', '막내편', '스포츠스타 실시간 투표'],
        'en': ['Grand Prize vote', 'Youngest edition', 'Sports Star live vote'],
        'ja': ['大賞投票', '末っ子編', 'スポーツスター リアルタイム投票'],
        'zh': ['大奖投票', '老幺篇', '体育明星实时投票'],
        'tw': ['大獎投票', '老么篇', '體育明星即時投票'],
        'vi': ['Grand Prize', 'Phiên bản em út', 'Ngôi sao Thể thao'],
        'es': ['Gran Premio', 'Edición maknae', 'Estrellas del Deporte'],
        'pt': ['Grande Prêmio', 'Edição maknae', 'Estrelas do Esporte'],
        'th': ['รางวัลใหญ่', 'ฉบับน้องเล็ก', 'ดาวกีฬา'],
        'id': ['Grand Prize', 'Edisi si bungsu', 'Bintang Olahraga'],
    }
    for lang in LANGS:
        ctx, pg, errs = open_ctx(b, t1, lang)
        close_sup(pg)
        after_vote_pop_home(pg)
        open_votes_tab(pg)
        txt = pg.evaluate("() => document.getElementById('votesHost').innerText")
        need = expect[lang]
        ok_l = all(x in txt for x in need)
        ov = overflow_report(pg)
        ck(f'② {lang}: 새 투표 3종 문구 표시', ok_l, [x for x in need if x not in txt])
        ck(f'② {lang}: 가로 넘침 0 · 오류 0', ov['doc'] <= 0 and not ov['bad'] and len(errs) == 0, (ov, errs[:2]))
        if lang in ('en', 'ja'):
            pg.screenshot(path=f'{OUT}/{lang}_votes.png')
        ctx.close()

    # ───────────── ③ 2027-01-13 23:00 KST : 막내편 마감 1시간 전 ─────────────
    t3 = datetime.datetime(2027, 1, 13, 23, 0, 0, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t3)
    close_sup(pg)
    if pg.is_visible('#votePop'):
        pop3 = pg.evaluate("() => document.getElementById('votePop').innerText")
        ck('③ 23:00 막내편 마감 1시간 전 배지', ('마감 1시간 전' in pop3) or ('1시간' in pop3), pop3.replace('\n', ' | ')[:200])
        ck('③ 23:00 대상 투표는 아직 진행 중(30분 전 아님)', '30분 전' not in pop3)
        after_vote_pop_home(pg)
    else:
        ck('③ 23:00 투표 팝업 열림', False, 'votePop hidden')
    ck('③ 23:00 페이지 오류 0', len(errs) == 0, errs[:3])
    ctx.close()

    # ───────────── ④ 2027-01-14 05:00 KST : 대상·막내편 마감 뒤 스포츠스타 반복 투표만 남는다 ─────────────
    t4 = datetime.datetime(2027, 1, 14, 5, 0, 0, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t4)
    close_sup(pg)
    if pg.is_visible('#votePop'):
        pop4 = pg.evaluate("() => document.getElementById('votePop').innerText")
        ck('④ 01-14 팝업: 진행 중 = 스포츠스타 1건', pg.evaluate("() => document.querySelectorAll('#votePop .vp-item').length") == 1 and '스포츠스타 실시간 투표' in pop4, pop4.replace('\n', ' | ')[:160])
        ck('④ 01-14 팝업: 매일 23:30 · D-26xxx 없음', '매일 23:30' in pop4 and 'D-26' not in pop4)
        ck('④ 01-14 팝업: 5인 순위 · 도란 39,918표', all(x in pop4 for x in ['도란', '카나비', '딜라이트', '쇼메이커', '스매쉬']) and '39,918' in pop4)
        after_vote_pop_home(pg)
        hbn4 = pg.evaluate("() => { const h=document.getElementById('heartVoteBn'); return h && !h.hidden ? h.innerText : ''; }")
        ck('④ 01-14 홈 하트 배너 = 스포츠스타 실시간 랭킹(매일 23:30)', '스포츠스타 실시간 투표' in hbn4 and '매일 23:30' in hbn4 and 'D-26' not in hbn4, hbn4.replace('\n', ' | ')[:200])
        ck('④ 01-14 가로 넘침 0 · 오류 0', overflow_report(pg)['doc'] <= 0 and len(errs) == 0, (overflow_report(pg), errs[:2]))
        pg.screenshot(path=f'{OUT}/after_grand_home.png')
    else:
        ck('④ 01-14 투표 팝업 열림', False, 'votePop hidden')
    ctx.close()

    b.close()

print('\n== e2e votes v3.67.54 ==')
print(f'{len(PASS)} passed, {len(FAIL)} failed')
if FAIL:
    print('FAILED:', FAIL)
    raise SystemExit(1)
