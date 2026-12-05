"""정적 파일 + /api/* 목 서버 (Node 런타임이 없는 환경용).

이 저장소의 tools/dev_server.js 는 Node 로 /api/* 를 그대로 실행하지만,
지금 작업 환경에는 node 가 없어서 같은 화면을 Python 으로 띄우기 위한 대체 서버입니다.
(배포물에는 포함되지 않고, 로컬 시안 캡처·UI 점검용으로만 씁니다.)

    cd work/dk-radar
    python3 tools/mock_server.py 8771                 # 기본: dev_server.js 의 DK_INGAME_FAKE=1 과 같은 가짜 판
    python3 tools/mock_server.py 8771 kingen          # 시안용(실제 케이스): 도란 암베사 vs 킹겐(NS) 탑
    python3 tools/mock_server.py 8771 jayce            # 같은 구도로 도란 제이스
    python3 tools/mock_server.py 8771 ezreal           # 같은 구도로 도란 이즈리얼

  - /api/solo  : tools/fixtures/solo-live.json (실제 응답을 떠 둔 것) + 가짜 liveGames
  - 그 밖의 /api/* 는 앱이 스냅샷·빈 상태로 넘어가도록 최소 응답만 돌려줍니다.
"""
import json
import pathlib
import sys
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "tools" / "fixtures" / "solo-live.json"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8771
CASE = sys.argv[2] if len(sys.argv) > 2 else "default"

START = int(time.time() * 1000) - 13 * 60 * 1000


def player(champion_id, champion, team_id, who=None, me=False, spell1="Flash", spell2="Teleport"):
    return {
        "championId": champion_id, "champion": champion,
        "spell1Id": 4, "spell1": spell1, "spell2Id": 12, "spell2": spell2,
        "teamId": team_id, "me": me, "who": who,
    }


PERKS = {"style": 8000, "subStyle": 8400, "keystone": 8010, "sub": 8446}


def doran_game(case):
    """도란(탑) 기준 한 판 — case 에 따라 만난 프로가 달라집니다."""
    if case in ("kingen", "jayce", "ezreal"):
        me_champ, me_id = {"kingen": ("Ambessa", 799), "jayce": ("Jayce", 126), "ezreal": ("Ezreal", 81)}[case]
        blue = [
            player(me_id, me_champ, 100, {"kind": "dk", "key": "doran", "nameKo": "도란", "mine": True}, True),
            player(64, "LeeSin", 100, {"kind": "dk", "key": "kanavi", "nameKo": "카나비"}, spell2="Smite"),
            player(17, "Teemo", 100),
            player(99, "Lux", 100, spell2="Ignite"),
            player(22, "Ashe", 100, spell2="Heal"),
        ]
        red = [
            player(68, "Rumble", 200, {"kind": "pro", "slug": "kingen", "name": "Kingen", "nameKo": "킹겐", "team": "NS", "role": "TOP"}, spell2="Ignite"),
            player(55, "Katarina", 200, {"kind": "dk", "key": "showmaker", "nameKo": "쇼메이커"}, spell2="Ignite"),
            player(89, "Leona", 200, spell2="Ignite"),
            player(202, "Jhin", 200, spell2="Heal"),
            player(60, "Nidalee", 200, spell2="Smite"),
        ]
        pros = [{"slug": "kingen", "name": "Kingen", "nameKo": "킹겐", "team": "NS", "role": "TOP",
                 "ally": False, "champion": "Rumble"}]
        tags = [
            {"type": "duo", "keys": ["doran", "kanavi"], "names": ["도란", "카나비"], "ally": True, "champion": "LeeSin"},
            {"type": "rival", "keys": ["doran", "showmaker"], "names": ["도란", "쇼메이커"], "ally": False, "champion": "Katarina"},
            {"type": "vs", "keys": ["doran"], "names": ["도란"], "ally": False, "champion": "Rumble",
             "pro": {"slug": "kingen", "name": "Kingen", "nameKo": "킹겐", "team": "NS", "role": "TOP"}},
        ]
    else:
        me_champ, me_id = "Yasuo", 157
        blue = [
            player(me_id, me_champ, 100, {"kind": "dk", "key": "doran", "nameKo": "도란", "mine": True}, True),
            player(64, "LeeSin", 100, {"kind": "dk", "key": "kanavi", "nameKo": "카나비"}, spell2="Smite"),
            player(268, "Azir", 100, {"kind": "pro", "slug": "faker", "name": "Faker", "nameKo": "페이커", "team": "T1", "role": "MIDDLE"}, spell2="Ignite"),
            player(17, "Teemo", 100),
            player(99, "Lux", 100),
        ]
        red = [
            player(55, "Katarina", 200, {"kind": "dk", "key": "showmaker", "nameKo": "쇼메이커"}, spell2="Ignite"),
            player(103, "Ahri", 200, {"kind": "pro", "slug": "chovy", "name": "Chovy", "nameKo": "쵸비", "team": "GEN", "role": "MIDDLE"}, spell2="Ignite"),
            player(22, "Ashe", 200),
            player(89, "Leona", 200),
            player(60, "Nidalee", 200, {"kind": "pro", "slug": "peanut", "name": "Peanut", "nameKo": "피넛", "team": "HLE", "role": "JUNGLE"}, spell2="Smite"),
        ]
        pros = [
            {"slug": "faker", "name": "Faker", "nameKo": "페이커", "team": "T1", "role": "MIDDLE", "ally": True, "champion": "Azir"},
            {"slug": "chovy", "name": "Chovy", "nameKo": "쵸비", "team": "GEN", "role": "MIDDLE", "ally": False, "champion": "Ahri"},
            {"slug": "peanut", "name": "Peanut", "nameKo": "피넛", "team": "HLE", "role": "JUNGLE", "ally": False, "champion": "Nidalee"},
        ]
        tags = [
            {"type": "duo", "keys": ["doran", "kanavi"], "names": ["도란", "카나비"], "ally": True, "champion": "LeeSin"},
            {"type": "rival", "keys": ["doran", "showmaker"], "names": ["도란", "쇼메이커"], "ally": False, "champion": "Katarina"},
            {"type": "with", "keys": ["doran"], "names": ["도란"], "ally": True, "champion": "Azir",
             "pro": {"slug": "faker", "name": "Faker", "nameKo": "페이커", "team": "T1", "role": "MIDDLE"}},
            {"type": "vs", "keys": ["doran"], "names": ["도란"], "ally": False, "champion": "Ahri",
             "pro": {"slug": "chovy", "name": "Chovy", "nameKo": "쵸비", "team": "GEN", "role": "MIDDLE"}},
        ]
    blue[0]["perks"] = PERKS
    return {
        "playerKey": "doran",
        "gameId": 99112233,
        "gameStartTime": START,
        "gameLength": 780,
        "queueId": 420,
        "queueKey": "solo",
        "mode": "CLASSIC",
        "me": {"key": "doran", "teamId": 100, "championId": me_id, "champion": me_champ,
               "spell1": "Flash", "spell2": "Teleport", "perks": PERKS},
        "teams": [
            {"teamId": 100, "side": "blue", "players": blue},
            {"teamId": 200, "side": "red", "players": red},
        ],
        "dk": {
            "allies": [{"key": "kanavi", "nameKo": "카나비", "champion": "LeeSin"}],
            "enemies": [{"key": "showmaker", "nameKo": "쇼메이커", "champion": "Katarina"}],
        },
        "pros": pros,
        "tags": tags,
    }


def kanavi_game(case):
    """카나비(정글) 판 — 선수 전환 칩을 눌렀을 때 다른 'vs 프로' 가 보이는지 확인용."""
    g = doran_game(case)
    g = json.loads(json.dumps(g))
    g["playerKey"] = "kanavi"
    g["me"] = {"key": "kanavi", "teamId": 100, "championId": 64, "champion": "LeeSin",
               "spell1": "Flash", "spell2": "Smite", "perks": {"style": 8000, "subStyle": 8300, "keystone": 8010, "sub": 8347}}
    # 카나비 판에는 적군 정글 피넛(HLE)이 있습니다 — 선수 전환 시 배지가 바뀌는지 확인용.
    g["teams"][1]["players"][4] = player(60, "Nidalee", 200, {"kind": "pro", "slug": "peanut", "name": "Peanut",
                                                              "nameKo": "피넛", "team": "HLE", "role": "JUNGLE"}, spell2="Smite")
    g["pros"] = [{"slug": "peanut", "name": "Peanut", "nameKo": "피넛", "team": "HLE", "role": "JUNGLE",
                  "ally": False, "champion": "Nidalee"}]
    g["tags"] = [
        {"type": "duo", "keys": ["doran", "kanavi"], "names": ["도란", "카나비"], "ally": True, "champion": "LeeSin"},
        {"type": "vs", "keys": ["kanavi"], "names": ["카나비"], "ally": False, "champion": "Nidalee",
         "pro": {"slug": "peanut", "name": "Peanut", "nameKo": "피넛", "team": "HLE", "role": "JUNGLE"}},
    ]
    return g


def solo_payload():
    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    d_game = doran_game(CASE)
    k_game = kanavi_game(CASE)
    data["liveGames"] = [d_game, k_game]
    data["fetchedAt"] = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
    for row in data.get("players", []):
        row["tag"] = None
        if row["key"] in ("doran", "kanavi"):
            g = d_game if row["key"] == "doran" else k_game
            row["inGame"] = True
            row["inGameChamp"] = g["me"]["champion"]
            row["liveGame"] = {
                "gameId": g["gameId"], "gameStartTime": g["gameStartTime"], "gameLength": g["gameLength"],
                "queueKey": g["queueKey"], "queueId": g["queueId"],
                "champion": g["me"]["champion"], "championId": g["me"]["championId"],
                "spell1": g["me"]["spell1"], "spell2": g["me"]["spell2"], "tags": g["tags"],
            }
        elif row["key"] == "showmaker":
            row["tag"] = {"type": "rival", "keys": ["doran", "showmaker"], "names": ["도란", "쇼메이커"], "ally": False}
    return data


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):  # 조용히
        pass

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/api/solo":
            q = parse_qs(u.query)
            if "detail" in q:
                return self._json({"ok": False, "message": "mock: no detail"})
            if "player" in q:
                return self._json({"ok": True, "source": "riot", "player": q["player"][0],
                                   "start": int(q.get("start", ["0"])[0]), "count": 5, "matches": [], "hasMore": False})
            return self._json(solo_payload())
        if u.path == "/api/config":
            return self._json({"ok": True, "version": "3.22.0", "push": {"ready": False}, "store": {"durable": False},
                               "banner": {"text": "", "enabled": False}, "playerStats": {}, "langStats": {}})
        if u.path == "/api/live":
            return self._json({"ok": True, "players": {}})
        if u.path in ("/api/official", "/api/dk-youtube", "/api/match", "/api/notices", "/api/check"):
            return self._json({"ok": False, "message": "mock"})
        return super().do_GET()

    def do_POST(self):
        self._json({"ok": True})


if __name__ == "__main__":
    print(f"mock server on http://127.0.0.1:{PORT} (case={CASE})")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
