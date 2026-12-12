#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""work/dk-radar/titles-data.js 생성기 (v3.62.0)

칭호 100종 카탈로그의 원본은 수아 님이 100종 전원 keep 으로 확정한
`work/dk-titles-review/build.py`(DATA_VERSION v4-trend)입니다.
여기서는 그 카탈로그를 앱이 읽는 JS 로 옮기고, 선수(핀·색) 배정과
'자동 해금 규칙'을 붙입니다.

실행: python3 tools/build-titles-data.py
"""
import io, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(APP, '..', '..'))
CATALOG_PY = os.path.join(ROOT, 'work', 'dk-titles-review', 'build.py')

src = io.open(CATALOG_PY, encoding='utf-8').read()
head = src.split('prev = {}')[0]
ns = {'__file__': CATALOG_PY, '__name__': 'dk_catalog'}
exec(compile(head, CATALOG_PY, 'exec'), ns)
T, CATS = ns['T'], ns['CATS']

GRADE_KEY = {'일반': 'normal', '레어': 'rare', '시크릿': 'secret'}
GRADE_N = {'일반': 0, '레어': 1, '시크릿': 2}

PLAYER_OF = {
    '도토리단 입단': 'doran', '풀스택 도토리': 'doran', '도토리단 최고참': 'doran',
    '피끓카단 입단': 'kanavi', '정글 3관왕': 'kanavi', '협곡의 정글러': 'kanavi',
    '쇼랑단 입단': 'showmaker', '미드 종신 계약': 'showmaker', '쇼랑단 에이스': 'showmaker',
    '스매쉬 원딜 입덕': 'smash', '바텀 캐리 3관왕': 'smash', '바텀 캐리 마스터': 'smash',
    '조용한 캐리 서폿': 'delight', '풀스택 서폿': 'delight', '든든한 바텀 서폿': 'delight',
    '도란 × 쇼메이커 · 0722즈': 'duo', '쇼메이커 × 스매쉬 · 낭만 잔류 듀오': 'duo',
    '카나비 × 딜라이트 · 한솥밥 운영 라인': 'duo', '도란 × 카나비 · 돌고 돌아 상체': 'duo',
    '스매쉬 × 딜라이트 · 27 뉴 바텀': 'duo',
    '다섯 명 다 내 편': 'all5', '도카쇼스딜 풀컬렉션': 'all5',
}

CAT, ORDER = [], []
for key, label in CATS:
    for grade, emoji, title, cond, desc in T[key]:
        ORDER.append(title)
        CAT.append(dict(no=len(ORDER), id='t%03d' % len(ORDER), cat=key, catLabel=label,
                        grade=grade, g=GRADE_KEY[grade], gN=GRADE_N[grade],
                        emoji=emoji, title=title, cond=cond, desc=desc,
                        player=PLAYER_OF.get(title, '')))
assert len(CAT) == 100
assert len(set(x['title'] for x in CAT)) == 100
assert len(set(x['emoji'] for x in CAT)) == 100

# ---------------- 자동 해금 규칙 ----------------
# kind:
#   c   — ct 경로 값이 n 이상이면 해금
#   any — 여러 경로 중 하나라도 n 이상
#   all — 모든 경로가 n 이상
#   noon— 규칙 없음(구매·오프라인 등 앱이 잴 수 없는 조건: 잠금 상태로 조건만 보여 줌)
RULES = {
    1:  ('c', 'goods.mark.doran', 1),
    2:  ('all', ['goods.uniq.doran', 3], None),
    3:  ('c', 'goods.mark.kanavi', 1),
    4:  ('all', ['goods.win.practice', 1, 'goods.win.real', 1, 'goods.win.hell', 1], None),
    5:  ('c', 'goods.mark.showmaker', 1),
    6:  ('c', 'goods.uniq.showmaker', 3),
    7:  ('c', 'goods.mark.smash', 1),
    8:  ('all', ['goods.win.real', 1, 'goods.win.hell', 1], None),
    9:  ('c', 'goods.mark.delight', 1),
    10: ('c', 'goods.uniq.delight', 3),
    11: ('c', 'goods.goalHit', 1),
    12: ('c', 'mypick.all5', 1),
    13: ('c', 'cheer.all5', 1),
    14: ('c', 'book.all5', 1),
    15: ('c', 'mypick.sameDays', 30),
    16: ('all', ['goods.mark.doran', 1, 'goods.mark.showmaker', 1], None),
    17: ('all', ['goods.mark.showmaker', 1, 'goods.mark.smash', 1], None),
    18: ('all', ['goods.mark.kanavi', 1, 'goods.mark.delight', 1], None),
    19: ('all', ['goods.mark.doran', 1, 'goods.mark.kanavi', 1], None),
    20: ('all', ['goods.mark.smash', 1, 'goods.mark.delight', 1], None),
    21: ('all', ['goods.uniq.doran', 3, 'goods.win.hell', 1], None),
    22: ('all', ['goods.uniq.kanavi', 3, 'goods.win.hell', 1], None),
    23: ('all', ['goods.uniq.showmaker', 3, 'goods.win.hell', 1], None),
    24: ('all', ['goods.uniq.smash', 3, 'goods.win.hell', 1], None),
    25: ('all', ['goods.uniq.delight', 3, 'goods.win.hell', 1], None),
    26: ('c', 'goods.earlyClick', 1),
    27: ('c', 'goods.soldout', 5),
    28: ('c', 'goods.payFail', 1),
    29: ('c', 'goods.goalHit', 1),
    30: ('c', 'ticket.iseonjwa', 5),
    31: ('c', 'goods.win.real', 1),
    32: ('c', 'ticket.win.real', 1),
    33: ('any', ['goods.win.hell', 1, 'ticket.win.hell', 1], None),
    34: ('c', 'goods.cancelWin', 1),
    35: ('c', 'goods.quick500', 1),
    36: ('c', 'goods.plays', 10),
    37: ('c', 'goods.fastWin4', 1),
    38: ('c', 'goods.quick100', 1),
    39: ('all', ['goods.win.hell', 1, 'ticket.win.hell', 1], None),
    40: ('c', 'ticket.iseonStreak', 3),
    41: ('c', 'ticket.autoFail', 5),
    42: ('c', 'ticket.queueDone', 1),
    43: ('c', 'ticket.deadline3', 1),
    44: ('c', 'goods.price200k', 1),
    45: ('c', 'goods.timeoutStreak', 5),
    46: ('c', 'goods.refreshMax', 30),
    47: ('c', 'goods.cartFail', 5),
    48: ('any', ['goods.plays', 100, 'ticket.plays', 100], None),
    49: ('c', 'goods.quick1000', 1),
    50: ('noon', None, None),
    51: ('c', 'goods.winStreak', 5),
    52: ('c', 'goods.cheap', 1),
    53: ('c', 'goods.goalChange', 3),
    54: ('c', 'goods.wrongBuy', 1),
    55: ('c', 'goods.uniqAll', 3),
    56: ('all', ['goods.uniqAll', 3, 'ticket.wins', 1], None),
    57: ('c', 'owned', 80),
    58: ('c', 'owned', 1),
    59: ('c', 'owned', 20),
    60: ('all', ['goods.uniq.doran', 1, 'goods.uniq.kanavi', 1, 'goods.uniq.showmaker', 1,
               'goods.uniq.smash', 1, 'goods.uniq.delight', 1], None),
    61: ('c', 'book.posts', 1),
    62: ('c', 'cheer.streak', 7),
    63: ('c', 'cheer.seconds', 100),
    64: ('c', 'song.posts', 5),
    65: ('c', 'survey.done', 20),
    66: ('c', 'theme.both', 1),
    67: ('c', 'calendar.alerts', 5),
    68: ('noon', None, None),
    69: ('all', ['cheer.posts', 1, 'survey.done', 1, 'song.posts', 1, 'book.posts', 1], None),
    70: ('c', 'calendar.alerts', 1),
    71: ('noon', None, None),
    72: ('noon', None, None),
    73: ('c', 'video.watched', 10),
    74: ('c', 'video.full', 3),
    75: ('c', 'records.dayStreak', 3),
    76: ('c', 'records.views', 10),
    77: ('noon', None, None),
    78: ('c', 'book.all5', 1),
    79: ('c', 'book.long', 1),
    80: ('c', 'survey.done', 3),
    81: ('c', 'survey.ideas', 5),
    82: ('c', 'visit.streak', 7),
    83: ('noon', None, None),
    84: ('noon', None, None),
    85: ('c', 'goods.winStreakReal', 3),
    86: ('any', ['goods.plays', 50, 'ticket.plays', 50], None),
    87: ('c', 'visit.days', 30),
    88: ('noon', None, None),
    89: ('c', 'records.players', 5),
    90: ('c', 'goods.noRefreshWin', 1),
    91: ('c', 'goods.retry5', 5),
    92: ('c', 'goods.dawn3', 1),
    93: ('c', 'wkMark5', 1),
    94: ('c', 'goods.quick90', 1),
    95: ('c', 'goods.payFailStreak', 3),
    96: ('c', 'goods.afterRecords', 1),
    97: ('c', 'goods.practice5real', 1),
    98: ('c', 'visit.dawn3', 1),
    99: ('c', 'hidden', 3),
    100:('c', 'visit.days', 100),
}

WEEKLY = [
    ('W01', '🎫', '1호 시크릿 티켓', 0),
    ('W02', '🌰', '시크릿 도토리', 1),
    ('W03', '🐺', '미드나잇 울프', 2),
    ('W04', '⭐', '20시의 북극성', 3),
    ('W05', '🔫', '한 발의 승부', 4),
    ('W06', '🪶', '라칸의 황금 깃털', 5),
    ('W07', '🐰', '딮끼 수호단', 6),
    ('W08', '💡', '딮붕이 점등식', 7),
    ('W09', '⏱️', '0초대의 전설', 8),
    ('W10', '🔥', '꺾이지 않는 딮기심', 9),
    ('W11', '🎟️', '황금 티켓의 주인', 10),
    ('W12', '👑', '디플러스 로스터 완전체', 11),
]

def js(v):
    return json.dumps(v, ensure_ascii=False)

out = io.open(os.path.join(APP, 'titles-data.js'), 'w', encoding='utf-8')
TPL = """/* 딮기 시그널 · 칭호 도감 100종 + 주간 한정 12주 (v3.62.0)
 *
 * 카탈로그: work/dk-titles-review/build.py (DATA_VERSION v4-trend, 수아 님 100종 전원 keep 확정)
 * 생성: python3 tools/build-titles-data.py   ← 손으로 고치지 말고 이 파일을 다시 돌리세요.
 *
 * 필드
 *   no  1~100 (검수판 일련번호 그대로)
 *   cat mk|or|co|fa|hd · grade 일반/레어/시크릿 · g normal|rare|secret
 *   emoji · title · cond(해금 조건) · desc(한 줄 설명)
 *   player doran|kanavi|showmaker|smash|delight|duo|all5  (핀·색 배정, 없으면 등급 핀)
 */
window.DKT_DATA = {
  version: '3.62.0',
  catalogVersion: 'v4-trend',
  cats: [@@CATS@@],
  titles: [
    @@ROWS@@
  ],
  /* 주간 한정 히든 칭호 — 매주 월요일 20:00(KST) 오픈 · 선착순 50개.
     seq 0 = 배포 직후 바로 판매 중인 1주차(S1·W01). 1부터는 다음 주 월요일 20:00. */
  weekly: [
    @@WEEKLY@@
  ]
};
"""
out.write(TPL.replace('@@CATS@@', ', '.join("{key: 1, label: %s}" % js(label) for key, label in CATS))
            .replace('@@ROWS@@', ',\n    '.join(js(x) for x in CAT))
            .replace('@@WEEKLY@@', ',\n    '.join(
                "{id:%s, emoji:%s, title:%s, seq:%d}" % (js(w[0]), js(w[1]), js(w[2]), w[3])
                for w in WEEKLY)))
out.close()

# 규칙은 사람이 읽기 쉬운 JS 로 따로 (카탈로그와 분리)
rules = io.open(os.path.join(APP, 'titles-rules.js'), 'w', encoding='utf-8')
RTPL = '''/* 칭호 자동 해금 규칙 (v3.62.0)
 * 카운터 경로(ct.…)가 n 이상이면 해금. 'noon' = 앱이 잴 수 없는 조건(구매·오프라인) → 잠금 유지.
 * 생성: tools/build-titles-data.py — 조건 카탈로그가 아니라 '무엇을 세는가'만 적습니다.
 */
window.DKT_RULES = @@RULES@@;
'''
rules.write(RTPL.replace('@@RULES@@', '{\n' + ',\n'.join(
    '  %d: %s' % (k, json.dumps(v, ensure_ascii=False)) for k, v in sorted(RULES.items())) + '\n}'))
rules.close()
print('titles-data.js · titles-rules.js ok — 100종, 규칙 %d개 (noon %d)' % (
    len(RULES), sum(1 for v in RULES.values() if v[0] == 'noon')))
