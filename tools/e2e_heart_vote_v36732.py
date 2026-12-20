#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딮기 시그널 v3.67.32 — 🗳️ 최애돌셀럽 2026 Heart Choice Awards (도란·스매시) Playwright E2E

    python3 tools/e2e_heart_vote_v36732.py

  로컬 정적 서버 + 가짜 /api/config(heartChoiceVote · bstageVote)로 확인합니다.
    ① 2026-12-20 15:14 KST : 기존 b.stage 본선 카드가 홈 배너·진입 팝업·캘린더 투표 탭에 정상 노출,
                            최애돌셀럽 카드는 아직 숨김(12.21 00:00 전)
    ② 2026-12-20 23:59:30 KST : b.stage 는 아직 진행 중(오늘 마감) · 최애돌셀럽은 아직 숨김
    ③ 2026-12-21 00:05 KST : 최애돌셀럽 카드로 자동 전환 — 홈 배너(#heartVoteBn) · 진입 팝업 · 캘린더 투표 탭
                            · 서버 heartChoiceVote 값(순위·득표수·득표율·집계 시각) 반영
                            · 고정 순서(도란 #F6C544 → 스매시 #B18CFF) · 1위 득표수 대비 바 · 매일 참여 완료 체크
                            · 390x844 가로 넘침 0건 · 10개국어 각각 확인
    ④ 해외 시간대(LA, 12-20 07:05 PST = 12-21 00:05 KST)에서도 KST 자정 기준으로 열리고
       참여 완료 저장 날짜가 2026-12-21(KST)인지
"""
import datetime, functools, http.server, json, os, re, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = '/workspace/tmp/heart-e2e'
os.makedirs(OUT, exist_ok=True)
PORT = 8771

KST = datetime.timezone(datetime.timedelta(hours=9))
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']

# 가짜 서버 설정값 (실제 /api/config 응답과 같은 모양)
CONFIG = {
    "ok": True, "admin": False, "version": "3.67.32",
    "official": {"source": "lolesports"}, "solo": {"source": "snapshot"},
    "push": {"ready": False, "fcm": False, "publicKey": ""},
    "store": {"backend": "memory", "durable": False}, "check": {"secret": False},
    "subsTotal": 0, "subs": {"total": 0, "official": 0, "live": 0, "notice": 0, "solo": 0},
    "playerStats": [], "langStats": {"counts": {}, "total": 0},
    "notifRecent": [],
    "daily": {"date": "2026-12-21", "baseline": 0, "current": 0, "delta": 0},
    "dailyDelta": 0, "dailyHistory": [],
    "banner": {"enabled": False, "text": "", "updatedAt": None},
    "bstageVote": {"rank": 1, "pct": 75.8, "votes": 123634, "totalVotes": 163000, "updatedAt": "12.20 15:00"},
    "heartChoiceVote": {
        "cands": [
            {"key": "doran", "rank": 3, "votes": 9120, "pct": 15.2},
            {"key": "smash", "rank": 8, "votes": 3060, "pct": 5.1}
        ],
        "totalVotes": 60000, "topVotes": 11000, "updatedAt": "12.21 00:05", "ts": 1797276300000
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


def open_ctx(browser, t, lang='ko', tz='Asia/Seoul'):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR', timezone_id=tz)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install(time=t)
    pg.add_init_script("try{localStorage.setItem('dk.signal.lang','%s');}catch(e){}" % lang)
    pg.goto(URL, wait_until='domcontentloaded')
    pg.clock.run_for(4000)
    pg.wait_for_timeout(1000)
    return ctx, pg, errs


def close_intro_pops(pg):
    """서포트 → (투표) → 업데이트/주간 팝업을 순서대로 닫습니다. 투표 팝업은 남겨 둡니다."""
    for _ in range(8):
        vis = {s: pg.is_visible(s) for s in ['#supPop', '#votePop', '#upPop', '#wkPop']}
        if vis['#supPop']:
            pg.click('#supPopClose'); pg.clock.run_for(1500); pg.wait_for_timeout(500); continue
        if vis['#votePop']:
            break
        if vis['#upPop']:
            pg.click('#upPopClose'); pg.clock.run_for(800); pg.wait_for_timeout(400); continue
        if vis['#wkPop']:
            pg.click('#wkPopClose'); pg.clock.run_for(800); pg.wait_for_timeout(400); continue
        break


def after_vote_pop_home(pg):
    pg.click('#votePopDone'); pg.clock.run_for(900); pg.wait_for_timeout(400)
    for _ in range(5):
        if pg.is_visible('#upPop'):
            pg.click('#upPopClose'); pg.clock.run_for(800); pg.wait_for_timeout(400)
        elif pg.is_visible('#wkPop'):
            pg.click('#wkPopClose'); pg.clock.run_for(800); pg.wait_for_timeout(400)
        else:
            break
    pg.clock.run_for(1500); pg.wait_for_timeout(500)


def open_votes_tab(pg):
    pg.evaluate("() => { var b=document.querySelector('[data-tab=\"official\"]'); if(b) b.click(); }")
    pg.clock.run_for(600); pg.wait_for_timeout(400)
    pg.evaluate("() => { var b=document.querySelector('[data-official-view=\"votes\"]'); if(b) b.click(); }")
    pg.clock.run_for(800); pg.wait_for_timeout(500)


def overflow_report(pg):
    return pg.evaluate("""() => {
      const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const bad = [];
      document.querySelectorAll('#heartVoteBn *, #votePop .vp-item *, #votesHost .vote-item.is-open *').forEach(e => {
        const r = e.getBoundingClientRect();
        if (r.width > 0 && r.right > window.innerWidth + 0.5) bad.push([e.className, Math.round(r.right)]);
      });
      return { doc: doc, bad: bad.slice(0, 8) };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=['--hide-scrollbars', '--force-color-profile=srgb'])

    # ───────────────────── ① 12-20 15:14 KST : b.stage 정상 노출 · 최애돌셀럽 숨김 ─────────────────────
    t1 = datetime.datetime(2026, 12, 20, 15, 14, 0, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t1)
    close_intro_pops(pg)
    ck('① 12-20 진입 팝업: 진행 중 투표 = b.stage', pg.is_visible('#votePop') and
       '대상 본선 투표' in pg.evaluate("() => document.querySelector('#votePop .vp-item').innerText") and
       pg.evaluate("() => document.querySelector('#votePop .vp-item').classList.contains('is-heart')") is False,
       pg.evaluate("() => document.querySelector('#votePop .vp-item .vp-name-row').innerText.slice(0,40)"))
    ck('① 12-20 진입 팝업에 최애돌셀럽 카드 없음', pg.evaluate("() => document.querySelectorAll('#votePop .vp-item.is-heart').length") == 0)
    after_vote_pop_home(pg)
    ck('① 12-20 홈 배너: 최애돌셀럽(#heartVoteBn) 숨김', pg.evaluate("() => !!(document.getElementById('heartVoteBn') && document.getElementById('heartVoteBn').hidden) || !document.getElementById('heartVoteBn')"))
    home_txt = pg.evaluate("() => document.getElementById('homeGrid').innerText")
    guide_txt = pg.evaluate("() => document.getElementById('guideBn').innerText")
    ck('① 12-20 홈 한 줄 안내: 기존 b.stage 투표 칩 정상 노출(남은 시간 · 최애돌셀럽 없음)',
       '투표' in guide_txt and '남음' in guide_txt and '최애돌셀럽' not in guide_txt and '최애돌셀럽' not in home_txt,
       guide_txt.replace('\n', ' | '))
    pg.screenshot(path=f'{OUT}/p1_home.png')
    open_votes_tab(pg)
    votes_txt = pg.evaluate("() => document.getElementById('votesHost').innerText")
    ck('① 12-20 캘린더 투표 탭: 진행 중 1건 = b.stage, 최애돌셀럽 없음', '대상 본선 투표' in votes_txt and '최애돌셀럽' not in votes_txt and
       pg.evaluate("() => document.querySelectorAll('#votesHost .vote-item.is-open').length") == 1)
    pg.screenshot(path=f'{OUT}/p1_votes.png')
    ck('① 12-20 페이지 오류 0', len(errs) == 0, errs[:3])
    ctx.close()

    # ───────────────────── ② 12-20 23:58:30 KST : b.stage 오늘 마감 · 최애돌셀럽 아직 전 ─────────────────────
    t2 = datetime.datetime(2026, 12, 20, 23, 58, 30, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t2)
    close_intro_pops(pg)
    ck('② 23:58:30 진입 팝업 = b.stage · 최애돌셀럽 없음',
       pg.is_visible('#votePop') and pg.evaluate("() => document.querySelectorAll('#votePop .vp-item.is-heart').length") == 0)
    after_vote_pop_home(pg)
    ck('② 23:58:30 홈: 최애돌셀럽 숨김', pg.evaluate("() => !document.getElementById('heartVoteBn') || document.getElementById('heartVoteBn').hidden"))
    ctx.close()

    # ───────────────────── ③ 12-21 00:05 KST : 최애돌셀럽 자동 전환 ─────────────────────
    t3 = datetime.datetime(2026, 12, 21, 0, 5, 0, tzinfo=KST)
    ctx, pg, errs = open_ctx(b, t3)
    close_intro_pops(pg)
    pop_info = pg.evaluate("""() => {
      const it = document.querySelector('#votePop .vp-item');
      if (!it) return null;
      return { cls: it.className, text: it.innerText, n: document.querySelectorAll('#votePop .vp-item').length,
        note: document.querySelector('#votePop .vp-note').innerText,
        rows: Array.from(it.querySelectorAll('.vrank')).map(r => r.innerText.replace(/\\n/g,' ')),
        who: Array.from(it.querySelectorAll('.vrank')).map(r => getComputedStyle(r).getPropertyValue('--who').trim()) };
    }""")
    ck('③ 12-21 진입 팝업: 최애돌셀럽 카드 1건으로 전환', pop_info and pop_info['n'] == 1 and 'is-heart' in pop_info['cls'] and '최애돌셀럽' in pop_info['text'])
    ck('③ 팝업: 후보 고정 순서 (도란 #F6C544 → 스매시 #B18CFF)', pop_info and pop_info['who'] == ['#F6C544', '#B18CFF'], pop_info and pop_info['who'])
    ck('③ 팝업: 서버 heartChoiceVote 반영 (3위 15.2% 9,120표 · 8위 5.1% 3,060표 · 12.21 00:05 집계)',
       pop_info and all(s in pop_info['text'] for s in ['3위', '15.2%', '9,120표', '8위', '5.1%', '3,060표', '12.21 00:05 집계']),
       pop_info and pop_info['rows'])
    ck('③ 팝업: 매일 체크박스 · 무료 2표 · 안내 문구', pop_info and '참여 완료' in pop_info['text'] and '매일 무료 2표' in pop_info['text'] and
       '최애돌셀럽 로그인 후 매일 무료 2표' in pop_info['note'], pop_info and pop_info['note'])
    ck('③ 팝업: 남은 시간(3일 23시간 남음) · 기간(12.21 00:00 ~ 12.24 23:59)', pop_info and '3일 23시간 남음' in pop_info['text'] and '12.21 00:00 ~ 12.24 23:59' in pop_info['text'])
    pg.screenshot(path=f'{OUT}/p3_pop.png')
    # 참여 완료 체크 → KST 날짜 키로 저장
    pg.click('#votePop .vp-item .vp-ck'); pg.clock.run_for(300); pg.wait_for_timeout(300)
    done_ls = pg.evaluate("() => JSON.parse(localStorage.getItem('dk.signal.voteDone') || 'null')")
    ck('③ 팝업 참여 완료 체크: KST 날짜(2026-12-21)로 저장 + 체크 표시',
       done_ls and done_ls.get('date') == '2026-12-21' and done_ls.get('ids', {}).get('heart-choice-2026') and
       pg.evaluate("() => document.querySelector('#votePop .vp-item .vp-ck').classList.contains('is-on')"), done_ls)
    pg.screenshot(path=f'{OUT}/p3_pop_done.png')
    pg.click('#votePop .vp-item .vp-ck'); pg.clock.run_for(300); pg.wait_for_timeout(250)   # 해제
    after_vote_pop_home(pg)
    home = pg.evaluate("""() => {
      const host = document.getElementById('heartVoteBn');
      if (!host) return null;
      const card = host.querySelector('.hm-ev');
      const rows = [...host.querySelectorAll('.vrank')].map(r => ({
        text: r.innerText.replace(/\\n/g, ' '),
        bar: r.querySelector('.vrank-bar i').style.width,
        color: getComputedStyle(r).getPropertyValue('--who').trim()
      }));
      return { hidden: host.hidden, cls: card.className, text: host.innerText, rows,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    }""")
    ck('③ 12-21 홈 배너: 최애돌셀럽 카드 자동 노출', home and (not home['hidden']) and 'is-heart' in home['cls'])
    ck('③ 홈 배너: 서버 값 반영 (3위 15.2% 9,120표 · 8위 5.1% 3,060표 · 12.21 00:05 집계)',
       home and all(s in home['text'] for s in ['3위', '15.2%', '9,120표', '8위', '5.1%', '3,060표', '12.21 00:05 집계']))
    ck('③ 홈 배너: 후보 순서·색 (도란 #F6C544 → 스매시 #B18CFF)', home and [r['color'] for r in home['rows']] == ['#F6C544', '#B18CFF'])
    # 바 길이 = 1위 득표수(11,000) 대비: 도란 9120/11000=83% · 스매시 3000/11000=27%
    ck('③ 홈 배너: 진행 바 길이 = 1위 득표수(11,000) 대비 (83% · 28%)',
       home and [r['bar'] for r in home['rows']] == ['83%', '28%'], home and [r['bar'] for r in home['rows']])
    ck('③ 홈 배너: 기간·매일 2표·참여 완료 체크·CTA', home and all(s in home['text'] for s in ['12.21 00:00 ~ 12.24 23:59', '매일 무료 2표', '참여 완료', '투표하러 가기', 'myloveactor.com']))
    ck('③ 홈 배너: 가로 넘침 0건', home and home['overflow'] == 0, home and home['overflow'])
    pg.screenshot(path=f'{OUT}/p3_home.png')
    # 홈 배너 체크박스 토글
    pg.click('#heartVoteBn .hbn-ck'); pg.clock.run_for(300); pg.wait_for_timeout(300)
    ck('③ 홈 배너 참여 완료 체크 토글', pg.evaluate("() => document.querySelector('#heartVoteBn .hbn-ck').classList.contains('is-on')"))
    pg.screenshot(path=f'{OUT}/p3_home_done.png')
    pg.click('#heartVoteBn .hbn-ck'); pg.clock.run_for(300); pg.wait_for_timeout(250)
    open_votes_tab(pg)
    vt = pg.evaluate("""() => {
      const it = document.querySelector('#votesHost .vote-item.is-open');
      if (!it) return null;
      const shut = [...document.querySelectorAll('#votesHost .vote-item.is-closed')];
      return { cls: it.className, text: it.innerText, n: document.querySelectorAll('#votesHost .vote-item.is-open').length,
        hasCk: !!it.querySelector('.vote-dday-ck'), ckText: it.querySelector('.vote-dday-ck') ? it.querySelector('.vote-dday-ck').innerText : '',
        shutFirst: shut[0] ? shut[0].innerText.slice(0, 60) : '' };
    }""")
    ck('③ 12-21 캘린더 투표 탭: 최애돌셀럽 1건 진행 중 (b.stage 본선은 마감으로 이동)',
       vt and vt['n'] == 1 and 'is-heart' in vt['cls'] and '최애돌셀럽' in vt['text'] and 'b.stage' in vt['shutFirst'], vt and vt['shutFirst'])
    ck('③ 투표 탭: D-DAY가 아니어도 매일 참여 완료 체크 노출(is-daily)', vt and vt['hasCk'] and 'is-daily' in vt['cls'] and '참여 완료' in vt['ckText'])
    ck('③ 투표 탭: 서버 값 반영', vt and all(s in vt['text'] for s in ['3위', '15.2%', '9,120표', '8위', '5.1%', '3,060표']))
    pg.screenshot(path=f'{OUT}/p3_votes.png')
    ov = overflow_report(pg)
    ck('③ 390x844 가로 넘침 0건 (문서·카드 전체)', ov['doc'] == 0 and len(ov['bad']) == 0, ov)
    ck('③ 페이지 오류 0', len(errs) == 0, errs[:3])
    ctx.close()

    # ───────────────────── ④ 해외 시간대: LA 12-20 07:05 PST = 12-21 00:05 KST ─────────────────────
    ctx, pg, errs = open_ctx(b, datetime.datetime(2026, 12, 20, 7, 5, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=-8))),
                             tz='America/Los_Angeles')
    close_intro_pops(pg)
    ck('④ LA 현지 12-20 07:05: KST 기준으로 최애돌셀럽 카드 노출', pg.is_visible('#votePop') and
       pg.evaluate("() => !!document.querySelector('#votePop .vp-item.is-heart')"))
    pg.click('#votePop .vp-item .vp-ck'); pg.clock.run_for(300); pg.wait_for_timeout(300)
    ls4 = pg.evaluate("() => JSON.parse(localStorage.getItem('dk.signal.voteDone') || 'null')")
    ck('④ 해외 팬 참여 완료 저장 날짜가 KST 날짜(2026-12-21)', ls4 and ls4.get('date') == '2026-12-21', ls4 and ls4.get('date'))
    ck('④ 남은 시간도 KST 기준(3일 23시간 남음)', '3일 23시간 남음' in pg.evaluate("() => document.querySelector('#votePop .vp-item').innerText"))
    ctx.close()

    # ───────────────────── ⑤ 10개국어: 홈 카드 가로 넘침 0 + 문구 확인 ─────────────────────
    print('\n[5] 10개국어 확인 (12-21 00:05 KST)')
    # (참여 완료 문구, 도란 3위 표기, 번역된 투표 제목 일부)
    LANG_EXPECT = {
        'ko': ('참여 완료', '3위', '올해의 엔터·스포츠 투표'),
        'en': ('Voted', 'No.3', 'Entertainer & Sports Star'),
        'ja': ('投票済み', '3位', '今年のエンタメ・スポーツ投票'),
        'zh': ('已参与', '第3名', '年度娱乐·体育明星投票'),
        'tw': ('已參與', '第3名', '年度娛樂·體育明星投票'),
        'vi': ('Đã vote', 'Hạng 3', 'Bình chọn Ngôi sao Giải trí'),
        'es': ('Votado', 'N.º 3', 'Estrella del Entretenimiento'),
        'pt': ('Votado', 'N.º 3', 'Estrela do Entretenimento'),
        'th': ('โหวตแล้ว', 'อันดับ 3', 'โหวตดาราบันเทิงและนักกีฬาแห่งปี'),
        'id': ('Sudah', 'Peringkat 3', 'Bintang Hiburan & Olahraga'),
    }
    for lang in LANGS:
        ctx, pg, errs = open_ctx(b, t3, lang=lang)
        close_intro_pops(pg)
        after_vote_pop_home(pg)
        info = pg.evaluate("""() => {
          const host = document.getElementById('heartVoteBn');
          const card = host && host.querySelector('.hm-ev');
          if (!card) return null;
          const els = ['.hm-ev-k', '.hbn-title .hm-ev-t', '.hbn-cktxt', '.vcard-cand', '.vcard-meta', '.vmethod', '.vp-dest'];
          const bad = [];
          els.forEach(sel => { const e = card.querySelector(sel); if (!e) return; const r = e.getBoundingClientRect();
            if (r.right > window.innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1) bad.push(sel); });
          const rows = [...host.querySelectorAll('.vrank')].map(e => e.scrollWidth > e.clientWidth + 1);
          return { text: host.innerText, bad, rows: rows.some(Boolean),
            doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ck: card.querySelector('.hbn-cktxt') ? card.querySelector('.hbn-cktxt').innerText : '' };
        }""")
        exp = LANG_EXPECT[lang]
        good = (info and info['doc'] == 0 and not info['bad'] and not info['rows'] and info['text'].strip() != ''
                and info['ck'] == exp[0] and exp[1] in info['text'] and exp[2] in info['text'])
        # 언어별 실제 문구(참여 완료 · 순위 · 투표 제목)까지 확인
        ck('⑤ ' + lang + ': 홈 카드 노출 · 가로 넘침 0 · 번역 문구', good,
           info and {'ck': info['ck'], 'bad': info['bad'], 'rows': info['rows'], 'doc': info['doc']})
        if lang in ('en', 'ja', 'th', 'vi'):
            pg.screenshot(path=f'{OUT}/p5_home_{lang}.png')
        ctx.close()

    b.close()

httpd.shutdown()
print('\n== E2E heart vote v3.67.32 ==')
print(f'{len(PASS)} passed, {len(FAIL)} failed')
if FAIL:
    print('failed: ' + ' | '.join(FAIL))
    sys.exit(1)
