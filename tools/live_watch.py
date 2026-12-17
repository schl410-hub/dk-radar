#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""숲(SOOP) 라방 즉시 감시 — 클라우드(GitHub Actions)용 (v3.67.25)

PC 감시(downloads/dk-live-watcher/live_watcher.py)와 같은 일을 하되,
설정을 config.json 대신 환경변수로 받고 기록을 표준출력(Actions 로그)에만 남깁니다.

  · 12초마다 5인의 **숲(SOOP)** 방송국만 확인합니다(치지직은 호출하지 않음).
  · 방송이 '꺼짐 → 켜짐' 으로 바뀐 순간에만  https://dk-signal.vercel.app/api/check?only=live  를 1회 호출.
  · 평소에는 우리 서버(Upstash)를 건드리지 않습니다 → 사용량 사실상 0.
  · 같은 순간에 1분 크론·PC 감시가 같이 잡아도 서버의 SET NX 자물쇠가 중복 발송을 막습니다.

환경변수
  DK_CHECK_TOKEN        (필수) Vercel CHECK_SECRET 값 — 없으면 안내만 남기고 exit 0 (실패 메일 없음)
  DK_API_BASE           기본 https://dk-signal.vercel.app
  DK_INTERVAL_SEC       기본 12
  DK_CONFIRM_WAIT_SEC   기본 1.5   (켜짐 감지 뒤 한 번 더 확인해 깜빡임을 거름)
  DK_SOOP_BASE          기본 https://chapi.sooplive.co.kr/api/
  DK_MINUTES            기본 350    (한 번 실행에서 감시할 시간)

  python3 tools/live_watch.py --minutes 350
  python3 tools/live_watch.py --once      지금 한 번만 확인하고 상태 출력
"""
import json
import os
import re
import ssl
import sys
import threading
import time
import traceback
import http.client
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from urllib.parse import quote

PLAYERS = [
    {"key": "doran", "nameKo": "도란", "soop": "choi15778"},
    {"key": "kanavi", "nameKo": "카나비", "soop": "kanavi27"},
    {"key": "showmaker", "nameKo": "쇼메이커", "soop": "showmakerr"},
    {"key": "smash", "nameKo": "스매쉬", "soop": "tlsrmawo"},
    {"key": "delight", "nameKo": "딜라이트", "soop": "nieh14"},
]

BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
TIMEOUT = 6.0
SOOP_BASE = (os.environ.get("DK_SOOP_BASE") or "https://chapi.sooplive.co.kr/api/").rstrip("/") + "/"


def log(message):
    print("[%s] %s" % (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), mask(message)), flush=True)


def mask(text):
    """로그에 토큰이 남지 않게 가립니다."""
    return re.sub(r"(token=)[^&\s]+", r"\1***", str(text or ""))


class HTTPError(IOError):
    def __init__(self, status, body=""):
        IOError.__init__(self, "HTTP %s" % status)
        self.status = int(status or 0)
        self.body = (body or "")[:300]


class KeepAlive(object):
    """같은 호스트 연결을 재사용합니다(12초마다 TLS 를 새로 잡지 않게).

    5인을 **동시에** 조회하므로 연결 보관함은 스레드마다 따로 둡니다.
    (하나를 같이 쓰면 두 스레드가 같은 소켓에 요청을 섞어 보내 엉뚱한 응답을 받습니다.)
    """

    def __init__(self):
        self._local = threading.local()

    @property
    def conns(self):
        d = getattr(self._local, "conns", None)
        if d is None:
            d = {}
            self._local.conns = d
        return d

    def get(self, url, headers=None):
        m = re.match(r"(https?)://([^/]+)(/.*)?$", url)
        if not m:
            raise ValueError("http(s) URL 만 지원합니다: %s" % url)
        scheme, host, path = m.group(1), m.group(2), (m.group(3) or "/")
        hdrs = {"User-Agent": BROWSER_UA, "Accept": "application/json", "Connection": "keep-alive"}
        if headers:
            hdrs.update(headers)
        last = None
        for attempt in (1, 2):
            ckey = scheme + "://" + host
            try:
                conn = self.conns.get(ckey)
                if conn is None:
                    conn = (http.client.HTTPSConnection(host, timeout=TIMEOUT, context=ssl.create_default_context())
                            if scheme == "https" else http.client.HTTPConnection(host, timeout=TIMEOUT))
                    self.conns[ckey] = conn
                conn.request("GET", path, headers=hdrs)
                resp = conn.getresponse()
                body = resp.read()
                if resp.status != 200:
                    raise HTTPError(resp.status, body.decode("utf-8", "replace"))
                try:
                    return json.loads(body.decode("utf-8", "replace"))
                except Exception:
                    raise IOError("JSON 아님")
            except Exception as e:
                last = e
                try:
                    self.conns.pop(ckey, None).close()
                except Exception:
                    self.conns.pop(ckey, None)
                if attempt == 1:
                    time.sleep(0.3)
        raise last


# --------------------------------------------------------------------------- 숲(SOOP)만 봅니다
def probe_player(http, player):
    """(상태, 플랫폼, 제목) — 'live' | 'off' | 'unknown'"""
    soop = str(player.get("soop") or "").strip()
    if not soop:
        return "unknown", None, "SOOP ID 없음"
    try:
        data = http.get(SOOP_BASE + quote(soop) + "/station", {"Referer": "https://www.sooplive.co.kr/"})
    except Exception as e:
        return "unknown", None, ("soop:%s" % e)[:120]
    broad = (data or {}).get("broad")
    if broad:
        return "live", "SOOP", broad.get("broad_title") or ""
    return "off", None, ""


def probe_all(http, players):
    out = {}
    if not players:
        return out
    with ThreadPoolExecutor(max_workers=min(5, len(players))) as pool:
        futures = [(p, pool.submit(probe_player, http, p)) for p in players]
        for p, fut in futures:
            try:
                st, platform, detail = fut.result(timeout=TIMEOUT * 3)
            except Exception as e:
                st, platform, detail = "unknown", None, str(e)[:120]
            out[p["key"]] = {"state": st, "platform": platform, "detail": detail}
    return out


def describe_status(status, players):
    parts = []
    for p in players:
        row = status.get(p["key"]) or {}
        st = row.get("state")
        name = p.get("nameKo") or p["key"]
        if st == "live":
            parts.append("%s ON(%s)" % (name, row.get("platform") or "-"))
        elif st == "off":
            parts.append("%s OFF" % name)
        else:
            parts.append("%s ?" % name)
    return " · ".join(parts)


# --------------------------------------------------------------------------- 서버 알림
def trigger(http, cfg, players, log):
    url = "%s/api/check?only=live" % cfg["api_base"]
    t0 = time.time()
    headers = {"Authorization": "Bearer " + cfg["check_token"]}
    try:
        data = http.get(url, headers)
    except HTTPError as e:
        if e.status in (401, 403):
            log("[!] 토큰이 맞지 않습니다(HTTP %s). 저장소 Secret CHECK_SECRET 값을 다시 확인해 주세요." % e.status)
            return False
        log("[!] 서버 오류 HTTP %s — 10초 뒤 한 번 더 시도합니다" % e.status)
        time.sleep(10)
        try:
            data = http.get(url, headers)
        except Exception as e2:
            log("[!] 두 번째도 실패: %s (다음 순간에 다시 시도)" % e2)
            return False
    except Exception as e:
        log("[!] 서버 호출 실패(%s) — 10초 뒤 한 번 더 시도합니다" % e)
        time.sleep(10)
        try:
            data = http.get(url, headers)
        except Exception as e2:
            log("[!] 서버 호출 두 번째도 실패: %s (다음 순간에 다시 시도)" % e2)
            return False
    took = int((time.time() - t0) * 1000)
    if isinstance(data, dict) and data.get("ok") is False:
        log("[!] 서버 응답 오류: %s" % str(data.get("error") or data)[:160])
        return False
    pushes = ((data or {}).get("live") or {}).get("pushes") or []
    locked = ((data or {}).get("live") or {}).get("locked") or []
    if pushes:
        for p in pushes:
            name = next((x.get("nameKo") or x["key"] for x in players if x["key"] == p.get("player")), p.get("player"))
            log("[알림 발송] %s · %s · 기기 %s대 · 성공 %s · %dms" % (
                name, p.get("platform") or "-", p.get("targets"), p.get("sent"), took))
    elif locked:
        log("[확인] 다른 감시(크론·PC)가 먼저 잡아 보냈습니다 — 중복 발송 없음(%s) · %dms" % (",".join(locked), took))
    else:
        log("[확인] 새 알림 없음 — 서버가 이미 처리했거나 30분 쿨다운 · %dms" % took)
    return True


# --------------------------------------------------------------------------- 실행
def run(cfg, once=False, minutes=350):
    players = cfg["players"]
    http = KeepAlive()
    interval = cfg["interval_sec"]
    confirm_wait = cfg["confirm_wait_sec"]

    status = probe_all(http, players)
    if once:
        log("지금 방송 상태 → " + describe_status(status, players))
        live = [p["key"] for p in players if status[p["key"]]["state"] == "live"]
        log("방송 중: %s" % (", ".join(live) if live else "없음"))
        return 0

    known = {}
    for p in players:
        st = status[p["key"]]["state"]
        known[p["key"]] = True if st == "live" else (False if st == "off" else None)
    log("[시작] 숲(SOOP)만 · %d초마다 확인 · 처음 상태 → %s" % (interval, describe_status(status, players)))
    log("       방송이 꺼짐→켜짐으로 바뀌는 순간에만 서버에 알립니다 (평상시 서버 호출 없음)")

    started = time.time()
    last_beat = time.time()
    last_tick = time.time()
    fails = 0
    while True:
        if minutes and (time.time() - started) >= minutes * 60:
            log("[종료] %g분 감시를 마칩니다 (다음 예약 실행이 이어받습니다)" % minutes)
            return 0
        wait = interval - (time.time() - last_tick)
        if wait > 0:
            time.sleep(wait)
        last_tick = time.time()
        try:
            status = probe_all(http, players)
            fails = 0
        except Exception as e:
            fails += 1
            log("[!] 조회 실패(%d회): %s" % (fails, e))
            time.sleep(min(60, interval * fails))
            continue

        starts = []
        for p in players:
            key = p["key"]
            st = (status.get(key) or {}).get("state")
            if st == "live":
                if known.get(key) is not True:
                    starts.append(key)
                known[key] = True
            elif st == "off":
                if known.get(key) is True:
                    log("[끔] %s 방송 종료" % (p.get("nameKo") or key))
                known[key] = False
            # 'unknown' 은 직전 상태를 그대로 둡니다(잠깐의 오류로 잘못 알리지 않게)

        if starts:
            names = ", ".join(next((p.get("nameKo") or p["key"]) for p in players if p["key"] == k) for k in starts)
            log("[켜짐] %s 방송 시작 감지" % names)
            if confirm_wait:
                time.sleep(confirm_wait)
                recheck = probe_all(http, [p for p in players if p["key"] in starts])
                still = [k for k in starts if (recheck.get(k) or {}).get("state") == "live"]
                if not still:
                    log("[무시] 확인 중 꺼져서 알리지 않습니다: %s" % ", ".join(starts))
                    for k in starts:
                        if (recheck.get(k) or {}).get("state") == "off":
                            known[k] = False
                    starts = still
            if starts:
                trigger(http, cfg, players, log)

        if time.time() - last_beat >= 30 * 60:
            last_beat = time.time()
            on = [p.get("nameKo") or p["key"] for p in players if known.get(p["key"])]
            log("[감시 중] 켜짐: %s · 나머지 대기" % (", ".join(on) if on else "없음"))


def main(argv):
    once = "--once" in argv
    minutes = float(os.environ.get("DK_MINUTES") or 350)
    for i, a in enumerate(argv):
        if a == "--minutes" and i + 1 < len(argv):
            try:
                minutes = float(argv[i + 1])
            except Exception:
                pass
    token = str(os.environ.get("DK_CHECK_TOKEN") or "").strip()
    if not token and not once:
        # ★ 저장소 Secret(CHECK_SECRET)이 아직 없을 때 — 실패 메일이 가지 않게 안내만 남기고 정상 종료합니다.
        log("[안내] CHECK_SECRET 이 아직 설정되지 않았습니다.")
        log("        저장소 → Settings → Secrets and variables → Actions → New repository secret")
        log("        Name: CHECK_SECRET  /  Secret: Vercel 의 CHECK_SECRET 값")
        log("        Secret 을 넣은 뒤 Actions 탭에서 Run workflow 를 누르면 감시가 켜집니다.")
        log("[종료] 이번 실행은 건너뜁니다(실패 아님).")
        print("::notice title=CHECK_SECRET 없음::저장소 Secret 에 CHECK_SECRET 을 추가하면 라방 즉시 감시가 켜집니다.")
        return 0
    try:
        interval = max(5, int(os.environ.get("DK_INTERVAL_SEC") or 12))
    except Exception:
        interval = 12
    try:
        confirm_wait = max(0.0, float(os.environ.get("DK_CONFIRM_WAIT_SEC") if os.environ.get("DK_CONFIRM_WAIT_SEC") is not None else 1.5))
    except Exception:
        confirm_wait = 1.5
    cfg = {
        "api_base": str(os.environ.get("DK_API_BASE") or "https://dk-signal.vercel.app").rstrip("/"),
        "check_token": token,
        "interval_sec": interval,
        "confirm_wait_sec": confirm_wait,
        "players": PLAYERS,
    }
    log("== 숲(SOOP) 라방 즉시 감시 · 서버 %s · 토큰 %s ==" % (cfg["api_base"], "설정됨" if token else "없음"))
    return run(cfg, once=once, minutes=minutes)


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("[종료] Ctrl+C — 감시를 멈춥니다", flush=True)
        sys.exit(0)
    except Exception:
        print("[X] 예상치 못한 오류:\n" + traceback.format_exc(), flush=True)
        sys.exit(9)
