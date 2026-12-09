"""🎟️ v3.57.5 — 티켓팅 게임 10개국어 전 화면 한글 잔존 0 검사 (성공 경로 한 판)

    sh tools/with_dev.sh 8798 python3 tools/check_ticketing_v3575_langs.py 8798 ko,en,ja,zh,tw
    sh tools/with_dev.sh 8798 python3 tools/check_ticketing_v3575_langs.py 8798 vi,es,pt,th,id

 · 각 언어로 예매 페이지 → 대기열 → 보안문자 → 진영 → 좌석 → 매수/수령 → 결제 → 성공 화면까지
   실제로 플레이하며 화면에 보이는 한국어(ko 제외)를 찾습니다. 실패하면 다시 한 판.
"""
import asyncio, os, pathlib, re, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
LANGS = (sys.argv[2] if len(sys.argv) > 2 else 'en,ja,zh,tw,vi,es,pt,th,id').split(',')
BASE = 'http://127.0.0.1:' + PORT
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:260]) if detail else ''))


VISIBLE = """() => {
  const out = [];
  const skip = new Set(['SCRIPT','STYLE','NOSCRIPT','TEXTAREA']);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const t = (n.nodeValue || '').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || skip.has(el.tagName)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    if (!el.getClientRects().length) continue;
    if (el.closest('[hidden]')) continue;
    out.push(t);
  }
  return out;
}"""


async def scan(pg, tag):
    if tag.startswith('ko'):
        return
    txt = await pg.evaluate(VISIBLE)
    bad = [x for x in txt if HANGUL.search(x)]
    ck(tag, not bad, bad[:3])


async def one(pg, lang):
    await pg.goto(BASE + '/games/ticketing.html?lang=' + lang, wait_until='networkidle')
    await pg.wait_for_timeout(300)
    await scan(pg, lang + ' 예매 페이지')
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#ccStatus.hot', timeout=12000)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=5000)
    await scan(pg, lang + ' 오픈')
    await pg.click('#schedList .sr-btn.is-live')
    await pg.wait_for_selector('#scr-queue.is-on', timeout=5000)
    await pg.wait_for_timeout(400)
    await scan(pg, lang + ' 대기열')
    await pg.wait_for_selector('#cap:not([hidden])', timeout=25000)
    await scan(pg, lang + ' 보안문자')
    code = await pg.evaluate("() => [...document.querySelectorAll('#capSvg text')].map(t => t.textContent).join('')")
    await pg.fill('#capInput', code)
    await pg.click('#capOk')
    await pg.wait_for_selector('#scr-grade.is-on', timeout=6000)
    await scan(pg, lang + ' 진영·등급')
    for _ in range(50):
        if await pg.is_visible('#scr-order.is-on'):
            break
        if await pg.is_visible('#scr-fail.is-on'):
            return False
        if await pg.is_visible('#scr-grade.is-on'):
            await pg.click('#btnGradeAuto')
            await pg.wait_for_timeout(600)
            continue
        if await pg.is_visible('#scr-seat.is-on'):
            if await pg.get_attribute('#btnSeatDone', 'disabled') is None:
                await scan(pg, lang + ' 좌석')
                await pg.click('#btnSeatDone')
                await pg.wait_for_timeout(650)
                continue
            await pg.evaluate("""() => {
              const s = [...document.querySelectorAll('#seats .seat')].filter(e => !e.classList.contains('sold') && !e.classList.contains('mine') && !e.classList.contains('cancel'));
              if (s.length) s[Math.floor(Math.random() * Math.min(10, s.length))].dispatchEvent(new MouseEvent('click', { bubbles: true }));
            }""")
            await pg.wait_for_timeout(280)
    if not await pg.is_visible('#scr-order.is-on'):
        return False
    await scan(pg, lang + ' 매수·수령')
    await pg.click('#btnOrderNext')
    await pg.wait_for_selector('#scr-pay.is-on', timeout=5000)
    await scan(pg, lang + ' 결제')
    await pg.click('.term.all')
    await pg.click('#btnPay')
    await pg.wait_for_selector('#scr-done.is-on', timeout=12000)
    await scan(pg, lang + ' 성공')
    return True


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        for code in LANGS:
            for _ in range(4):
                if await one(pg, code):
                    break
            else:
                ck(code + ' 플레이 완주', False, '4회 모두 매진')
        await b.close()
    print('\n== langs v3.57.5: %d passed, %d failed ==' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED: ' + ' | '.join(FAIL[:15]))
        sys.exit(1)


asyncio.run(main())
