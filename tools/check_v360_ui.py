"""🧩 v3.60.0 UI 겹침·잘림 검사 (390×844 · 10개국어)

    sh tools/with_dev.sh 8797 python3 tools/check_v360_ui.py 8797

 확인 항목 (뮤즈 리포트 B)
  · 캘린더 선택일 서포트 카드: 날짜 b 와 D-day i 가 겹치는지(사각형 교차)
  · 홈 미니 캘린더 '다가오는 일정' 줄: 오른쪽 날짜가 잘리거나 밀리는지
  · ⚙️ 홈 편집 버튼 글자 잘림
  · 설문 배너 부제 줄바꿈
  · FAN CHEER 아래 안내 잘림
  · 1초 응원 버튼 라벨 줄 수
  · 가로 스크롤(documentElement.scrollWidth > innerWidth)
"""
import asyncio, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8797'
BASE = 'http://127.0.0.1:' + PORT
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']

SKIP = """() => {
  const d = new Date();
  const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide', ymd);
  localStorage.setItem('dk.signal.supPop.hide', ymd);
}"""

DISMISS = """() => {
  ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

PROBE = """() => {
  const R = el => { const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}; };
  const out = {};
  const docOver = document.documentElement.scrollWidth - window.innerWidth;
  out.hOverflow = docOver;
  // ① 캘린더 서포트 카드
  const sup = document.querySelector('.cal-day-item.sup-item');
  if (sup) {
    out.sup = [...sup.querySelectorAll('.sup-rows li')].map(li => {
      const b = li.querySelector('b'), i = li.querySelector('i');
      if (!b || !i) return null;
      const rb = R(b), ri = R(i);
      const sameRow = Math.abs(rb.y - ri.y) < 4;
      return { text: b.textContent.trim().slice(0,24), note: i.textContent.trim().slice(0,18),
               overlap: sameRow && rb.r > ri.x + 0.6,
               bScroll: b.scrollWidth - b.clientWidth, iW: Math.round(ri.w) };
    }).filter(Boolean);
  }
  // ② 홈 미니 캘린더 일정 줄
  out.fl = [...document.querySelectorAll('.fl-news li')].map(li => {
    const n = R(li), t = li.querySelector('.fl-nt'), d = li.querySelector('.fl-nd');
    if (!t || !d) return null;
    const rt = R(t), rd = R(d);
    return { title: t.textContent.trim().slice(0,30), day: d.textContent.trim(),
             dayCut: rd.r > n.r + 0.6, titleOverflow: t.scrollWidth - t.clientWidth };
  }).filter(Boolean);
  // ③ 홈 편집 버튼
  const g = document.querySelector('#homeCustomBtn'), gt = g && g.querySelector('.g-t');
  if (gt && getComputedStyle(gt).display !== 'none') {
    out.gear = { label: gt.textContent.trim(), cut: gt.scrollWidth - gt.clientWidth, w: Math.round(R(g).w) };
  }
  // ④ 설문 배너 부제
  const sv = document.querySelector('#surveyBn');
  if (sv && !sv.hidden) {
    const sub = sv.querySelector('.sv-bn-sub');
    if (sub) out.survey = { text: sub.textContent.trim().slice(0,40), h: Math.round(R(sub).h), lines: Math.round(R(sub).h / parseFloat(getComputedStyle(sub).lineHeight || 13)) };
  }
  // ⑤ FAN CHEER 안내
  const cb = document.querySelector('.cb-book');
  if (cb) out.cbBook = { text: cb.textContent.trim().slice(0,30), cut: cb.scrollHeight - cb.clientHeight };
  // ⑥ 아바타 1글자 배지 — 화면 언어와 상관없이 영문 앞글자(D·K·S·S·D)
  out.avatars = [...document.querySelectorAll('.hr-av, .mp-av')].slice(0,5).map(e=>(e.textContent||'').trim());
  // ⑦ 1초 응원 버튼
  out.rx = [...document.querySelectorAll('.rx-btn .rx-lb')].slice(0,4).map(el => {
    const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || 1;
    return { label: el.textContent.trim(), lines: Math.round(el.getBoundingClientRect().height / lh),
             cut: el.scrollHeight - el.clientHeight };
  });
  return out;
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        bad = []
        for code in LANGS:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            pg = await ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)))
            pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
            await pg.goto(BASE + '/', wait_until='networkidle')
            await pg.evaluate("(c)=>{localStorage.setItem('dk.signal.lang',c)}", code)
            await pg.evaluate(SKIP)
            await pg.goto(BASE + '/?v=3600&lang=' + code, wait_until='networkidle')
            await pg.evaluate(SKIP)
            await pg.evaluate(DISMISS)
            await pg.wait_for_timeout(1200)
            home = await pg.evaluate(PROBE)

            # 캘린더 탭 → 오늘이 낀 서포트 카드
            await pg.click('.tab[data-tab="official"]')
            await pg.wait_for_timeout(1200)
            await pg.evaluate(DISMISS)
            cal = await pg.evaluate(PROBE)
            await pg.screenshot(path=str(OUT / ('v360-cal-%s.png' % code)))

            # 팬 응원 탭 → 1초 응원 · FAN CHEER 안내
            await pg.click('.tab[data-tab="cheer"]')
            await pg.wait_for_timeout(1200)
            await pg.evaluate(DISMISS)
            cheer = await pg.evaluate(PROBE)
            await pg.screenshot(path=str(OUT / ('v360-cheer-%s.png' % code), ))

            print(code, 'HOME', {k: home.get(k) for k in ('hOverflow', 'fl', 'gear', 'survey')})
            print(code, 'CAL', {k: cal.get(k) for k in ('hOverflow', 'sup')})
            print(code, 'CHEER', {k: cheer.get(k) for k in ('cbBook', 'rx')})
            print(code, 'AVATARS', home.get('avatars'))

            if home.get('hOverflow', 0) > 1 or cal.get('hOverflow', 0) > 1:
                bad.append('%s 가로 스크롤 %s/%s' % (code, home.get('hOverflow'), cal.get('hOverflow')))
            for r in (cal.get('sup') or []):
                if r['overlap'] or r['bScroll'] > 1:
                    bad.append('%s 서포트 겹침 %s' % (code, r))
            for r in (home.get('fl') or []):
                if r['dayCut']:
                    bad.append('%s 미니캘린더 날짜 잘림 %s' % (code, r))
            if home.get('gear', {}).get('cut', 0) > 0:
                bad.append('%s 홈 편집 잘림 %s' % (code, home['gear']))
            if (home.get('survey') or {}).get('lines', 0) > 2:
                bad.append('%s 설문 부제 3줄 %s' % (code, home['survey']))
            if (cheer.get('cbBook') or {}).get('cut', 0) > 0:
                bad.append('%s FAN CHEER 안내 잘림 %s' % (code, cheer['cbBook']))
            for r in (cheer.get('rx') or []):
                if r['lines'] > 3 or r['cut'] > 1:
                    bad.append('%s 1초 응원 %s' % (code, r))
            if home.get('avatars') and home['avatars'] != ['D', 'K', 'S', 'S', 'D']:
                bad.append('%s 아바타 배지 %s' % (code, home['avatars']))
            if errs:
                bad.append('%s 콘솔/JS 오류 %s' % (code, errs[:3]))
            await ctx.close()
        await b.close()
        print('\n== v3.60.0 UI 검사 ==')
        if bad:
            print('FAIL %d건' % len(bad))
            for x in bad:
                print(' -', x)
            raise SystemExit(1)
        print('PASS — 겹침·잘림 0 · 가로 스크롤 0 · JS 오류 0 (10개국어)')


asyncio.run(main())
