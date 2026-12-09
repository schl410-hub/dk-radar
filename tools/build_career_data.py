#!/usr/bin/env python3
"""v3.59.0 — 기록실 3화면용 경량 데이터 번들 만들기

research/dk-5man-career-stats.json (약 180KB, Leaguepedia 원본)에서
앱이 실제로 쓰는 값만 골라 career.js (window.CAREER) 로 줄입니다.
 - 서버/Redis 호출 0회: 이 파일은 정적 번들입니다.
 - 앱이 쓰는 값: 통산 집계 · 연도별(팀·경기·승률·챔피언 폭·시그니처 픽·대회 성적) · 챔피언 픽 목록 · 미수집 챔피언

    python3 tools/build_career_data.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'research' / 'dk-5man-career-stats.json'
OUT = ROOT / 'career.js'


def r2(v):
    return round(float(v), 1) if v is not None else None


def main():
    raw = json.load(open(SRC, encoding='utf-8'))
    players = {}
    for p in raw['players']:
        years = []
        for y in p['years']:
            sig = y.get('signaturePick') or {}
            # 대회 성적: 국제전·플레이오프·결승 우선, 최대 6개
            tours = []
            for t in y.get('tournaments', []):
                if not t.get('place'):
                    continue
                tours.append({
                    'n': t['name'],
                    'ko': t.get('labelKo') or t['name'],
                    'place': t['place'],
                    'placeKo': t.get('placeKo') or t['place'],
                    'g': t['games'],
                })
            # 우승/준우승 → 4강 → 국제전 → 나머지 순. 연도 카드에는 최대 6개만.
            first = {'1': 0, '2': 1, '3': 2, '3-4': 3, '4': 3, '5-6': 4, '5-8': 4, 'Q': 5}
            tours.sort(key=lambda t: (first.get(str(t['place']), 6), -t['g']))
            tours = tours[:6]
            years.append({
                'y': y['year'],
                'lvl': 'tier2' if y.get('level') == 'tier2' else 'tier1',
                'teams': y.get('teamGames') or [],
                'games': y['games'],
                'wins': y['wins'],
                'losses': y['losses'],
                'wr': r2(y['winRate']),
                'uniq': y['uniqueChampions'],
                'gamesAll': y.get('gamesAll', y['games']),
                'winsAll': y.get('winsAll', y['wins']),
                'lossesAll': y.get('lossesAll', y['losses']),
                'wrAll': r2(y.get('winRateAll', y['winRate'])),
                'uniqAll': y.get('uniqueChampionsAll', y['uniqueChampions']),
                'sig': ({
                    'key': sig.get('key'), 'ko': sig.get('championKo'),
                    'picks': sig.get('picks'), 'wr': r2(sig.get('winRate')),
                } if sig else None),
                'res': tours,
            })
        champs = [{
            'key': c['key'], 'ko': c['ko'], 'en': c.get('en') or c['key'], 'picks': c['picks'],
            'wins': c['wins'], 'wr': r2(c['winRate']),
            'p2': c.get('picksTier2') or 0,
        } for c in p['champions']]
        champs.sort(key=lambda c: (-c['picks'], c['key']))
        players[p['id']] = {
            'id': p['id'],
            'role': p['role'],
            'team2026': p['team2026'],
            'teamNow': p['teamNow'],
            'birth': p.get('birthdateIso'),
            'debut': ({
                'date': p['debut'].get('date'),
                'iso': (p['debut'].get('date') or '').replace('.', '-'),
                'tour': p['debut'].get('tournament'),
                'tourKo': p['debut'].get('tournamentKo') or p['debut'].get('tournament'),
                'team': p['debut'].get('team'),
                'opp': p['debut'].get('opponent'),
                'champ': p['debut'].get('champion'),
                'champKo': p['debut'].get('championKo'),
                'result': p['debut'].get('result'),
            } if p.get('debut') else None),
            'career': p['career'],
            'withTier2': p.get('careerWithTier2'),
            'yearlyTier2': bool(p['careerWithTier2'] and p['careerWithTier2']['games'] != p['career']['games']),
            'years': years,
            'champs': champs,
            'teams': [{'team': t['team'], 'start': t['start'], 'end': t['end']}
                      for t in p['teamHistory'] if t.get('level') == 'tier1'],
        }
    ag = raw['aggregate']
    out = {
        'asOf': raw['meta']['asOfDate'],
        'dd': raw['meta']['ddragonVersion'],
        'total': ag['totalChampions'],
        'unionTier1': ag['unionChampionsTier1'],
        'unionAll': ag['unionChampionsWithTier2'],
        'players': players,
        'never': ag['neverPickedTier1'],
    }
    body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text(
        '/* 딮기 시그널 · 5인 프로 통산 커리어 데이터 (v3.59.0)\n'
        ' * 자동 생성: tools/build_career_data.py ← research/dk-5man-career-stats.json\n'
        ' * 출처: Leaguepedia Cargo API · Data Dragon ' + out['dd'] + ' · 기준일 ' + out['asOf'] + '\n'
        ' * 범위: 1군 공식전(LCK·LPL·MSI·월즈·EWC·KeSPA Cup 등) / 2군은 연도 카드의 gamesAll 로만 참고\n'
        ' * 서버 호출 없이 이 정적 번들만으로 기록실 3화면이 동작합니다. */\n'
        'window.CAREER = ' + body + ';\n', encoding='utf-8')
    print('wrote', OUT, len(body), 'bytes')


if __name__ == '__main__':
    main()
