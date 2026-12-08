"""v3.56.1 로컬 확인 — 🎮 게임 탭 + 🎟️ 롤파크 티켓팅 연습 통합 · '전적·기록' 6탭

  tools/with_dev.sh 8812 python3 tools/check_v356_game.py 8812

 · 탭 6개(홈·캘린더·팬 응원·영상·전적·기록·게임) · 390/360px 한 줄 · 가로 넘침 0
 · 홈: MY PICK 바로 아래 🎟️ 배너 · 누르면 게임이 바로 열림
 · 게임 탭: 소개 카드(썸네일·배지·칩·지금 플레이) · 데스크메이트(준비 중) · 다음 게임 자리
 · 게임 실행: iframe(games/ticketing.html) · 앱 테마 이어받기 · ‹ 게임/Esc/뒤로가기로 닫기 · 두 번째 열기는 즉시
 · 전적·기록: 3단 스위치(솔로랭크 | 공식 경기 | 기록실) · ?tab=records 옛 링크 → 기록실 보기
 · 10개국어: 탭·배너·게임 카드 문구가 그 언어로 · 한글 누수 0 · {토큰} 잔여 0
 · PC 1280: 게임 탭 2열 · 게임 화면 넓은 레이아웃
 · 스크린샷 /workspace/downloads/dk-signal/preview-v3560-*.png
"""
import asyncio, os, re, sys
import os as _os
_os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8812"
BASE = "http://127.0.0.1:" + PORT
OUT = "/workspace/downloads/dk-signal"
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:400]) if detail else ""))


async def kill_popups(pg, n=5):
    for _ in range(n):
        await pg.evaluate("""()=>{['supPop','votePop','themeModal','notifHub','installCard','surveyBn','homeCustom'].forEach(id=>{
            const e=document.getElementById(id); if(e){e.hidden=true;e.classList.remove('is-open');}
            if(id==='homeCustom') e && e.setAttribute('aria-hidden','true');
        });document.body.style.overflow='';}""")
        await pg.wait_for_timeout(180)


async def texts(pg, sel):
    return await pg.evaluate("""(sel)=>{
      const host=document.querySelector(sel); if(!host) return [];
      const out=[]; const w=document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let n;
      while((n=w.nextNode())){ const t=(n.nodeValue||'').trim(); if(t) out.push(t); }
      return out;
    }""", sel)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR", timezone_id="Asia/Seoul",
                                  user_agent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.on("console", lambda m: errs.append("console:" + m.text[:160]) if m.type == "error" else None)
        await pg.goto(BASE + "/?lang=ko", wait_until="networkidle")
        await pg.wait_for_timeout(2200)
        await kill_popups(pg)

        # ---- 1) 탭 6개 ----
        tabs = await pg.evaluate("()=>[...document.querySelectorAll('.tabs .tab')]")
        labels = await pg.evaluate("()=>[...document.querySelectorAll('.tabs .tab span')].map(s=>s.textContent.trim())")
        keys = await pg.evaluate("()=>[...document.querySelectorAll('.tabs .tab')].map(t=>t.dataset.tab)")
        ck("탭 6개 · 마지막이 게임", keys == ['feed', 'official', 'cheer', 'video', 'solo', 'game'], keys)
        ck("탭 이름 (전적·기록 · 게임)", labels[4] == '전적·기록' and labels[5] == '게임', labels)
        nav = await pg.evaluate("()=>{const n=document.querySelector('.tabs');return [n.scrollWidth,n.clientWidth];}")
        ck("390px 탭 한 줄 (넘침 0)", nav[0] <= nav[1], nav)
        fs = await pg.evaluate("()=>getComputedStyle(document.querySelector('.tabs .tab')).fontSize")
        ck("390px 탭 글씨 크기 그대로(≥10px)", float(fs.replace('px', '')) >= 10, fs)
        dot = await pg.evaluate("()=>{const d=document.getElementById('gameTabDot');return d? !d.hidden : null;}")
        ck("새 기능 민트 점 표시", dot is True, dot)

        # ---- 2) 홈 배너 ----
        bn = await pg.evaluate("""()=>{const b=document.getElementById('gameBn'); if(!b) return null;
          const r=b.getBoundingClientRect(); const p=document.getElementById('pickBanner').getBoundingClientRect();
          return {vis:!b.hidden && r.height>20, below: r.top > p.top, close: Math.abs(r.top - (p.bottom)) < 60,
                  title: b.querySelector('.gk-ti').textContent.trim(), sub: b.querySelector('.gk-l2').textContent.trim()};}""")
        ck("홈 MY PICK 바로 아래 배너", bool(bn) and bn['vis'] and bn['below'] and bn['close'], bn)
        ck("배너 문구", bool(bn) and bn['title'] == '롤파크 티켓팅 연습' and '20초' in bn['sub'], bn)
        await pg.screenshot(path=OUT + "/preview-v3560-home.png", full_page=False)

        # ---- 3) 게임 탭 ----
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"game\"]').click()")
        await pg.wait_for_timeout(700)
        panel = await pg.evaluate("""()=>{const g=document.getElementById('panel-game');
          return {on:!g.hidden, cards:g.querySelectorAll('.gm-card').length,
                  play:!!g.querySelector('.gm-play'), img:!!g.querySelector('.gm-thumb img'),
                  soon:!!g.querySelector('.gm-soon'), next:!!g.querySelector('.gm-next')};}""")
        ck("게임 패널 — 티켓팅 카드 한 장 · 지금 플레이 · 썸네일", panel['on'] and panel['cards'] == 1 and panel['play'] and panel['img'], panel)
        ck("준비 중·다음 자리 카드는 없음(2026-12-08 결정)", not panel['soon'] and not panel['next'], panel)
        dot2 = await pg.evaluate("()=>{const d=document.getElementById('gameTabDot');return d? !d.hidden : null;}")
        ck("게임 탭을 열면 민트 점이 사라짐", dot2 is False, dot2)
        h0 = await pg.evaluate("()=>document.querySelector('.gm-thumb').getBoundingClientRect().height")
        ck("썸네일 높이 134px(모바일)", 100 < h0 < 170, h0)
        await pg.screenshot(path=OUT + "/preview-v3560-game.png")

        # ---- 4) 게임 실행(iframe) ----
        r = await pg.evaluate("""async ()=>{const f=document.getElementById('tkFrame');const before=f.getAttribute('src');
          document.querySelector('.gm-play').click();
          await new Promise(r=>setTimeout(r,1600));
          const v=document.getElementById('tkView');
          return {shown:!v.hidden, src:f.getAttribute('src'), had:!!before, bodyLock:document.body.classList.contains('tk-open')};}""")
        ck("지금 플레이 → 게임 서브화면이 열림", r['shown'] and r['bodyLock'], r)
        ck("게임 문서는 처음 열 때만 내려받음(iframe src · embed · theme)",
            'games/ticketing.html' in (r['src'] or '') and 'embed=1' in (r['src'] or '') and 'theme=' in (r['src'] or ''), r['src'])
        frame = None
        for _ in range(12):
            frame = pg.frame(url=lambda u: 'games/ticketing.html' in u)
            if frame:
                break
            await pg.wait_for_timeout(300)
        state = None
        if frame:
            state = await frame.evaluate("""()=>({
                book: !!document.querySelector('#scr-book.is-on'),
                theme: document.documentElement.getAttribute('data-theme'),
                embed: document.documentElement.getAttribute('data-embed'),
                clock: (document.querySelector('#serverTime')||{}).textContent,
                prompt: !!document.querySelector('a[href^="prompt:"]'),
                screens: document.querySelectorAll('.screen').length })""")
        ck("게임 화면이 앱 안에서 뜸(예매 화면 · 8개 화면)", bool(state) and state['book'] and state['screens'] == 8, state)
        ck("앱 테마 이어받기(dark) · embed 표시 · prompt 링크 숨김", bool(state) and state['theme'] == 'dark' and state['embed'] == '1' and state['prompt'] is False, state)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "/tmp-v356-play.png")
        # 닫기 (‹ 게임)
        await pg.evaluate("()=>document.getElementById('tkBack').click()")
        await pg.wait_for_timeout(600)
        closed = await pg.evaluate("()=>{const v=document.getElementById('tkView');return {hidden:v.hidden, lock:document.body.classList.contains('tk-open')};}")
        ck("‹ 게임으로 닫힘", closed['hidden'] and not closed['lock'], closed)
        # 두 번째 열기 — 프레임은 그대로(다시 내려받지 않음)
        again = await pg.evaluate("""async ()=>{const f=document.getElementById('tkFrame');const src1=f.getAttribute('src');
          document.querySelector('.gm-play').click(); await new Promise(r=>setTimeout(r,400));
          const v=document.getElementById('tkView');
          return {shown:!v.hidden, same:f.getAttribute('src')===src1};}""")
        ck("다시 열면 바로 뜸(src 그대로)", again['shown'] and again['same'], again)
        # Esc — 포커스가 게임 안에 있어도 게임이 부모에 알려 닫힙니다
        if frame:
            await frame.evaluate("()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
        else:
            await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(600)
        ck("게임 안 Esc 로도 닫힘", await pg.evaluate("()=>document.getElementById('tkView').hidden"), None)

        # ---- 5) 전적·기록 3단 스위치 ----
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"solo\"]').click()")
        await pg.wait_for_timeout(600)
        sw = await pg.evaluate("""()=>{const s=document.getElementById('matchSwitch');
          return {n:s.querySelectorAll('[data-match-view]').length,
                  labels:[...s.querySelectorAll('[data-match-view] span:first-child')].map(e=>e.textContent.trim()),
                  w:Math.round(s.getBoundingClientRect().width)};}""")
        ck("3단 스위치 (솔로랭크 | 공식 경기 | 기록실)", sw['n'] == 3 and sw['labels'] == ['솔로랭크', '공식 경기', '기록실'], sw)
        ov = await pg.evaluate("()=>{const s=document.getElementById('matchSwitch');return [s.scrollWidth, s.clientWidth];}")
        ck("390px 스위치 넘침 0", ov[0] <= ov[1], ov)
        await pg.evaluate("()=>document.querySelector('[data-match-view=\"records\"]').click()")
        await pg.wait_for_timeout(600)
        rec = await pg.evaluate("""()=>{const r=document.getElementById('recordsPane');
          return {on:!r.hidden, solo:document.getElementById('soloPane').hidden, off:document.getElementById('officialPane').hidden,
                  who:(document.getElementById('recordsWho')||{}).textContent, rows:document.querySelectorAll('#recordsList li').length};}""")
        ck("기록실 보기 — 시즌 카드 표시 · 다른 보기 숨김", rec['on'] and rec['solo'] and rec['off'] and rec['rows'] > 3, rec)
        await pg.screenshot(path=OUT + "/preview-v3560-records.png")
        await pg.evaluate("()=>document.querySelector('[data-match-view=\"official\"]').click()")
        await pg.wait_for_timeout(900)
        off = await pg.evaluate("()=>({on:document.getElementById('officialPane').hidden===false, rec:document.getElementById('recordsPane').hidden})")
        ck("공식 경기 보기로도 전환", off['on'] and off['rec'], off)

        # 옛 딥링크 ?tab=records
        pg2 = await ctx.new_page()
        await pg2.goto(BASE + "/?lang=ko&tab=records", wait_until="networkidle")
        await pg2.wait_for_timeout(1600)
        await kill_popups(pg2)
        deep = await pg2.evaluate("""()=>({tab:document.querySelector('.tab.is-active').dataset.tab,
          rec:!document.getElementById('recordsPane').hidden, url:location.search})""")
        ck("?tab=records → 전적·기록 탭의 기록실 보기", deep['tab'] == 'solo' and deep['rec'] is True, deep)
        await pg2.close()

        # ---- 6) 10개국어 ----
        bad_lang, bad_tok, bad_tab = [], [], []
        for code in LANGS:
            p3 = await ctx.new_page()
            await p3.goto(BASE + "/?lang=" + code + "&tab=game", wait_until="networkidle")
            await p3.wait_for_timeout(1200)
            await kill_popups(p3, 3)
            tt = await texts(p3, '#panel-game')
            if code != 'ko':
                hangul = [t for t in tt if HANGUL.search(t)]
                if hangul:
                    bad_lang.append(code + ':' + '|'.join(hangul[:3]))
            toks = [t for t in tt if re.search(r"\{[a-zA-Z]+\}", t)]
            if toks:
                bad_tok.append(code + ':' + '|'.join(toks[:2]))
            tabn = await p3.evaluate("()=>[...document.querySelectorAll('.tabs .tab span')].map(s=>s.textContent.trim())")
            if HANGUL.search(' '.join(tabn)) and code != 'ko':
                bad_tab.append(code + ':' + ','.join(tabn))
            if code in ('en', 'th'):
                ovl = await p3.evaluate("""()=>{const t=document.getElementById('panel-game').querySelector('.gm-wrap');
                  return [Math.round(t.scrollWidth), Math.round(t.clientWidth), document.documentElement.scrollWidth, window.innerWidth];}""")
                ck("게임 탭 가로 넘침 0 (" + code + ")", ovl[2] <= ovl[3] and ovl[0] <= ovl[1] + 2, ovl)
                await p3.screenshot(path=OUT + "/tmp-v356-game-" + code + ".png")
            if code == 'en':
                # 영어 화면에서는 게임 썸네일 위 문구도 영어
                caps = await p3.evaluate("()=>[document.querySelector('.gm-seatcap').textContent.trim(), document.querySelector('.gm-live b').textContent.trim()]")
                ck("EN 게임 카드 문구 영어", 'seats left' in caps[0] and caps[1] == 'Play now', caps)
            await p3.close()
        ck("게임 탭 문구 한글 누수 없음(10개국어)", not bad_lang, bad_lang)
        ck("탭 이름도 그 언어로", not bad_tab, bad_tab)
        ck("{토큰} 남은 문구 없음", not bad_tok, bad_tok)

        # ---- 7) 360px ----
        p4 = await ctx.new_page()
        await p4.set_viewport_size({"width": 360, "height": 800})
        await p4.goto(BASE + "/?lang=ko&tab=game", wait_until="networkidle")
        await p4.wait_for_timeout(1400)
        await kill_popups(p4, 3)
        o360 = await p4.evaluate("""()=>{const n=document.querySelector('.tabs'), g=document.getElementById('panel-game');
          return {nav:[n.scrollWidth,n.clientWidth], doc:[document.documentElement.scrollWidth, window.innerWidth],
                  wrap:[Math.round(g.querySelector('.gm-wrap').scrollWidth), Math.round(g.querySelector('.gm-wrap').clientWidth)]};}""")
        ck("360px 탭·게임 화면 넘침 0", o360['nav'][0] <= o360['nav'][1] and o360['doc'][0] <= o360['doc'][1] and o360['wrap'][0] <= o360['wrap'][1] + 2, o360)
        await p4.screenshot(path=OUT + "/tmp-v356-game-360.png")
        await p4.close()

        # ---- 8) PC 1280 ----
        p5 = await b.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
        await p5.goto(BASE + "/?lang=ko&tab=game", wait_until="networkidle")
        await p5.wait_for_timeout(1600)
        await kill_popups(p5, 3)
        pc = await p5.evaluate("""()=>{const w=document.querySelector('.gm-wrap'); const r=w.getBoundingClientRect();
          const main=document.querySelector('.gm-main').getBoundingClientRect();
          return {wrapW:Math.round(r.width), cardW:Math.round(main.width), centered:Math.abs((r.left+r.right)/2 - window.innerWidth/2) < 30,
                  doc:[document.documentElement.scrollWidth, window.innerWidth]};}""")
        # PC 는 desktop.css 의 zoom 1.2 때문에 실측 rect 가 1.2배입니다(700 CSS → 840 rect)
        ck("PC 게임 탭 — 카드 한 장 가운데(≤700 CSS) · 넘침 0", pc['centered'] and pc['cardW'] <= 860 and pc['doc'][0] <= pc['doc'][1], pc)
        await p5.evaluate("()=>document.querySelector('.gm-play').click()")
        await p5.wait_for_timeout(2000)
        pcf = await p5.evaluate("""()=>{const f=document.getElementById('tkFrame'); const r=f.getBoundingClientRect();
          return {vis:!document.getElementById('tkView').hidden, w:Math.round(r.width), h:Math.round(r.height)};}""")
        ck("PC 게임 화면이 넓게(≥900px) 채워짐", pcf['vis'] and pcf['w'] >= 1000 and pcf['h'] >= 600, pcf)
        await p5.screenshot(path=OUT + "/tmp-v356-play-pc.png")
        fr2 = None
        for _ in range(10):
            fr2 = p5.frame(url=lambda u: 'games/ticketing.html' in u)
            if fr2:
                break
            await p5.wait_for_timeout(300)
        wide = await fr2.evaluate("()=>{const a=document.querySelector('.app');return [Math.round(a.getBoundingClientRect().width), window.innerWidth];}") if fr2 else None
        ck("게임 본체도 PC 넓은 레이아웃(와이드)", bool(wide) and wide[0] >= 900, wide)

        ck("콘솔·페이지 에러 0", not [e for e in errs if "ServiceWorkerRegistration" not in e], errs[:3])
        await b.close()

    print("\n== v3.56.1 check ==")
    print(len(PASS), "passed,", len(FAIL), "failed")
    if FAIL:
        print("failed: " + " | ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
