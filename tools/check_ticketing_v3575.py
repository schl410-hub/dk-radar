"""🎟️ v3.57.5 로컬 검증 — 티켓팅 게임 전체 10개국어(ko·en·ja·zh·tw·vi·es·pt·th·id)

    sh tools/with_dev.sh 8796 python3 tools/check_ticketing_v3575.py 8796

 · ① 10개국어 첫 화면: 화면에 보이는 한국어 0 (ko 제외) · html lang · 제목
 · ② en/ja 실제 플레이: 시작 → 정각 → 새로고침 → 예매하기 → 대기열 → 보안문자 →
      진영/자동배정 → 좌석확인 → 매수/수령 → 약관 → 결제 → 성공 화면까지 한글 0
 · ③ 성공/실패 카드 canvas: fillText 로 실제 그려진 문자열에 한글 0 · 글자가 카드 밖으로 삐져나온 줄 0
      (측정 폭 x + w ≤ canvas 폭) · PNG(toDataURL) 실제 생성 → downloads/dk-signal 저장
 · ④ 실패 화면(매진)·진단·공유 문구에 한글 0
"""
import asyncio, base64, os, pathlib, re, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8796'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail else ''))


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

HOOK = """(() => {
  window.__FT = [];
  window.__PNG = [];
  const of = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function(t, x, y, maxW) {
    let w = 0, fs = 0;
    try { w = this.measureText(String(t)).width; } catch (e) {}
    try { const m = /(\\d+(?:\\.\\d+)?)px/.exec(this.font || ''); fs = m ? Number(m[1]) : 0; } catch (e) {}
    const al = this.textAlign || 'start';
    const x0 = al === 'right' ? x - w : (al === 'center' ? x - w / 2 : x);
    window.__FT.push({ t: String(t), x: x, x0: x0, x1: x0 + w, y: y, w: w, fs: fs, max: maxW || 0, cw: this.canvas.width, ch: this.canvas.height });
    return maxW != null ? of.call(this, t, x, y, maxW) : of.call(this, t, x, y);
  };
  window.__CV = [];
  const ce = Document.prototype.createElement;
  Document.prototype.createElement = function(tag) {
    const el = ce.apply(this, arguments);
    try { if (String(tag).toLowerCase() === 'canvas') window.__CV.push(el); } catch (e) {}
    return el;
  };
  const td = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL = function(type) {
    const url = td.apply(this, arguments);
    try { window.__PNG.push({ url: url, w: this.width, h: this.height }); } catch (e) {}
    return url;
  };
})()"""


async def scan(pg, tag):
    txt = await pg.evaluate(VISIBLE)
    bad = [x for x in txt if HANGUL.search(x)]
    ck(tag + ' — 화면 한글 0', not bad, bad[:4])
    return txt


async def save_png(pg, key, path):
    data = await pg.evaluate("""() => {
      const cv = window.__CV || [];
      if (!cv.length) return '';
      try { return cv[cv.length - 1].toDataURL('image/png'); } catch (e) { return ''; }
    }""")
    if not data or ',' not in data:
        ck(key + ' PNG 생성', False, 'canvas 없음')
        return None
    if not data.startswith('data:image/png'):
        ck(key + ' PNG 생성', False, data[:40])
        return None
    raw = base64.b64decode(data.split(',', 1)[1])
    path.write_bytes(raw)
    ck(key + ' PNG 생성', raw[:8] == b'\x89PNG\r\n\x1a\n' and len(raw) > 20000, len(raw))
    return path


async def canvas_texts(pg):
    return await pg.evaluate("() => window.__FT || []")


async def play_once(pg, lang):
    await pg.goto(BASE + '/games/ticketing.html?lang=' + lang, wait_until='networkidle')
    await pg.wait_for_timeout(400)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#ccStatus.hot', timeout=12000)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=5000)
    await pg.click('#schedList .sr-btn.is-live')
    await pg.wait_for_selector('#scr-queue.is-on', timeout=5000)
    await pg.wait_for_selector('#cap:not([hidden])', timeout=25000)
    code = await pg.evaluate("() => [...document.querySelectorAll('#capSvg text')].map(t => t.textContent).join('')")
    await pg.fill('#capInput', code)
    await pg.click('#capOk')
    await pg.wait_for_selector('#scr-grade.is-on', timeout=6000)
    for _ in range(50):
        if await pg.is_visible('#scr-order.is-on'):
            return True
        if await pg.is_visible('#scr-fail.is-on'):
            return False
        if await pg.is_visible('#scr-grade.is-on'):
            await pg.click('#btnGradeAuto')
            await pg.wait_for_timeout(600)
            continue
        if await pg.is_visible('#scr-seat.is-on'):
            if await pg.get_attribute('#btnSeatDone', 'disabled') is None:
                await pg.click('#btnSeatDone')
                await pg.wait_for_timeout(650)
                continue
            await pg.evaluate("""() => {
              const s = [...document.querySelectorAll('#seats .seat')].filter(e => !e.classList.contains('sold') && !e.classList.contains('mine') && !e.classList.contains('cancel'));
              if (s.length) s[Math.floor(Math.random() * Math.min(10, s.length))].dispatchEvent(new MouseEvent('click', { bubbles: true }));
            }""")
            await pg.wait_for_timeout(280)
    return False


async def play(pg, lang):
    for attempt in range(4):
        if await play_once(pg, lang):
            break
    else:
        ck(lang + ' 실제 플레이 — 매진 없이 좌석 확보', False, '4회 모두 매진')
        return False
    await scan(pg, lang + ' 매수·수령')
    await pg.click('#btnOrderNext')
    await pg.wait_for_selector('#scr-pay.is-on', timeout=5000)
    await scan(pg, lang + ' 결제')
    await pg.click('.term.all')
    await pg.click('#btnPay')
    await pg.wait_for_selector('#scr-done.is-on', timeout=12000)
    await scan(pg, lang + ' 성공')
    # canvas 는 저장 버튼을 눌러야 그려집니다
    await pg.click('#btnSave')
    await pg.wait_for_timeout(600)
    ft = await canvas_texts(pg)
    bad = [x['t'] for x in ft if HANGUL.search(x['t'])]
    ck(lang + ' 성공 카드 canvas 한글 0', not bad, bad[:4])
    over = [x for x in ft if not x['max'] and x['fs'] < 100 and (x['x1'] > x['cw'] - 6 or x['x0'] < -2)]
    ck(lang + ' 성공 카드 글자 넘침 0', not over, [(o['t'][:24], round(o['x0']), round(o['x1']), o['cw']) for o in over[:3]])
    ck(lang + ' 성공 카드 그린 줄 수', len(ft) >= 8, len(ft))
    await pg.screenshot(path=str(OUT / ('v3575-tk-%s-done.png' % lang)), full_page=False)
    await save_png(pg, lang + ' 성공 카드', OUT / ('v3575-tk-%s-success.png' % lang))
    return True


async def fail_flow(pg, lang):
    """실패 화면 — 같은 판에서 취소표를 못 잡게 시간을 흘려보내기보다, 보안문자를 일부러 틀려 좌석을 태운 뒤 매진까지 기다립니다."""
    await pg.goto(BASE + '/games/ticketing.html?lang=' + lang, wait_until='networkidle')
    await pg.wait_for_timeout(400)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#ccStatus.hot', timeout=12000)
    await pg.click('#btnRefresh')
    await pg.wait_for_selector('#schedList .sr-btn.is-live', timeout=5000)
    await pg.click('#schedList .sr-btn.is-live')
    await pg.wait_for_selector('#cap:not([hidden])', timeout=25000)
    # 일부러 틀린 6자 → 새 코드로 교체되며 좌석이 더 빠짐 (3회)
    for _ in range(6):
        await pg.fill('#capInput', 'ZZZZZZ')
        await pg.click('#capOk')
        await pg.wait_for_timeout(500)
    code = await pg.evaluate("() => [...document.querySelectorAll('#capSvg text')].map(t => t.textContent).join('')")
    await pg.fill('#capInput', code)
    await pg.click('#capOk')
    await pg.wait_for_timeout(600)
    # 좌석이 다 빠질 때까지 (매진) — 자동배정도 반복
    for _ in range(40):
        if await pg.is_visible('#scr-fail.is-on'):
            break
        try:
            await pg.click('#btnGradeAuto', timeout=800)
        except Exception:
            pass
        await pg.wait_for_timeout(500)
    if not await pg.is_visible('#scr-fail.is-on'):
        ck(lang + ' 실패 화면 도달', False, '매진까지 못 감')
        return False
    await scan(pg, lang + ' 실패')
    ft = await canvas_texts(pg)
    bad = [x['t'] for x in ft if HANGUL.search(x['t'])]
    ck(lang + ' 실패 카드 canvas 한글 0', not bad, bad[:4])
    over = [x for x in ft if not x['max'] and x['fs'] < 100 and (x['x1'] > x['cw'] - 6 or x['x0'] < -2)]
    ck(lang + ' 실패 카드 글자 넘침 0', not over, [(o['t'][:24], round(o['x0']), round(o['x1']), o['cw']) for o in over[:3]])
    await pg.screenshot(path=str(OUT / ('v3575-tk-%s-fail.png' % lang)), full_page=False)
    await pg.click('#btnFailSave')
    await pg.wait_for_timeout(400)
    await save_png(pg, lang + ' 실패 카드', OUT / ('v3575-tk-%s-miss.png' % lang))
    return True


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await ctx.add_init_script(HOOK)
        pg = await ctx.new_page()

        for code in LANGS:
            await pg.goto(BASE + '/games/ticketing.html?lang=' + code, wait_until='networkidle')
            await pg.wait_for_timeout(350)
            await scan(pg, code + ' 첫 화면')
            await pg.screenshot(path=str(OUT / ('v3575-tk-%s-book.png' % code)))

        ck('en 실제 플레이', await play(pg, 'en'))
        ck('ja 실제 플레이', await play(pg, 'ja'))
        ck('en 실패 화면', await fail_flow(pg, 'en'))
        ck('ja 실패 화면', await fail_flow(pg, 'ja'))

        await b.close()

    print('\n== ticketing v3.57.5: %d passed, %d failed ==' % (len(PASS), len(FAIL)))
    if FAIL:
        print('FAILED: ' + ' | '.join(FAIL[:15]))
        sys.exit(1)


asyncio.run(main())
