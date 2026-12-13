#!/usr/bin/env python3
"""v3.67.0 📋 팬 자유게시판 API 검증 (로컬 dev_server · 메모리 저장소)

  python3 tools/check_v367_board.py

서버를 8765 로 띄우고 실제 api/cheer.js · api/_lib/board.js 코드를 그대로 부릅니다.
글쓰기 → 목록 → 펼치기(댓글) → ♥ → 댓글 → 신고 3건 자동 숨김 → 작성자 삭제 → 관리자 삭제(PIN)
"""
import json
import os
import subprocess
import sys
import time
import urllib.request
import urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NODE = '/workspace/.node/bin/node'
PORT = 8791
BASE = 'http://127.0.0.1:%d' % PORT
PIN = '98cbd8bfd02876a7aabefc23e9cf760528b125688f06290512bef47d40c1fc45'

passed = 0
failed = []


def check(name, ok, detail=''):
    global passed
    if ok:
        passed += 1
        print('PASS %s%s' % (name, (' :: ' + str(detail)) if detail else ''))
    else:
        failed.append(name)
        print('FAIL %s%s' % (name, (' :: ' + str(detail)) if detail else ''))


_ipn = [0]


def req(path, method='GET', body=None, headers=None, ip=None):
    data = None
    # 호출마다 다른 IP — 신고 중복 판정(기기+IP)과 IP 쿨다운을 실제 사용자처럼 나눠 봅니다.
    _ipn[0] += 1
    h = {'Content-Type': 'application/json',
         'X-Forwarded-For': ip or ('203.0.113.%d' % (_ipn[0] % 250 + 1))}
    if headers:
        h.update(headers)
    if body is not None:
        data = json.dumps(body).encode('utf-8')
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as res:
            raw = res.read().decode('utf-8')
            return res.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8')
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw


def main():
    env = dict(os.environ)
    env['PORT'] = str(PORT)
    env['DK_FIXTURE'] = 'none'
    srv = subprocess.Popen([NODE, 'tools/dev_server.js'], cwd=ROOT, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(BASE + '/api/config', timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)
        else:
            print('server did not start')
            return 2

        # 1) 빈 목록
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('빈 게시판 목록', st == 200 and d and d.get('ok') and d.get('items') == [],
              {'total': d and d.get('total')})

        # 2) 글쓰기(기록 첨부)
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'game',
            'title': '티켓팅 보통 3.4초 찍었습니다',
            'text': '손가락 위치부터 다시 잡으니까 네 번째에 되더라고요 👇',
            'nick': '티켓팅연습중', 'tag': '7712', 'titleId': 't003', 'badgeText': '취소분 스나이퍼',
            'lang': 'ko', 'device': 'dev-a',
            'record': {'game': 'ticketing', 'mode': 'chaos', 'sec': 3.4}
        })
        item = (d or {}).get('item') or {}
        token = (d or {}).get('editToken')
        check('글쓰기 + 기록 첨부', st == 200 and (d or {}).get('ok') is True, {'error': (d or {}).get('error')})
        check('기록 객체는 game·mode·sec 만 저장', item.get('record') == {'game': 'ticketing', 'mode': 'chaos', 'sec': 3.4},
              item.get('record'))
        check('닉네임·태그·칭호 ID 저장', item.get('nick') == '티켓팅연습중' and item.get('tag') == '7712' and item.get('titleId') == 't003',
              {'tag': item.get('tag'), 'titleId': item.get('titleId')})
        check('editToken 발급', bool(token))
        pid = item.get('id')

        # 3) 목록 + 집계
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('목록에 글 1건', st == 200 and len(d.get('items') or []) == 1, {'n': len(d.get('items') or [])})
        check('분류 집계(all·game)', d.get('counts', {}).get('all') == 1 and d.get('counts', {}).get('game') == 1,
              d.get('counts'))
        check('오늘 새 글 1 · 팬 1명', d.get('today') == 1 and d.get('fans') == 1,
              {'today': d.get('today'), 'fans': d.get('fans')})
        st, d2 = req('/api/cheer?board=1&cat=talk&device=dev-a')
        check('다른 분류는 0건', (d2.get('items') or []) == [] and d2.get('total') == 0, d2.get('total'))

        # 4) 쿨다운(같은 기기 30초)
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': '두 번째 글', 'text': '연속 등록',
            'lang': 'ko', 'device': 'dev-a'
        })
        check('글쓰기 쿨다운', st == 429 and (d or {}).get('error') == 'cooldown', st)

        # 5) 검증 — 제목·본문·링크
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': 'a', 'text': '짧은 제목',
            'lang': 'ko', 'device': 'dev-b'
        })
        check('제목 2자 미만 거부', st == 400 and (d or {}).get('error') == 'title_short', d)
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': '링크 글', 'text': '여기 보세요 https://naver.com',
            'lang': 'ko', 'device': 'dev-c'
        })
        check('링크 차단', st == 400 and (d or {}).get('error') == 'link', d)
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': '운영자입니다', 'text': '사칭 닉네임',
            'nick': '운영자', 'lang': 'ko', 'device': 'dev-d'
        })
        check('예약어 닉네임 차단', st == 400 and (d or {}).get('error') == 'nick_reserved', d)

        # 6) 펼치기 + 댓글
        st, d = req('/api/cheer?board=1&id=%s&device=dev-a' % pid)
        check('글 펼치기(댓글 0)', st == 200 and (d or {}).get('ok') and d.get('comments') == [], st)
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardComment', 'id': pid, 'text': '저는 아직 3.9초예요 ㅠㅠ',
            'nick': '딜라이트민트', 'tag': '3305', 'titleId': 's101', 'lang': 'ko', 'device': 'dev-e'
        })
        check('댓글 등록', st == 200 and (d or {}).get('ok') and (d.get('cc') == 1), d)
        st, d = req('/api/cheer?board=1&id=%s&device=dev-a' % pid)
        check('펼치면 댓글 1건', st == 200 and len(d.get('comments') or []) == 1 and d['comments'][0]['text'].startswith('저는 아직'),
              d.get('comments'))
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardComment', 'id': pid, 'text': '연속 댓글', 'lang': 'ko', 'device': 'dev-e'
        })
        check('댓글 10초 쿨다운', st == 429 and (d or {}).get('error') == 'cooldown', st)

        # 7) ♥ 토글
        st, d = req('/api/cheer', 'POST', {'action': 'boardLike', 'id': pid, 'device': 'dev-f'})
        check('♥ 켜기', st == 200 and d.get('on') is True and d.get('hearts') == 1, d)
        st, d = req('/api/cheer', 'POST', {'action': 'boardLike', 'id': pid, 'device': 'dev-f'})
        check('♥ 끄기', st == 200 and d.get('on') is False and d.get('hearts') == 0, d)

        # 8) 신고 3건 → 자동 숨김 + 기기 중복 방지
        st, d = req('/api/cheer', 'POST', {'action': 'boardReport', 'id': pid, 'reason': 'spam', 'device': 'dev-r1', 'ip': '198.51.100.7'})
        check('신고 1건', st == 200 and d.get('count') == 1, d)
        st, d = req('/api/cheer', 'POST', {'action': 'boardReport', 'id': pid, 'reason': 'spam', 'device': 'dev-r1', 'ip': '198.51.100.7'})
        check('같은 기기 중복 신고는 세지 않음', st == 200 and d.get('duplicate') is True and d.get('count') == 1, d)
        req('/api/cheer', 'POST', {'action': 'boardReport', 'id': pid, 'reason': 'abuse', 'device': 'dev-r2'})
        st, d = req('/api/cheer', 'POST', {'action': 'boardReport', 'id': pid, 'reason': 'other', 'detail': '광고 같아요', 'device': 'dev-r3'})
        check('신고 3건이면 자동 숨김', st == 200 and d.get('hidden') is True, d)
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('숨김 글은 목록·집계에서 빠짐', (d.get('items') or []) == [] and d.get('counts', {}).get('all') == 0, d.get('counts'))

        # 9) 관리자 신고 검토함에 section=board 로 보임 + 복구
        st, d = req('/api/cheer?admin=reports&status=all', headers={'X-Admin-Pin': PIN})
        rows = (d or {}).get('reports') or (d or {}).get('items') or []
        row = [x for x in rows if x.get('id') == pid]
        check('관리자 검토함에 board 신고', st == 200 and bool(row) and row[0].get('section') == 'board',
              row[0].get('section') if row else None)
        st, d = req('/api/cheer', 'POST', {'action': 'restore', 'id': pid}, headers={'X-Admin-Pin': PIN})
        check('관리자 복구 → 다시 공개', st == 200 and d.get('ok') is True, d)
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('복구 뒤 목록에 다시 1건', len(d.get('items') or []) == 1, {'n': len(d.get('items') or [])})

        # 10) 작성자 삭제(토큰) → 잘못된 토큰 거부
        st, d = req('/api/cheer', 'POST', {'action': 'boardDelete', 'id': pid, 'token': 'wrong', 'device': 'dev-a'})
        check('잘못된 토큰 삭제 거부', st == 403, st)
        st, d = req('/api/cheer', 'POST', {'action': 'boardDelete', 'id': pid, 'token': token, 'device': 'dev-a'})
        check('작성자 본인 삭제', st == 200 and d.get('status') == 'deleted', d)
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('삭제 글은 목록에서 빠짐', (d.get('items') or []) == [] and d.get('counts', {}).get('all') == 0, d.get('counts'))

        # 11) 관리자 PIN 삭제 + PIN 없이는 거부
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'guide', 'title': '관리자 삭제 대상', 'text': '지워질 글', 'lang': 'ko', 'device': 'dev-z'
        })
        pid2 = (d.get('item') or {}).get('id')
        st, d = req('/api/cheer', 'POST', {'action': 'boardAdminDelete', 'id': pid2})
        check('PIN 없으면 관리자 삭제 거부', st == 401, st)
        st, d = req('/api/cheer', 'POST', {'action': 'boardAdminDelete', 'id': pid2}, headers={'X-Admin-Pin': PIN})
        check('관리자(PIN) 삭제', st == 200 and d.get('ok') is True, d)
        st, d = req('/api/cheer?board=1&cat=all&device=dev-a')
        check('관리자 삭제 뒤 0건', (d.get('items') or []) == [], len(d.get('items') or []))

        # 12) 잘못된 기록은 버림
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': '이상한 기록', 'text': '기록 없음 처리',
            'lang': 'ko', 'device': 'dev-q', 'record': {'game': 'hack', 'mode': 'chaos', 'sec': 1}
        })
        check('허용 밖 게임 기록은 저장하지 않음', st == 200 and (d.get('item') or {}).get('record') is None,
              (d.get('item') or {}).get('record'))

        # 13) 관리자 집계 초기화 — 글이 있으면 작성 기기를 다시 채워 '팬 N명'이 0이 되지 않음
        st, d = req('/api/cheer', 'POST', {
            'action': 'boardPost', 'cat': 'talk', 'title': '집계 초기화 확인', 'text': '글은 그대로 남아야 해요',
            'lang': 'ko', 'device': 'dev-keep'
        })
        keep_id = (d.get('item') or {}).get('id')
        st, d = req('/api/cheer', 'POST', {'action': 'boardAdminReset'})
        check('PIN 없으면 집계 초기화 거부', st == 401, st)
        st, d = req('/api/cheer', 'POST', {'action': 'boardAdminReset'}, headers={'X-Admin-Pin': PIN})
        check('관리자 집계 초기화 뒤 글 수 그대로 · 팬 수 다시 채움',
              st == 200 and d.get('posts') == d.get('counts', {}).get('all')
              and d.get('counts', {}).get('all') >= 1 and d.get('counts', {}).get('fans') >= 1,
              d.get('counts'))
        req('/api/cheer', 'POST', {'action': 'boardAdminDelete', 'id': keep_id}, headers={'X-Admin-Pin': PIN})

        print('\n== board check ==')
        print('%d passed, %d failed' % (passed, len(failed)))
        if failed:
            print('failed: ' + ' | '.join(failed))
        return 1 if failed else 0
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == '__main__':
    sys.exit(main())
