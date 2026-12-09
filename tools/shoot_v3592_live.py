"""🧹 v3.59.2 라이브 검수 — https://dk-signal.vercel.app

    python3 tools/shoot_v3592_live.py

 · 390×844 다크(ko)·화이트(ko) 홈 맨 아래(5인 다가오는 기념일 아래 · 푸터 위) 캡처
 · 빈 .hc-card 0 (v3.59.2 회귀) · 고정 카드 4종(data-card=dday/game/survey/q)이 3열에 없음
 · 기존 배너 4종(투표·티켓팅·설문·오늘의 질문) + ⚙️ 홈 편집(시트 12행·고정 4) 확인
 · /api/config 3.59.2 · app.js 에 fixed 제외 코드 · sw 캐시 v105 · JS 오류 0
"""
import asyncio, os, pathlib, json, urllib.request

os.environ.setdefault('LD_LIBRARY_PATH', '/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
from playwright.async_api import async_playwright

BASE = 'https://dk-signal.vercel.app'
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:260]) if detail else ''))


SKIP = """() => {
  const d = new Date();
  const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','9.9.9');
  localStorage.setItem('dk.signal.votePop.hide', ymd);
  localStorage.setItem('dk.signal.supPop.hide', ymd);
  localStorage.removeItem('dk.signal.homeCards');
}"""
DISMISS = """() => {
  ['supPop','votePop','upPop','upPopVeil','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; e.style.display='none'; e.remove(); }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

PROBE = """() => {
  const g = id => document.getElementById(id);
  const cards = [...document.querySelectorAll('#homeGrid [data-card]')];
  const emptyCards = cards.filter(el => !(el.innerText || '').trim());
  const vis = el => !!el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const feed = g('panel-feed');
  const anni = document.querySelector('#homeGrid [data-card="anni"]');
  const foot = feed && feed.querySelector('.foot');
  const cheer = g('cheerBn');
  return {
    cards: cards.map(el => el.getAttribute('data-card')),
    emptyCards: emptyCards.map(el => el.getAttribute('data-card')),
    emptyHeights: emptyCards.map(el => Math.round(el.getBoundingClientRect().height)),
    fixedCards: cards.filter(el => ['dday','game','survey','q'].indexOf(el.getAttribute('data-card')) >= 0).length,
    dday: { exists: !!g('ddayBn'), visible: vis(g('ddayBn')), text: ((g('ddayBn')||{}).innerText||'').trim().slice(0,40) },
    game: { exists: !!g('gameBn'), visible: vis(g('gameBn')), text: ((g('gameBn')||{}).innerText||'').trim().slice(0,40) },
    survey: { exists: !!g('surveyBn'), visible: vis(g('surveyBn')), text: ((g('surveyBn')||{}).innerText||'').trim().slice(0,40) },
    q: { visible: vis(cheer) && !cheer.classList.contains('is-hide-q'),
         text: ((cheer||{}).innerText||'').trim().slice(0,40) },
    gear: { text: (((g('homeCustomBtn')||{}).innerText)||'').trim().slice(0,30), visible: vis(g('homeCustomBtn')) },
    anniTop: anni ? Math.round(anni.getBoundingClientRect().top + window.scrollY) : null,
    footTop: foot ? Math.round(foot.getBoundingClientRect().top + window.scrollY) : null,
    docH: Math.round(document.documentElement.scrollHeight)
  };
}"""


async def bottom_shot(pg, name):
    """홈 맨 아래(푸터) 기준으로 스크롤한 뒤 '기념일 카드 ~ 푸터'가 다 들어오게 캡처합니다."""
    box = await pg.evaluate("""() => {
      const feed = document.getElementById('panel-feed');
      const anni = document.querySelector('#homeGrid [data-card="anni"]');
      const foot = feed.querySelector('.foot');
      const a = anni ? anni.getBoundingClientRect().top + window.scrollY - 24 : 0;
      const b = foot.getBoundingClientRect().bottom + window.scrollY;
      window.scrollTo(0, a);
      return { a: Math.round(a), b: Math.round(b), h: Math.round(b - a) };
    }""")
    await pg.wait_for_timeout(500)
    # 기념일 카드부터 푸터 끝까지 한 장에 담기도록 필요한 만큼만 스크롤해 캡처합니다.
    await pg.screenshot(path=str(OUT / name))
    tail = OUT / name.replace('.png', '-foot.png')
    await pg.evaluate("() => { const f = document.getElementById('panel-feed').querySelector('.foot'); f.scrollIntoView({block:'end'}); }")
    await pg.wait_for_timeout(400)
    await pg.screenshot(path=str(tail))
    return box


async def run_theme(p, theme, lang='ko'):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                             service_workers='block')
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + '/', wait_until='domcontentloaded')
    await pg.evaluate("([l, t]) => { localStorage.setItem('dk.signal.lang', l); localStorage.setItem('dk.signal.base', t); }", [lang, theme])
    await pg.evaluate(SKIP)
    await pg.goto(BASE + '/?v=3592&theme=' + theme, wait_until='networkidle')
    await pg.evaluate(SKIP)
    await pg.evaluate(DISMISS)
    await pg.wait_for_timeout(1800)
    info = await pg.evaluate(PROBE)
    print(theme, json.dumps(info, ensure_ascii=False)[:900])
    box = await bottom_shot(pg, 'v3592-live-bottom-%s.png' % theme)
    print(theme, 'bottom box', box)

    # ⚙️ 홈 편집 시트
    await pg.evaluate("() => window.scrollTo(0, 0)")
    await pg.evaluate(DISMISS)
    await pg.click('#homeCustomBtn')
    await pg.wait_for_timeout(700)
    sheet = await pg.evaluate("""() => {
      const rows = [...document.querySelectorAll('#hcList li.hc-row')].map(li => li.getAttribute('data-hc-id'));
      const fixed = [...document.querySelectorAll('#hcList li.hc-row.is-fixed')].map(li => li.getAttribute('data-hc-id'));
      const vis = document.getElementById('homeCustom') ? !document.getElementById('homeCustom').hidden : null;
      return { rows: rows, fixed: fixed, sum: (document.getElementById('hcSum')||{}).innerText || '', open: vis };
    }""")
    print(theme, 'sheet', json.dumps(sheet, ensure_ascii=False)[:400])
    await pg.screenshot(path=str(OUT / ('v3592-live-sheet-%s.png' % theme)))
    await ctx.close(); await b.close()
    return info, sheet, errs


async def main():
    cfg = json.load(urllib.request.urlopen(BASE + '/api/config'))
    ck('/api/config 버전 3.59.2', cfg.get('version') == '3.59.2', cfg.get('version'))
    appjs = urllib.request.urlopen(BASE + '/app.js?v=3592').read().decode('utf-8', 'ignore')
    ck('라이브 app.js 에 fixed 카드 제외 코드', 'if (c.fixed) return;' in appjs, None)
    ck('라이브 app.js FC_APP_VERSION 3.59.2', "FC_APP_VERSION = '3.59.2'" in appjs, None)
    sw = urllib.request.urlopen(BASE + '/sw.js').read().decode('utf-8', 'ignore')
    ck('서비스워커 캐시 v105', "dk-signal-v105" in sw, None)

    async with async_playwright() as p:
        for theme in ('dark', 'white'):
            info, sheet, errs = await run_theme(p, theme)
            ck('%s 빈 카드 0' % theme, info['emptyCards'] == [], info['emptyCards'])
            ck('%s 고정 카드(dday·game·survey·q)가 3열에 없음' % theme, info['fixedCards'] == 0, info['fixedCards'])
            ck('%s 기존 카드 7종 그대로' % theme,
               all(k in info['cards'] for k in ('notice', 'cal', 'score', 'video', 'sched', 'hot', 'anni')), info['cards'])
            ck('%s 🎟️ 티켓팅 배너 보임' % theme, info['game']['visible'], info['game'])
            ck('%s 💬 응원·오늘의 질문 배너 보임' % theme, info['q']['visible'], info['q'])
            ck('%s 🗳️ 투표 배너(오늘 마감 없으면 숨김 정상)' % theme,
               info['dday']['visible'] or info['dday']['exists'], info['dday'])
            ck('%s 📝 설문 배너(참여/조건 없으면 숨김 정상)' % theme,
               info['survey']['visible'] or info['survey']['exists'], info['survey'])
            ck('%s ⚙️ 홈 편집 버튼 보임' % theme, info['gear']['visible'] and info['gear']['text'] != '', info['gear'])
            ck('%s 홈 편집 시트 12행 · 고정 4' % theme,
               len(sheet['rows']) == 12 and sorted(sheet['fixed']) == ['dday', 'game', 'q', 'survey'], sheet)
            ck('%s JS 오류 0' % theme, not errs, errs[:2])

    print('\n== v3.59.2 live ==\n%d passed, %d failed' % (len(PASS), len(FAIL)))
    if FAIL:
        raise SystemExit(1)


asyncio.run(main())
