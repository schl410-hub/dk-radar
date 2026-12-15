#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.9 🎬 영상 › 리플레이 안내 문구 2종 — 10개국어 렌더링 · 넘침 검증 (로컬)

  LD_LIBRARY_PATH=/workspace/.pwlibs/root/usr/lib/x86_64-linux-gnu \\
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_replay_copy_v3679.py

검사
 ① i18n.js 에 새 문구 20개(10개국어 × 2키)가 정확히 1번씩 들어 있다
 ② index.html 폴백 문구도 새 한국어와 같다
 ③ 10개국어 × 리플레이 탭: 상단 안내(video.replaySub)가 그 언어 문구 그대로 뜬다
 ④ 10개국어 × 리플레이 0건: 빈 안내(video.replayEmpty)가 그 언어 문구 그대로 뜬다
 ⑤ 390px 에서 가로 넘침·잘림 없음 (문구 높이 ≤ 5줄)
결과: downloads/dk-signal/v3679/*.png · check-local.json
"""
import asyncio
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.request

from playwright.async_api import async_playwright

ROOT = pathlib.Path("/workspace/work/dk-radar")
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3679")
NODE = "/workspace/.node/bin/node"
PORT = 8799
BASE = "http://127.0.0.1:%d" % PORT

LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

SUB = {
 "ko": "12월 9일(26.24) 패치 이후 5인 솔로랭크부터 순차로 올라오고 있어요. 누르면 앱 안에서 바로 재생되고, 새 경기가 열리면 자동으로 추가돼요.",
 "en": "Replays of all five players' solo queue games since the Dec 9 patch (26.24) are being added in order. Tap one to watch it right here in the app; new games are added automatically.",
 "ja": "12月9日（26.24）パッチ以降の5選手のソロランクリプレイを順次公開中です。タップするとアプリ内ですぐ再生され、新しい試合は自動で追加されます。",
 "zh": "12月9日（26.24）版本更新后，5位选手的单排回放正在陆续上传。点击即可在应用内直接播放，有新对局时会自动添加。",
 "tw": "12月9日（26.24）版本更新後，5位選手的單排回放正陸續上傳。點一下即可在應用程式內直接播放，有新對局時會自動加入。",
 "vi": "Video xem lại đấu đơn của 5 tuyển thủ đang được đăng dần lên, bắt đầu từ bản cập nhật ngày 9/12 (26.24). Nhấn để xem ngay trong ứng dụng; trận mới sẽ tự động được thêm vào.",
 "es": "Las repeticiones de soloQ de los cinco jugadores van subiendo poco a poco, empezando por las partidas desde el parche del 9 de diciembre (26.24). Toca una para verla aquí en la app; las partidas nuevas se añaden automáticamente.",
 "pt": "Os replays de soloQ dos cinco jogadores estão subindo aos poucos, começando pelas partidas a partir do patch de 9 de dezembro (26.24). Toque para assistir aqui no app; partidas novas entram automaticamente.",
 "th": "ทยอยอัปโหลดรีเพลย์โซโลคิวของทั้ง 5 คน โดยเริ่มจากแมตช์ตั้งแต่แพตช์ 9 ธ.ค. (26.24) เป็นต้นไป แตะเพื่อเล่นในแอปได้ทันที แมตช์ใหม่จะเพิ่มให้อัตโนมัติ",
 "id": "Replay solo queue kelima pemain diunggah bertahap, mulai dari pertandingan setelah patch 9 Desember (26.24). Ketuk untuk memutar langsung di aplikasi; pertandingan baru ditambahkan otomatis.",
}

EMPTY = {
 "ko": "12월 9일(26.24) 패치 이후 경기부터 올라와요. 선수가 새로 솔랭을 돌리면 여기에 바로 추가됩니다.",
 "en": "Only games played after the Dec 9 patch (26.24) are uploaded. As soon as a player plays a new solo queue game, it is added here.",
 "ja": "12月9日（26.24）パッチ以降の試合からアップされます。選手が新しくソロランクを回すと、ここにすぐ追加されます。",
 "zh": "从12月9日（26.24）版本更新后的对局开始上传。选手打了新的单排，就会立刻加到这里。",
 "tw": "從12月9日（26.24）版本更新後的對局開始上傳。選手打了新的單排，就會立刻加到這裡。",
 "vi": "Các trận từ sau bản cập nhật ngày 9/12 (26.24) sẽ được đăng lên. Ngay khi tuyển thủ đánh một trận đấu đơn mới, trận đó sẽ được thêm vào đây.",
 "es": "Aquí aparecen las repeticiones de las partidas jugadas desde el parche del 9 de diciembre (26.24). En cuanto un jugador juegue una partida nueva de soloQ, se añadirá al instante.",
 "pt": "Só entram replays de partidas a partir do patch de 9 de dezembro (26.24). Assim que um jogador jogar uma nova partida de soloQ, o replay aparece aqui.",
 "th": "เริ่มมีรีเพลย์ตั้งแต่แมตช์หลังแพตช์ 9 ธ.ค. (26.24) พอผู้เล่นลงโซโลคิวใหม่ ระบบจะเพิ่มที่นี่ทันที",
 "id": "Replay dimulai dari pertandingan setelah patch 9 Desember (26.24). Begitu pemain memainkan pertandingan solo queue baru, replay-nya langsung ditambahkan di sini.",
}

passed = 0
failed = []


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:200]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:300]) if detail else ""))


def static_checks():
    src = (ROOT / "i18n.js").read_text(encoding="utf-8")
    ok = True
    for lang in LANGS:
        for d in (SUB, EMPTY):
            n = src.count(d[lang])
            if n != 1:
                ok = False
                print("   dup/missing %s :: %s (%d)" % (lang, d[lang][:40], n))
    check("① i18n.js 새 문구 20개 × 정확히 1회", ok)
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check("② index.html 리플레이 상단 폴백 = 새 한국어", SUB["ko"] in html)
    check("② index.html 리플레이 빈 안내 폴백 = 새 한국어", EMPTY["ko"] in html)


SEED = """
(o) => {
  try {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    localStorage.setItem('dk.signal.votePop.hide', today);
    localStorage.setItem('dk.signal.update.hideUntil', '0');
    localStorage.setItem('dk.signal.update.seen', '3.67.9');
    localStorage.setItem('dk.signal.entryPop.closed', '1');
    localStorage.setItem('dk.signal.lang', o.lang);
    localStorage.setItem('dk.signal.videoView', 'replay');
  } catch (e) {}
}
"""

DISMISS = """
() => {
  ['supPop','votePop','upPop','entryPop'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
}
"""

MEASURE = """
() => {
  const sub = document.querySelector('[data-i18n="video.replaySub"]');
  const empty = document.getElementById('rpEmpty');
  const pane = document.getElementById('videoPaneReplay');
  let lines = 0;
  if (sub) {
    const r = document.createRange();
    r.selectNodeContents(sub);
    lines = r.getClientRects().length;
  }
  return {
    subText: sub ? sub.innerText.replace(/\\s+/g, ' ').trim() : '',
    subVisible: !!sub && sub.offsetParent !== null && sub.getBoundingClientRect().height > 0,
    subH: sub ? Math.round(sub.getBoundingClientRect().height) : 0,
    lines: lines,
    emptyHidden: !!empty && empty.hidden,
    emptyText: empty ? empty.innerText.replace(/\\s+/g, ' ').trim() : '',
    docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    paneOverflow: pane ? pane.scrollWidth - pane.clientWidth : 0
  };
}
"""


async def empty_route(route):
    if "replays=1" in route.request.url:
        await route.fulfill(status=200, headers={"content-type": "application/json; charset=utf-8"},
                            body=json.dumps({"ok": True, "count": 0, "replays": {}}))
        return
    resp = await route.fetch()
    await route.fulfill(response=resp)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    static_checks()

    env = dict(os.environ)
    env.update({"PORT": str(PORT), "DK_FIXTURE": "none", "DK_ALLOW_MEMORY_STORE": "1"})
    srv = subprocess.Popen([NODE, "tools/dev_server.js"], cwd=str(ROOT), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    report = {}
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(BASE + "/api/config", timeout=2).read()
                break
            except Exception:
                time.sleep(0.25)

        async with async_playwright() as p:
            b = await p.chromium.launch(args=["--disable-dev-shm-usage", "--disable-gpu"])

            # ---------- 10개국어: 빈 리플레이 → 빈 안내 ----------
            for lang in LANGS:
                ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                          locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
                await ctx.route("**/api/solo*", empty_route)
                page = await ctx.new_page()
                await page.goto(BASE + "/", wait_until="load")
                await page.evaluate(SEED, {"lang": lang})
                await page.reload(wait_until="load")
                await page.wait_for_timeout(1200)
                for _ in range(3):
                    await page.evaluate(DISMISS)
                    await page.wait_for_timeout(150)
                await page.click('.tab[data-tab="video"]', force=True)
                await page.wait_for_timeout(1000)
                for _ in range(3):
                    await page.evaluate(DISMISS)
                    await page.wait_for_timeout(150)
                m = await page.evaluate(MEASURE)
                report[lang + "_empty"] = m
                check("④ %s 빈 안내 문구 일치" % lang, m["emptyText"] == EMPTY[lang], m["emptyText"])
                check("④ %s 빈 안내 보임" % lang, not m["emptyHidden"], m["emptyHidden"])
                check("④ %s 상단 안내 문구 일치" % lang, m["subText"] == SUB[lang], m["subText"][:90])
                check("④ %s 390px 가로 넘침 없음" % lang, m["docOverflow"] <= 0 and m["paneOverflow"] <= 0,
                      {"doc": m["docOverflow"], "pane": m["paneOverflow"]})
                check("④ %s 상단 안내 5줄 이하(%s줄)" % (lang, m["lines"]), 0 < m["lines"] <= 5, m["subH"])
                if lang in ("ko", "en", "vi", "th"):
                    await page.screenshot(path=str(OUT / ("local-replay-empty-%s.png" % lang)))
                await ctx.close()

            # ---------- PC 1440 ----------
            ctx = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1,
                                      locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
            await ctx.route("**/api/solo*", empty_route)
            page = await ctx.new_page()
            await page.goto(BASE + "/", wait_until="load")
            await page.evaluate(SEED, {"lang": "ko"})
            await page.reload(wait_until="load")
            await page.wait_for_timeout(1200)
            for _ in range(3):
                await page.evaluate(DISMISS)
                await page.wait_for_timeout(150)
            await page.click('.tab[data-tab="video"]', force=True)
            await page.wait_for_timeout(1000)
            for _ in range(3):
                await page.evaluate(DISMISS)
                await page.wait_for_timeout(150)
            m = await page.evaluate(MEASURE)
            report["pc_ko_empty"] = m
            check("⑤ PC(1440) 한국어 상단 안내 일치", m["subText"] == SUB["ko"], m["subText"][:90])
            check("⑤ PC(1440) 가로 넘침 없음", m["docOverflow"] <= 0, m["docOverflow"])
            await page.screenshot(path=str(OUT / "local-replay-empty-pc-ko.png"))
            await ctx.close()

            await b.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()

    (OUT / "check-local.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n== v3.67.9 replay-copy check == %d passed, %d failed" % (passed, len(failed)))
    if failed:
        print("failed: " + " | ".join(failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
