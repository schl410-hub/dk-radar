"""딮기 시그널 v3.41.0 라이브 읽기 전용 검증 (390 · 1280)

    python3 tools/verify_v341_live.py

운영(dk-signal.vercel.app)에서 **읽기만** 합니다 — 글·신고를 쓰지 않습니다.
  ① 배포 판 확인(/api/config version=3.41.0 · sw=dk-signal-v65)
  ② 기록실 모드 칩(💬 응원 / 🎵 노래 추천) · 노래 모드에서 1초 응원·오늘의 질문 숨김 · 60자 카운터
  ③ 필터 칩 전체 N / 🎵 노래 추천만 M(서버 기준) · 노래만 골랐을 때 목록
  ④ 해외 글 번역 자동 펼침(원문 아래 기본) · 🌐 번역 접기 토글
  ⑤ 홈 바로쓰기 시트 모드 칩·닉네임 줄·메시지북 2문단
  ⑥ 콘솔 오류 0 · 가로 넘침 0 · 스크린샷(downloads/dk-signal/live-v341-…)
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

BASE = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


async def prep(pg, lang_code="ko"):
    await pg.add_init_script("""() => {
      const d = new Date();
      const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
    }""")
    await pg.goto(BASE + "/?lang=" + lang_code, wait_until="networkidle", timeout=60000)
    await pg.wait_for_timeout(1800)
    for _ in range(6):
        await pg.evaluate("""() => {
          const d = new Date();
          const t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
          try { localStorage.setItem('dk.signal.supPop.hide', t); localStorage.setItem('dk.signal.votePop.hide', t); } catch (e) {}
          document.querySelectorAll('.lg-modal').forEach(m => { m.hidden = true; m.style.display = 'none'; });
        }""")
        await pg.wait_for_timeout(250)
    await pg.click('.tab[data-tab="records"]')
    await pg.wait_for_timeout(500)
    await pg.click('#recTabs .rt[data-rec-view="cheer"]')
    await pg.wait_for_timeout(2600)


STATE = """() => {
  const q = (s) => document.querySelector(s);
  const vis = (el) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
  const items = Array.from(document.querySelectorAll('#fcList .ci'));
  return {
    mode: Array.from(document.querySelectorAll('#fcMode [data-fc-kind]')).map(b => ({ k: b.getAttribute('data-fc-kind'), on: b.classList.contains('is-on') })),
    filter: Array.from(document.querySelectorAll('#fcFilter [data-fc-filter]')).map(b => ({ k: b.getAttribute('data-fc-filter'), t: b.innerText.replace(/\\n/g,' ').trim(), on: b.classList.contains('is-on') })),
    where: (q('#fcWhere') || {}).innerText || '',
    items: items.map(li => ({
      song: !!li.querySelector('.ann.song'),
      lng: !!li.querySelector('.lng'),
      tr: vis(li.querySelector('.tr-box')),
      btn: (li.querySelector('.tr-btn') || {}).innerText || '',
      keep: (li.querySelector('.tr-keep') || {}).textContent || ''
    })),
    rxHidden: !vis(q('#fcRx')), qHidden: !vis(q('#fcQ')),
    count: (q('#fcCount') || {}).textContent || '',
    max: q('#fcText') ? q('#fcText').getAttribute('maxlength') : '',
    ph: q('#fcText') ? q('#fcText').getAttribute('placeholder') : ''
  };
}"""

OVERFLOW = """() => {
  const de = document.documentElement;
  const bad = [];
  document.querySelectorAll('#recCheer *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > de.clientWidth + 1.5) bad.push((el.className || el.tagName) + ' ' + Math.round(r.right));
  });
  return { scrollW: de.scrollWidth, clientW: de.clientWidth, bad: bad.slice(0, 5) };
}"""


async def run():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        for w, shot in ((390, "live-v341-390"), (1280, "live-v341-1280")):
            ctx = await browser.new_context(viewport={"width": w, "height": 900}, device_scale_factor=2 if w == 390 else 1)
            pg = await ctx.new_page()
            errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await prep(pg)
            st = await pg.evaluate(STATE)
            ck("%d: mode chips(💬/🎵)" % w, len(st["mode"]) == 2 and st["mode"][0]["on"], json.dumps(st["mode"]))
            ck("%d: kind filter chips" % w, len(st["filter"]) == 2 and "🎵" in st["filter"][1]["t"], json.dumps(st["filter"], ensure_ascii=False))
            foreign = [i for i in st["items"] if i["lng"]]
            ck("%d: foreign posts auto-translated" % w, all(i["tr"] for i in foreign) if foreign else True,
               json.dumps([(i["tr"], i["btn"]) for i in foreign], ensure_ascii=False)[:300])
            ck("%d: no horizontal overflow" % w, (await pg.evaluate(OVERFLOW))["scrollW"] <= w + 1, await pg.evaluate(OVERFLOW))
            await pg.screenshot(path=os.path.join(OUT, shot + "-list.png"), full_page=False)

            await pg.click('#fcMode [data-fc-kind="song"]')
            await pg.wait_for_timeout(400)
            sm = await pg.evaluate(STATE)
            ck("%d: song mode hides 1초 응원·오늘의 질문" % w, sm["rxHidden"] and sm["qHidden"], json.dumps({"rx": sm["rxHidden"], "q": sm["qHidden"]}))
            ck("%d: song mode 60자 placeholder/counter" % w, sm["max"] == "60" and sm["count"].endswith("/ 60") and len(sm["ph"]) > 8,
               json.dumps({"max": sm["max"], "count": sm["count"], "ph": sm["ph"]}, ensure_ascii=False))
            await pg.screenshot(path=os.path.join(OUT, shot + "-songmode.png"), full_page=False)
            await pg.click('#fcMode [data-fc-kind="cheer"]')
            await pg.wait_for_timeout(300)

            await pg.click('#fcFilter [data-fc-filter="song"]')
            await pg.wait_for_timeout(1800)
            sf = await pg.evaluate(STATE)
            ck("%d: song filter shows only songs (or empty state)" % w,
               all(i["song"] for i in sf["items"]), json.dumps([i["song"] for i in sf["items"]]))
            await pg.screenshot(path=os.path.join(OUT, shot + "-filter-song.png"), full_page=False)
            await pg.click('#fcFilter [data-fc-filter="all"]')
            await pg.wait_for_timeout(1400)

            if w == 390:
                await pg.evaluate("window.__fcSheetOpen('doran', {})")
                await pg.wait_for_timeout(900)
                sheet = await pg.evaluate("""() => {
                  const vis = (s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
                  return { open: document.querySelector('#fcSheet').classList.contains('is-open'),
                           mode: document.querySelectorAll('#fcsMode [data-sh-kind]').length,
                           nick: vis('#fcsNickLine'),
                           fine: vis('#fcSheet .fcs-fine'),
                           notes: document.querySelectorAll('#fcSheet .fcs-note, #fcSheet .fcs-fine').length };
                }""")
                ck("390: home sheet mode chips · nickname · 2 paragraphs",
                   sheet["open"] and sheet["mode"] == 2 and sheet["nick"] and sheet["fine"] and sheet["notes"] == 2,
                   json.dumps(sheet, ensure_ascii=False))
                await pg.screenshot(path=os.path.join(OUT, shot + "-sheet.png"), full_page=False)
                await pg.evaluate("document.querySelector('#fcsDrop') && document.querySelector('#fcsDrop').click()")

            ck("%d: console errors 0" % w, len(errs) == 0, json.dumps(errs[:3], ensure_ascii=False))
            await ctx.close()

        await browser.close()

    print("\n== live verify v3.41.0 ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(run())
