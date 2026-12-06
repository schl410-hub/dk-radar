"""딮기 시그널 v3.40.0 라이브 검증 — 배포된 앱 + 실제 /api/solo

    python3 tools/verify_v340_live.py

- /api/solo: 쇼메이커 통합 목록에 DK ShowMaker#KR1 판테온(23:07)과 MIDKING#asd 노틸러스(10.16.)가 함께,
  ts 내림차순 · acct PUUID 귀속 · 계정별 count 합계 = 목록 길이 · KR 만
- 브라우저: 390/1280 × ko/en/ja — 계정 필터 칩(대표/추가) · 칩 전환 · 가로 넘침 0 · 콘솔 오류 0
"""
import asyncio, json, os, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

BASE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
TMP = "/workspace/scratch/v340"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def get_json(path):
    req = urllib.request.Request(BASE + path, headers={"Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read())


STATE = """() => {
  const chips = Array.from(document.querySelectorAll('#soloAcctRow .acct-chip'));
  const items = Array.from(document.querySelectorAll('#soloList .si-item'));
  const card = document.querySelector('#soloInlineCard');
  return {
    chips: chips.map(c => ({ text: c.innerText.replace(/\\n/g, ' ').trim(), on: c.classList.contains('is-on'),
                             acct: c.getAttribute('data-acct-filter') })),
    items: items.map(i => {
      const tag = i.querySelector('.acct-tag');
      const rel = i.querySelector('.si-rel');
      const l2 = i.querySelector('.si-l2');
      return { champ: (i.querySelector('.si-l1 b') || {}).innerText || '',
               acct: tag ? tag.innerText.replace(/\\n/g, ' ').trim() : '',
               rel: rel ? rel.innerText : '', when: l2 ? l2.innerText : '',
               ts: 0 };
    }),
    scope: (document.querySelector('#soloScope') || {}).innerText || '',
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cardW: card ? Math.round(card.getBoundingClientRect().width) : 0,
    sw: navigator.serviceWorker && navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : ''
  };
}"""


async def dismiss(pg):
    for _ in range(12):
        hit = await pg.evaluate("""() => {
          const mod = Array.from(document.querySelectorAll('.lg-modal')).find(m => !m.hidden && m.getBoundingClientRect().width > 0);
          if (!mod) return '';
          const btn = mod.querySelector('.vp-hide, .vp-done, .lg-close');
          if (btn) { btn.click(); return mod.id; }
          mod.hidden = true; return mod.id;
        }""")
        if not hit:
            break
        await pg.wait_for_timeout(350)


async def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)

    # ── 1. API ────────────────────────────────────────────
    d = get_json("/api/solo?refresh=1")
    json.dump(d, open(TMP + "/live-final.json", "w"), ensure_ascii=False)
    sm = next((p for p in d.get("players", []) if p["key"] == "showmaker"), {})
    rows = sm.get("matches") or []
    accts = sm.get("accounts") or []
    ck("API v3.40 통합 응답", d.get("source") == "riot" and d.get("status") in ("live", "partial") and len(rows) > 0,
       (d.get("source"), d.get("status"), len(rows)))
    ck("API 쇼메이커 대표 = DK ShowMaker#KR1", sm.get("riotId") == "DK ShowMaker#KR1" and sm.get("acct", {}).get("riotId") == "DK ShowMaker#KR1",
       (sm.get("riotId"), sm.get("acct")))
    pan = [m for m in rows if m.get("champ") == "Pantheon" and m.get("t") == "23:07"]
    ck("API 판테온 23:07 = DK ShowMaker#KR1", bool(pan) and pan[0]["acct"]["riotId"] == "DK ShowMaker#KR1", pan[:1])
    nau = [m for m in rows if m.get("champ") == "Nautilus" and m.get("d") == "10.16."]
    ck("API 노틸러스 10.16. = MIDKING#asd", bool(nau) and nau[0]["acct"]["riotId"] == "MIDKING#asd", nau[:1])
    ck("API ts 내림차순", all(rows[i - 1].get("ts", 0) >= rows[i].get("ts", 0) for i in range(1, len(rows))),
       [r.get("d", "") + " " + r.get("t", "") for r in rows[:4]])
    ck("API 중복 matchId 없음", len(set(r["matchId"] for r in rows)) == len(rows), len(rows))
    ck("API 계정 count 합계 = 목록 길이", sum(a.get("count", 0) for a in accts) == len(rows),
       [(a["riotId"], a["count"]) for a in accts])
    ck("API KR 만(해외 계정 count 0)", all(a["count"] == 0 for a in accts if a.get("region") != "KR"),
       [(a["riotId"], a["region"], a["count"]) for a in accts])
    cfg = get_json("/api/config")
    ck("API config version 3.40.0", cfg.get("version") == "3.40.0", cfg.get("version"))

    # ── 2. 브라우저 ────────────────────────
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ["ko", "en", "ja"]:
            for w, h in [(390, 844), (1280, 900)]:
                ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, locale="ko-KR",
                                          service_workers="block")
                await ctx.add_init_script("""try {
                  localStorage.setItem('dk.signal.lang', '%s');
                  localStorage.setItem('dk.signal.mypick', 'showmaker');
                  const d = new Date();
                  const y = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
                  localStorage.setItem('dk.signal.supPop.hide.showmaker-9th', y);
                  localStorage.setItem('dk.signal.supPop.hide.smash-2nd', y);
                  localStorage.setItem('dk.signal.votePop.hide', y);
                } catch (e) {}""" % lang)
                pg = await ctx.new_page()
                errs = []
                pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto(BASE + "/?v=340live", wait_until="load")
                await pg.wait_for_timeout(2200)
                await dismiss(pg)
                await pg.click('[data-tab="solo"]')
                await pg.wait_for_timeout(1200)
                await dismiss(pg)
                await pg.wait_for_selector('#soloList .si-item', timeout=15000)
                st = await pg.evaluate(STATE)
                tag = "%s-%s" % (lang, w)
                texts = [c["text"] for c in st["chips"]]
                ck("[%s] 계정 칩(전체 + 대표/추가)" % tag,
                   len(st["chips"]) >= 2 and any(c["acct"] == "DK ShowMaker#KR1" for c in st["chips"]) and
                   any(c["acct"] == "MIDKING#asd" for c in st["chips"]), texts)
                ck("[%s] 해외 계정 칩 없음" % tag, not any("Sonny" in t for t in texts), texts)
                ck("[%s] 대표 칩에 경기 수" % tag, any("DK ShowMaker" in t and any(ch.isdigit() for ch in t) for t in texts), texts)
                ck("[%s] 안내문 KR 통합" % tag, "KR" in st["scope"] and "NA" not in st["scope"], st["scope"])
                ck("[%s] 경기 행 10 ±" % tag, 8 <= len(st["items"]) <= 10, len(st["items"]))
                ck("[%s] 모든 행 계정 배지·상대시간" % tag, all(i["acct"] and i["rel"] for i in st["items"]),
                   [i["acct"] for i in st["items"][:2]])
                ck("[%s] 가로 넘침 0" % tag, st["over"] == 0, st["over"])
                if w == 390:
                    await pg.evaluate("document.querySelector('#soloAcctRow').scrollIntoView({block:'start'})")
                    await pg.wait_for_timeout(300)
                    await pg.screenshot(path=OUT + "/v340-live-%s.png" % tag)
                else:
                    el = await pg.query_selector('#soloInlineCard')
                    await el.screenshot(path=OUT + "/v340-live-%s.png" % tag)
                # 칩 전환: MIDKING (추가)
                await pg.click('#soloAcctRow .acct-chip[data-acct-filter="MIDKING#asd"]')
                await pg.wait_for_timeout(600)
                st2 = await pg.evaluate(STATE)
                ck("[%s] 추가 계정 칩 전환" % tag, len(st2["items"]) >= 1 and all("MIDKING" in i["acct"] for i in st2["items"]),
                   [(i["acct"], i["champ"]) for i in st2["items"]])
                if lang == "ko" and w == 390:
                    await pg.screenshot(path=OUT + "/v340-live-ko-390-filtered.png")
                ck("[%s] 콘솔 오류 0" % tag, len(errs) == 0, errs[:3])
                await ctx.close()
        await b.close()

    print("\n== v3.40 live verify == %d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
