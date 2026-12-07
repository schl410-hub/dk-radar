"""딮기 시그널 v3.47.0 — 지난 알림 개별 숨김(×) · 전체 비우기 · 복구 · 딥링크 URL 정리 E2E

    sh tools/with_dev.sh 8794 python3 tools/e2e_v347.py

검사
  ① 10개국어 × 360·390px — 헤더(#nfReadAll · #nfClearAll · #nfTitle · #nfClose) 겹침·넘침 0
  ② 항목 구조 — .nf-item 안에 중첩 버튼 0 · × 터치 영역 44×44 · 가로 스크롤 0
  ③ 숨김 → 토스트(되돌리기) → 되돌리기 / 연속 숨김 합산 / 새로고침 뒤에도 유지
  ④ 전체 비우기 → 빈 상태 + 「숨긴 알림 N건 다시 보기」 상시 노출 → 복구
  ⑤ 선수 필터가 걸리면 「현재 목록 비우기」로 범위 표기 · 그 선수만 숨김
  ⑥ 하루치를 다 숨기면 날짜 헤더도 사라짐 · 30일 지난(목록에 없는) id 자동 정리
  ⑦ localStorage 를 못 쓰는 브라우저에서도 메모리 폴백으로 이번 화면은 동작
  ⑧ 푸시 딥링크 ?tab=… ?player=… 적용 뒤 주소에서 정리 · 탭 전환하면 주소도 따라감
  ⑨ 10개국어 신규 키 존재 · 복수형(en 1건/2건) · 한글 누수·{n} 토큰 잔여 0 · 콘솔 에러 0
스크린샷: /workspace/downloads/dk-signal/v3470-notif-*.png
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("E2E_PORT", "8794")
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
NEW_KEYS = ['nf.hideAll', 'nf.hideShown', 'nf.hide', 'nf.hideAria', 'nf.hidNOne', 'nf.hidNMany',
            'nf.undo', 'nf.toastLocal', 'nf.restoreOne', 'nf.restoreMany', 'nf.restoredOne',
            'nf.restoredMany', 'nf.hint', 'nf.emptyHidden', 'nf.emptyHiddenSub']
PASS, FAIL = [], []
HANGUL = re.compile(r"[\uac00-\ud7a3]")

PRE = """
  try {
    var d = new Date();
    var t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    localStorage.setItem('dk.signal.votePop.hide', t);
    localStorage.setItem('dk.signal.supPop.hide', t);
    localStorage.setItem('dk.signal.lang', '%s');
  } catch (e) {}
"""

MEASURE = """() => {
  const out = {};
  const head = document.querySelector('#notifHub .nf-head');
  out.headOverflow = head ? head.scrollWidth - head.clientWidth : -1;
  const ids = ['nfReadAll', 'nfClearAll', 'nfClose'];
  const rects = [];
  const ttl = document.querySelector('#notifHub .nf-ht');
  if (ttl) rects.push(['title', ttl.getBoundingClientRect()]);
  ids.forEach(id => { const el = document.getElementById(id); if (el) rects.push([id, el.getBoundingClientRect()]); });
  out.overlaps = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i][1], b = rects[j][1];
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 1 && oy > 1) out.overlaps.push(rects[i][0] + '+' + rects[j][0]);
  }
  out.btnLines = ids.map(id => {
    const el = document.getElementById(id);
    if (!el) return id + ':none';
    const r = el.getBoundingClientRect();
    return id + ':' + Math.round(r.height) + 'x' + Math.round(r.width);
  });
  const label = document.getElementById('nfClearLabel');
  out.clearClip = label ? label.scrollWidth - label.clientWidth : -1;
  const list = document.getElementById('nfList');
  out.listOverflow = list ? list.scrollWidth - list.clientWidth : -1;
  out.itemOverflow = [...document.querySelectorAll('#nfList .nf-item')]
      .map(el => el.scrollWidth - el.clientWidth).filter(v => v > 1).length;
  out.nestedBtn = document.querySelectorAll('#nfList .nf-item button button, #nfList button button').length;
  const hide = document.querySelector('#nfList .nf-hide');
  out.hideBox = hide ? [Math.round(hide.getBoundingClientRect().width), Math.round(hide.getBoundingClientRect().height)] : null;
  const toast = document.getElementById('nfToast');
  out.toastOverflow = (toast && !toast.hidden) ? toast.scrollWidth - toast.clientWidth : 0;
  const rest = document.getElementById('nfRestore');
  out.restore = rest && !rest.hidden ? [Math.round(rest.getBoundingClientRect().height), rest.scrollWidth - rest.clientWidth] : null;
  out.items = document.querySelectorAll('#nfList .nf-item').length;
  out.days = document.querySelectorAll('#nfList .nf-day').length;
  out.text = (document.getElementById('notifHub') || {}).innerText || '';
  out.toastText = (toast && !toast.hidden) ? toast.innerText : '';
  out.emptyShown = !document.getElementById('nfEmpty').hidden;
  out.emptyText = document.getElementById('nfEmpty').innerText;
  out.hidden = JSON.parse(localStorage.getItem('dk.signal.notif.hidden') || '[]');
  return out;
}"""


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:260]) if detail else ""))


async def open_hub(pg):
    await pg.wait_for_selector('#notifBell', state='visible', timeout=15000)
    await pg.click('#notifBell')
    await pg.wait_for_timeout(500)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- ① ② ⑨ 10개국어 × 360·390 헤더·항목 폭 ----------
        for lang in LANGS:
            for w in (360, 390):
                ctx = await b.new_context(viewport={"width": w, "height": 844}, device_scale_factor=1,
                                          locale="ko-KR", service_workers="block")
                await ctx.add_init_script(PRE % lang)
                pg = await ctx.new_page()
                errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto(BASE + "/?lang=" + lang, wait_until="networkidle")
                await open_hub(pg)
                m = await pg.evaluate(MEASURE)
                ck("① 헤더 넘침 없음 %s/%d" % (lang, w), m["headOverflow"] <= 1, m["headOverflow"])
                ck("① 헤더 겹침 없음 %s/%d" % (lang, w), not m["overlaps"], m["overlaps"])
                ck("① 비우기 라벨 잘림 없음 %s/%d" % (lang, w), m["clearClip"] <= 1, m["clearClip"])
                ck("② 목록·항목 가로 넘침 없음 %s/%d" % (lang, w),
                   m["listOverflow"] <= 1 and m["itemOverflow"] == 0, [m["listOverflow"], m["itemOverflow"]])
                ck("② 중첩 버튼 없음 %s/%d" % (lang, w), m["nestedBtn"] == 0, m["nestedBtn"])
                ck("② × 터치 영역 44×44 %s/%d" % (lang, w),
                   bool(m["hideBox"]) and m["hideBox"][0] >= 44 and m["hideBox"][1] >= 44, m["hideBox"])
                if lang != 'ko':
                    bad = [ln for ln in m["text"].split("\n") if HANGUL.search(ln)]
                    ck("⑨ 한글 누수 없음 %s/%d" % (lang, w), not bad, bad[:3])
                    tok = re.findall(r"\{[a-zA-Z]+\}", m["text"])
                    ck("⑨ {n} 토큰 잔여 없음 %s/%d" % (lang, w), not tok, tok[:3])
                ck("⑨ 콘솔 에러 없음 %s/%d" % (lang, w), not errs, errs[:2])
                # 숨김 → 토스트 폭
                await pg.click('#nfList .nf-hide')
                await pg.wait_for_timeout(350)
                m2 = await pg.evaluate(MEASURE)
                ck("③ 숨김 1건 — 목록에서 빠짐 %s/%d" % (lang, w), m2["items"] == m["items"] - 1,
                   [m["items"], m2["items"]])
                ck("③ 토스트 넘침 없음 %s/%d" % (lang, w), m2["toastOverflow"] <= 1 and m2["toastText"],
                   [m2["toastOverflow"], m2["toastText"][:40]])
                ck("④ 다시 보기 노출·잘림 없음 %s/%d" % (lang, w),
                   bool(m2["restore"]) and m2["restore"][1] <= 1, m2["restore"])
                if lang != 'ko':
                    bad2 = [ln for ln in m2["toastText"].split("\n") if HANGUL.search(ln)]
                    ck("⑨ 토스트 한글 누수 없음 %s/%d" % (lang, w), not bad2, bad2[:2])
                if lang in ("ko", "en") and w == 390:
                    await pg.screenshot(path="%s/v3470-notif-%s-hidden.png" % (OUT, lang))
                await ctx.close()

        # ---------- ③ ④ ⑤ ⑥ ⑦ ko 390 상호작용 ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", service_workers="block")
        await ctx.add_init_script(PRE % 'ko')
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m2: errs.append(m2.text) if m2.type == "error" else None)
        await pg.goto(BASE + "/?lang=ko", wait_until="networkidle")
        await open_hub(pg)
        m = await pg.evaluate(MEASURE)
        total, days = m["items"], m["days"]
        ck("기준 목록 15건 · 날짜 헤더 2개 이상", total == 15 and days >= 2, [total, days])
        await pg.screenshot(path="%s/v3470-notif-ko-list.png" % OUT)

        # ③ 숨김 → 토스트 → 되돌리기
        await pg.click('#nfList .nf-hide')
        await pg.wait_for_timeout(300)
        m1 = await pg.evaluate(MEASURE)
        ck("③ 숨긴 id 가 기기에 저장됨", len(m1["hidden"]) == 1, m1["hidden"])
        ck("③ 토스트 문구 '1건을 숨겼어요'", "1건을 숨겼어요" in m1["toastText"], m1["toastText"])
        ck("③ 토스트에 '이 기기에서만'", "이 기기에서만" in m1["toastText"], m1["toastText"])
        await pg.screenshot(path="%s/v3470-notif-ko-toast.png" % OUT)
        await pg.click('#nfToastUndo')
        await pg.wait_for_timeout(300)
        m2 = await pg.evaluate(MEASURE)
        ck("③ 되돌리기 — 목록 복구", m2["items"] == total and not m2["hidden"], [m2["items"], m2["hidden"]])
        ck("③ 되돌리기 — 토스트 닫힘", not m2["toastText"], m2["toastText"][:20])

        # ③ 연속 숨김 합산
        await pg.click('#nfList .nf-hide')
        await pg.wait_for_timeout(200)
        await pg.click('#nfList .nf-hide')
        await pg.wait_for_timeout(300)
        m3 = await pg.evaluate(MEASURE)
        ck("③ 연속 숨김 2건 합산 토스트", "2건을 숨겼어요" in m3["toastText"], m3["toastText"])

        # ③ 새로고침 뒤에도 유지
        await pg.reload(wait_until="networkidle")
        await open_hub(pg)
        m4 = await pg.evaluate(MEASURE)
        ck("③ 새로고침 뒤에도 숨김 유지", m4["items"] == total - 2 and len(m4["hidden"]) == 2,
           [m4["items"], m4["hidden"]])

        # ④ 전체 비우기 → 빈 상태 + 다시 보기 → 복구
        await pg.click('#nfClearAll')
        await pg.wait_for_timeout(350)
        m5 = await pg.evaluate(MEASURE)
        ck("④ 전체 비우기 — 목록·날짜 헤더 0", m5["items"] == 0 and m5["days"] == 0, [m5["items"], m5["days"]])
        ck("④ 빈 상태 문구", m5["emptyShown"] and "표시할 지난 알림이 없어요" in m5["emptyText"], m5["emptyText"][:60])
        ck("④ 다시 보기 버튼 N건 표시", bool(m5["restore"]) and "15건" in m5["text"], m5["restore"])
        await pg.screenshot(path="%s/v3470-notif-ko-cleared.png" % OUT)
        await pg.click('#nfRestore')
        await pg.wait_for_timeout(350)
        m6 = await pg.evaluate(MEASURE)
        ck("④ 다시 보기 — 전부 복구", m6["items"] == total and not m6["hidden"], [m6["items"], m6["hidden"]])

        # ⑤ 선수 필터 — 범위 표기 + 그 선수만
        await pg.click('[data-nf-player="doran"]')
        await pg.wait_for_timeout(300)
        m7 = await pg.evaluate(MEASURE)
        ck("⑤ 필터 걸면 라벨 '현재 목록 비우기'", "현재 목록 비우기" in m7["text"], m7["clearClip"])
        await pg.click('#nfClearAll')
        await pg.wait_for_timeout(320)
        m8 = await pg.evaluate(MEASURE)
        ck("⑤ 그 선수 목록만 숨김(다른 선수는 남음)", len(m8["hidden"]) == 3 and m8["emptyShown"], [m8["hidden"], m8["emptyShown"]])
        await pg.click('[data-nf-player="all"]')
        await pg.wait_for_timeout(300)
        m9 = await pg.evaluate(MEASURE)
        ck("⑤ 전체로 돌아오면 나머지 12건", m9["items"] == total - 3, m9["items"])
        ck("⑤ 필터 없으면 라벨 '전체 비우기'", "전체 비우기" in m9["text"])

        # ⑥ 하루치 전부 숨기면 날짜 헤더도 사라짐
        day_btn = await pg.evaluate("""() => {
          const heads = [...document.querySelectorAll('#nfList .nf-day')];
          const last = heads[heads.length - 1];
          const ids = [];
          let n = last.nextElementSibling;
          while (n && !n.classList.contains('nf-day')) {
            const h = n.querySelector('.nf-hide'); if (h) ids.push(h.getAttribute('data-nf-hide'));
            n = n.nextElementSibling;
          }
          return ids;
        }""")
        for nid in day_btn:
            if await pg.locator('#nfList .nf-hide[data-nf-hide="%s"]' % nid).count():
                await pg.click('#nfList .nf-hide[data-nf-hide="%s"]' % nid)
                await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(300)
        m10 = await pg.evaluate(MEASURE)
        ck("⑥ 하루치 전부 숨기면 날짜 헤더도 사라짐", m10["days"] == days - 1, [m10["days"], len(day_btn)])

        # ⑥ 목록에 없는(30일 지난) 숨김 id 자동 정리
        await pg.evaluate("""() => {
          const h = JSON.parse(localStorage.getItem('dk.signal.notif.hidden') || '[]');
          h.push('gone-30d-day'); localStorage.setItem('dk.signal.notif.hidden', JSON.stringify(h));
        }""")
        await pg.reload(wait_until="networkidle")
        await open_hub(pg)
        m11 = await pg.evaluate(MEASURE)
        ck("⑥ 오래된 id 자동 정리", 'gone-30d-day' not in m11["hidden"], m11["hidden"])
        await ctx.close()

        # ---------- ⑦ localStorage 불가 → 메모리 폴백 ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", service_workers="block")
        await ctx.add_init_script(PRE % 'ko')
        await ctx.add_init_script("""
          try {
            Storage.prototype.setItem = function () { throw new Error('blocked'); };
          } catch (e) {}
        """)
        pg = await ctx.new_page()
        await pg.goto(BASE + "/?lang=ko", wait_until="networkidle")
        await open_hub(pg)
        before = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
        await pg.click('#nfList .nf-hide')
        await pg.wait_for_timeout(350)
        after = await pg.evaluate("() => document.querySelectorAll('#nfList .nf-item').length")
        restored = await pg.evaluate("() => !document.getElementById('nfRestore').hidden")
        ck("⑦ localStorage 불가 — 메모리 폴백으로 숨김 동작", after == before - 1, [before, after])
        ck("⑦ localStorage 불가 — 다시 보기 진입점도 뜸", restored)
        await ctx.close()

        # ---------- ⑧ 딥링크 URL 정리 ----------
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", service_workers="block")
        await ctx.add_init_script(PRE % 'ko')
        pg = await ctx.new_page()
        await pg.goto(BASE + "/?tab=solo&player=doran", wait_until="networkidle")
        await pg.wait_for_timeout(600)
        u = pg.url
        act = await pg.evaluate("() => document.querySelector('.tab.is-active').getAttribute('data-tab')")
        ck("⑧ 푸시 딥링크 적용 — 경기로그", act == "solo", act)
        ck("⑧ player 는 주소에서 정리", "player=" not in u, u)
        await pg.click('[data-tab="feed"]')
        await pg.wait_for_timeout(300)
        u2 = pg.url
        ck("⑧ 홈으로 가면 tab 제거", "tab=" not in u2, u2)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(600)
        act2 = await pg.evaluate("() => document.querySelector('.tab.is-active').getAttribute('data-tab')")
        ck("⑧ 새로고침해도 옛 알림 탭에 묶이지 않음", act2 == "feed", act2)
        await pg.goto(BASE + "/?tab=records&cheer=1", wait_until="networkidle")
        await pg.wait_for_timeout(600)
        act3 = await pg.evaluate("() => document.querySelector('.tab.is-active').getAttribute('data-tab')")
        ck("⑧ 옛 딥링크 ?tab=records&cheer=1 → 팬 응원", act3 == "cheer", act3)
        ck("⑧ cheer=1 정리", "cheer=" not in pg.url, pg.url)

        # ---------- ⑨ 복수형 · 키 존재 ----------
        plur = await pg.evaluate("""() => {
          const out = {};
          const saved = window.I18N.lang;
          ['en', 'es', 'pt', 'ko'].forEach(l => {
            window.I18N.setLang(l, { silent: true });
            out[l] = [window.I18N.t('nf.hidNOne', { n: 1 }), window.I18N.t('nf.hidNMany', { n: 2 })];
          });
          window.I18N.setLang(saved, { silent: true });
          return out;
        }""")
        ck("⑨ 영어 1건/여러 건 구분", plur['en'][0] == "1 alert hidden" and plur['en'][1] == "2 alerts hidden", plur['en'])
        ck("⑨ 스페인어 복수형", plur['es'][0] == "1 alerta oculta" and plur['es'][1] == "2 alertas ocultas", plur['es'])
        ck("⑨ 포르투갈어 복수형", plur['pt'][0] == "1 alerta oculto" and plur['pt'][1] == "2 alertas ocultos", plur['pt'])
        for l in LANGS:
            miss = await pg.evaluate("""(a) => a.filter(k => window.I18N.keys('%s').indexOf(k) < 0)""" % l, NEW_KEYS)
            ck("⑨ 신규 키 10개국어 존재 %s" % l, not miss, miss)
        ck("⑨ 콘솔 에러 없음(상호작용)", not errs, errs[:3])
        await ctx.close()
        await b.close()

    print("\n==== PASS %d · FAIL %d ====" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED:", FAIL)
        sys.exit(1)


asyncio.run(main())
