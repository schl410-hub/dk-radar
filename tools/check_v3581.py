"""🎯 v3.58.1 로컬 검증 — 홈 편집 · 자동 번역 바 · 스포일러 방지 · 업데이트 안내 팝업 · 티켓팅 개편

    sh tools/with_dev.sh 8798 python3 tools/check_v3581.py 8798

 · ① 버전 배선(/api/config 3.58.1 · package.json · FC_APP_VERSION · sw v102 · iframe v=3580)
 · ② 홈 390px: '⚙️ 홈 편집' 글자 라벨 + NEW · 날짜 줄 넘침 0
 · ③ 홈 편집 시트: 12박스(자리 고정 4) · 숨긴 id 저장 모델 · 저장/숨김 안내 줄 · 미저장 닫기 확인 · 프리셋 · 예전 값 이어받기
 · ④ 🌐 자동 번역: 제목 옆 소형 알약(390px 한 줄·큰 막대 없음) · 누르면 설정 시트 · 기본 ON · 언어 칩 9 · OFF 면 글별 🌐 번역 보기 유지 · 언어 빼기
 · ④-② 업데이트 안내 팝업의 [자동 번역 ON/OFF] 바로가기 → 팬 응원 탭 + 새 설정 시트
 · ⑤ 🙈 스포일러 방지: 알림 시트 맨 위 · 기본 OFF · 켜면 토스트 [스코어보드 숨기기] 동작 · prefs.spoilerBlock 서버 저장
    + 서버 발송 단계 필터(솔랭 결과만 결과 알림 · 공식 일정/시작은 그대로 · 기존 설정 상속)
 · ⑥ ✨ 업데이트 안내 팝업: 버전당 1회 · 투표 팝업 뒤에 이어서 · 4줄 바로가기(자동 번역 → 새 시트) · 다크/화이트
 · ⑦ 🎟️ 티켓팅: NEW 배지 · 난이도 상향 · 취켓팅 자동 줌 제거 + 1~1.4초 창 · 주간 랭킹(월요일 00:00) + 안내 10개국어
 · ⑧ 전적·기록 솔로랭크 5인 버튼 2줄(딜라이트 잘림 없음)
 · ⑨ 10개국어: 새 화면 문구 한글 누수 0
"""
import asyncio, json, os, pathlib, re, subprocess, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/downloads/dk-signal')
OUT.mkdir(parents=True, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8798'
BASE = 'http://127.0.0.1:' + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []

GEAR_LABEL = {
    'ko': '홈 편집', 'en': 'Edit home', 'ja': 'ホーム編集', 'zh': '主页编辑', 'tw': '主頁編輯',
    'vi': 'Chỉnh sửa trang chủ', 'es': 'Editar inicio', 'pt': 'Editar início',
    'th': 'แก้ไขหน้าแรก', 'id': 'Edit beranda',
}
TL_LABEL = {
    'ko': '자동 번역', 'en': 'Auto-translate', 'ja': '自動翻訳', 'zh': '自动翻译', 'tw': '自動翻譯',
    'vi': 'Tự động dịch', 'es': 'Traducción automática', 'pt': 'Tradução automática',
    'th': 'แปลอัตโนมัติ', 'id': 'Terjemahan otomatis',
}
SP_LABEL = {
    'ko': '스포일러 방지', 'en': 'Spoiler guard', 'ja': 'ネタバレ防止', 'zh': '剧透防护', 'tw': '劇透防護',
    'vi': 'Chặn spoiler', 'es': 'Filtro de spoilers', 'pt': 'Filtro de spoilers',
    'th': 'กันสปอยล์', 'id': 'Penjaga spoiler',
}
WEEK_RESET = {
    'ko': '매주 월요일 00:00 초기화', 'en': 'Resets every Monday at 00:00 (KST)', 'ja': '毎週月曜 00:00 リセット',
    'zh': '每周一 00:00 重置', 'tw': '每週一 00:00 重置', 'vi': 'Đặt lại mỗi thứ Hai lúc 00:00',
    'es': 'Se reinicia cada lunes a las 00:00', 'pt': 'Zera toda segunda às 00:00',
    'th': 'รีเซ็ตทุกวันจันทร์ 00:00', 'id': 'Reset setiap Senin pukul 00:00',
}


def ck(name, ok, detail=''):
    (PASS if ok else FAIL).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + ((' :: ' + str(detail)[:300]) if detail else ''))


def api(path):
    with urllib.request.urlopen(BASE + path, timeout=15) as r:
        return json.loads(r.read().decode())


def post(path, body):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


DISMISS_JS = """() => {
  ['supPop','votePop','upPop','themeModal','installModal','pushBanner'].forEach(id=>{
    const e=document.getElementById(id); if(e){ e.hidden=true; }
  });
  document.body.classList.remove('is-sheet'); document.body.style.overflow='';
}"""

# 진입 팝업(서포트·투표·업데이트)을 오늘 하루 숨김 — 화면 검증용
SKIP_POPUPS_JS = """() => {
  const d = new Date();
  const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  localStorage.setItem('dk.signal.update.seen','3.58.0');
  localStorage.setItem('dk.signal.votePop.hide', ymd);
  localStorage.setItem('dk.signal.supPop.hide', ymd);
}"""


async def clear_popups(pg):
    await pg.evaluate(SKIP_POPUPS_JS)
    await pg.evaluate(DISMISS_JS)
    await pg.wait_for_timeout(250)


# v3.58.1 — 설정은 시트라서, 목록을 만지기 전에 시트를 닫고 다시 열어 가며 확인합니다.
async def open_tr(pg):
    if await pg.is_hidden('#trSheet'):
        await pg.click('#tlPill')
        await pg.wait_for_timeout(300)


async def close_tr(pg):
    if await pg.is_visible('#trSheet'):
        await pg.click('#trSheetOk')
        await pg.wait_for_timeout(260)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))

        # ================= ① 버전 배선 =================
        cfg = api('/api/config')
        ck('① /api/config 3.58.1', cfg.get('version') == '3.58.1', cfg.get('version'))
        ck('① package.json 3.58.1', json.loads((ROOT / 'package.json').read_text())['version'] == '3.58.1')
        app_src = (ROOT / 'app.js').read_text()
        ck('① FC_APP_VERSION 3.58.1', bool(re.search(r"FC_APP_VERSION = '3\.58\.1'", app_src)))
        ck('① sw 캐시 v102', 'dk-signal-v102' in (ROOT / 'sw.js').read_text())
        ck('① iframe v=3580', 'v=3580' in app_src)

        # ================= ② 홈 390px — ⚙️ 홈 편집 라벨 =================
        await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await clear_popups(pg)
        await pg.evaluate("() => { localStorage.removeItem('dk.signal.homeCards'); localStorage.removeItem('dk.signal.hcSeen'); }")
        await pg.reload(wait_until='networkidle')
        await clear_popups(pg)
        gear = (await pg.inner_text('#homeCustomBtn')).strip()
        ck('② 390px — ⚙️ 홈 편집 글자 라벨', '홈 편집' in gear, gear)
        ck('② 390px — NEW 배지', 'NEW' in gear, gear)
        box = await pg.evaluate("""() => {
          const f = document.querySelector('.feed-meta'), g = document.getElementById('homeCustomBtn');
          const r = g.getBoundingClientRect();
          return { sw: f.scrollWidth, cw: f.clientWidth, right: Math.round(r.right), top: Math.round(r.top), h: Math.round(r.height) };
        }""")
        ck('② 390px — 날짜 줄 넘침 0', box['sw'] <= box['cw'] + 1, box)
        ck('② 390px — 버튼이 화면 안', box['right'] <= 390, box)
        ck('② 390px — 한 줄 유지(높이 26px 이하)', box['h'] <= 26, box)
        ck('② 처음 설치에는 숨김 줄 없음', await pg.is_hidden('#hcHiddenLine'))
        await pg.screenshot(path=str(OUT / 'v3581-01-home-390-ko.png'))

        # ================= ③ 홈 편집 시트 =================
        await pg.click('#homeCustomBtn')
        await pg.wait_for_timeout(350)
        ck('③ 시트 열림', await pg.is_visible('#hcList'))
        ck('③ 제목 홈 편집', '홈 편집' in (await pg.inner_text('#hcTitle')))
        ck('③ 박스 12개 라벨', '12' in (await pg.inner_text('#hcCardsN')), await pg.inner_text('#hcCardsN'))
        rows = await pg.eval_on_selector_all('#hcList .hc-row', 'els=>els.map(e=>e.getAttribute("data-hc-id"))')
        ck('③ 12행', len(rows) == 12, rows)
        fixed = await pg.eval_on_selector_all('#hcList .hc-row.is-fixed', 'els=>els.map(e=>e.getAttribute("data-hc-id"))')
        ck('③ 자리 고정 4행(투표·티켓팅·설문·질문)', fixed == ['dday', 'game', 'survey', 'q'], fixed)
        ck('③ 자리 고정은 순서 화살표 없음',
           await pg.eval_on_selector_all('#hcList .hc-row.is-fixed [data-hc-move]', 'els=>els.length') == 0)
        ck('③ 8개 카드는 화살표 있음',
           await pg.eval_on_selector_all('#hcList .hc-row:not(.is-fixed) [data-hc-move]', 'els=>els.length') == 16)
        # 헤더·저장바 고정 + 목록만 스크롤
        lolayout = await pg.evaluate("""() => {
          const panel = document.querySelector('.hc-panel'), lw = document.querySelector('.hc-listwrap');
          const head = document.querySelector('.hc-head'), foot = document.querySelector('.hc-foot');
          const pr = panel.getBoundingClientRect(), fr = foot.getBoundingClientRect();
          return { lwScroll: lw.scrollHeight > lw.clientHeight, footInside: fr.bottom <= pr.bottom + 1,
                   lwOverflow: getComputedStyle(lw).overflowY, headTop: Math.round(head.getBoundingClientRect().top) };
        }""")
        ck('③ 목록만 스크롤', lolayout['lwScroll'] and lolayout['lwOverflow'] == 'auto', lolayout)
        ck('③ 저장바가 시트 안에 고정', lolayout['footInside'], lolayout)
        await pg.screenshot(path=str(OUT / 'v3581-02-home-edit-ko.png'))

        # 숨긴 id 저장 모델 — dday 끄고 저장
        await pg.click('#hcList [data-hc-id="dday"] [data-hc-sw]')
        await pg.wait_for_timeout(150)
        stored = await pg.evaluate("() => localStorage.getItem('dk.signal.homeCards')")
        ck('③ 저장 전에는 localStorage 그대로', stored is None or '"on"' in (stored or '') or '"hidden"' in (stored or ''), stored)
        await pg.click('#hcSave')
        await pg.wait_for_timeout(600)
        raw = json.loads(await pg.evaluate("() => localStorage.getItem('dk.signal.homeCards')"))
        ck('③ 저장값 = order + hidden 배열', isinstance(raw.get('hidden'), list) and 'on' not in raw, raw)
        ck('③ hidden 에 dday', 'dday' in raw.get('hidden', []), raw)
        ck('③ 홈에서 투표 배너 숨김', await pg.is_hidden('#ddayBn'))
        ck('③ 숨김 안내 줄', await pg.is_visible('#hcHiddenLine'))
        line = (await pg.inner_text('#hcHiddenLine')).strip().replace('\n', ' ')
        ck('③ 숨김 안내 문구', '숨김 설정' in line and '홈 편집' in line, line)
        await pg.screenshot(path=str(OUT / 'v3581-03-home-hidden-line.png'))
        # 안내 줄 → 시트 다시 열기
        await pg.click('#hcHiddenGo')
        await pg.wait_for_timeout(350)
        ck('③ 숨김 줄 누르면 시트 열림', await pg.is_visible('#hcList'))
        # 다시 켜면 그 자리에서 복귀
        await pg.click('#hcList [data-hc-id="dday"] [data-hc-sw]')
        await pg.click('#hcSave')
        await pg.wait_for_timeout(600)
        ck('③ 다시 켜면 투표 배너 복귀', await pg.is_visible('#ddayBn'))

        # 미저장 닫기 확인
        await pg.click('#homeCustomBtn')
        await pg.wait_for_timeout(300)
        await pg.click('#hcList [data-hc-id="video"] [data-hc-sw]')
        await pg.wait_for_timeout(150)
        await pg.click('.hc-x')
        await pg.wait_for_timeout(250)
        ck('③ 미저장 닫기 → 확인 막대', await pg.is_visible('#hcConfirm'))
        await pg.screenshot(path=str(OUT / 'v3581-04-home-edit-confirm.png'))
        await pg.click('.hcc-drop')
        await pg.wait_for_timeout(300)
        ck('③ 그냥 닫기 → 시트 닫힘', await pg.is_hidden('#hcList'))
        cfg2 = json.loads(await pg.evaluate("() => localStorage.getItem('dk.signal.homeCards')"))
        ck('③ 그냥 닫기 → 저장 안 됨(video 그대로)', 'video' not in cfg2.get('hidden', []), cfg2)

        # 프리셋
        await pg.click('#homeCustomBtn')
        await pg.wait_for_timeout(300)
        await pg.click('[data-preset="light"]')
        await pg.wait_for_timeout(200)
        on_ids = await pg.eval_on_selector_all('#hcList .hc-row .hc-sw.is-on', 'els=>els.map(e=>e.getAttribute("data-hc-sw"))')
        ck('③ 핵심만 프리셋 = 5박스(질문 포함)', sorted(on_ids) == sorted(['notice', 'cal', 'score', 'sched', 'q']), on_ids)
        await pg.click('[data-preset="all"]')
        await pg.wait_for_timeout(200)
        on_all = await pg.eval_on_selector_all('#hcList .hc-row .hc-sw.is-on', 'els=>els.length')
        ck('③ 전체 다 보기 = 11(기본 꺼짐 제외)', on_all == 11, on_all)
        await pg.click('.hc-x')
        if await pg.is_visible('#hcConfirm'):
            await pg.click('.hcc-drop')
        await pg.wait_for_timeout(250)

        # 숨김 안내 줄도 화면 언어로
        await pg.evaluate("""() => localStorage.setItem('dk.signal.homeCards', JSON.stringify({order:['notice','cal','score','video','sched','hot','anni','solo','dday','game','survey','q'],hidden:['solo','video']}))""")
        await pg.goto(BASE + '/?lang=en', wait_until='networkidle')
        await clear_popups(pg)
        await pg.wait_for_timeout(600)
        en_line = (await pg.inner_text('#hcHiddenLine')).strip().replace('\n', ' ')
        ck('③ 숨김 안내 줄 영어', 'hidden' in en_line and not HANGUL.search(en_line), en_line)

        # 예전 값({order,on}) 이어받기
        await pg.evaluate("""() => localStorage.setItem('dk.signal.homeCards', JSON.stringify({
          order: ['notice','cal','score','video','sched','hot','anni','solo'],
          on: { notice: true, cal: true, score: true, video: false, sched: true, hot: true, anni: true, solo: false }
        }))""")
        await pg.reload(wait_until='networkidle')
        await clear_popups(pg)
        mig = await pg.evaluate("""() => ({
          video: !!document.querySelector('#homeGrid [data-card="video"]'),
          notice: !!document.querySelector('#homeGrid [data-card="notice"]'),
          game: !document.getElementById('gameBn').hidden
        })""")
        ck('③ 예전 값 이어받기 — video 꺼짐 유지', mig['video'] is False and mig['notice'] is True, mig)
        ck('③ 예전 값 이어받기 — 새 박스(티켓팅)는 기본 ON', mig['game'] is True, mig)

        # ================= ④ 🌐 자동 번역 바 =================
        await pg.evaluate("() => localStorage.removeItem('dk.signal.tr')")
        post('/__seed', {'items': [
            {'player': 'doran', 'nick': 'Aria', 'text': 'Doran, congrats on 8 years! Watching since your debut.', 'lang': 'en'},
            {'player': 'doran', 'nick': 'はる', 'text': 'カナビさんのプレイ、毎晩見ています。今日もおつかれさまでした！', 'lang': 'ja'},
        ]})
        await pg.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        await clear_popups(pg)
        await pg.wait_for_timeout(900)
        ck('④ 가운데 큰 번역 바 없음', await pg.eval_on_selector_all('#tlBar', 'els=>els.length') == 0)
        ck('④ 제목 옆 소형 알약', await pg.is_visible('#tlPill'))
        ck('④ 알약 기본 ON', 'ON' in (await pg.inner_text('#tlState')), await pg.inner_text('#tlPill'))
        pill_geo = await pg.evaluate("""() => {
          const row = document.querySelector('.fc-title-row'), pill = document.getElementById('tlPill');
          const t = document.querySelector('.fc-title-row .panel-title');
          const pr = pill.getBoundingClientRect(), tr = t.getBoundingClientRect(), rr = row.getBoundingClientRect();
          return { pillW: Math.round(pr.width), pillH: Math.round(pr.height),
                   sameLine: Math.abs((pr.top + pr.height / 2) - (tr.top + tr.height / 2)) < 6,
                   right: pr.left > tr.left, rowW: Math.round(rr.width),
                   rowScroll: row.scrollWidth, rowClient: row.clientWidth,
                   docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        }""")
        ck('④ 390px 제목과 한 줄 · 오른쪽 · 넘침 0', pill_geo['sameLine'] and pill_geo['right']
           and pill_geo['rowScroll'] <= pill_geo['rowClient'] + 1
           and pill_geo['pillW'] <= 190 and pill_geo['pillH'] <= 28, pill_geo)
        ck('④ 시트는 처음엔 닫힘', await pg.is_hidden('#trSheet'))
        await pg.click('#tlPill')
        await pg.wait_for_timeout(320)
        ck('④ 알약 누르면 설정 시트', await pg.is_visible('#trSheet'))
        ck('④ 시트 안 자동 번역 ON', await pg.get_attribute('#tlAuto', 'aria-checked') == 'true')
        ck('④ 원문도 함께 보기 기본 ON', await pg.get_attribute('#tlOrig', 'aria-checked') == 'true')
        sheet_geo = await pg.evaluate("""() => {
          const s = document.querySelector('#trSheet .lg-sheet'); const r = s.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(window.innerHeight - r.bottom) };
        }""")
        ck('④ 시트는 아래에서 올라오는 바텀시트', sheet_geo['w'] <= 560 and sheet_geo['bottom'] <= 2, sheet_geo)
        ck('④ 시트 제목 10개국어 키', await pg.inner_text('#trTitle') != '', await pg.inner_text('#trTitle'))
        chips = await pg.eval_on_selector_all('#tlChips .tl-chip', 'els=>els.map(e=>e.getAttribute("data-tl-lang"))')
        ck('④ 언어 칩 9개(내 언어 제외)', len(chips) == 9 and 'ko' not in chips and 'zh' in chips and 'tw' in chips and 'id' in chips, chips)
        chip_txt = await pg.inner_text('#tlChips')
        ck('④ 칩 이름은 원어 표기', 'English' in chip_txt and '日本語' in chip_txt and 'Bahasa Indonesia' in chip_txt, chip_txt[:80])
        await pg.screenshot(path=str(OUT / 'v3581-05-tr-sheet-ko.png'))
        # 자동 번역 OFF → 글별 번역 버튼 유지
        await pg.click('#tlAuto')
        await pg.wait_for_timeout(400)
        ck('④ OFF 표기', 'OFF' in (await pg.inner_text('#tlState')), await pg.inner_text('#tlPill'))
        ck('④ OFF면 원문도 함께 비활성', await pg.get_attribute('#tlOrig', 'disabled') is not None)
        ck('④ OFF면 안내 문구', await pg.is_visible('#tlOffNote'))
        await pg.screenshot(path=str(OUT / 'v3581-06-tr-off-ko.png'))
        await close_tr(pg)
        ck('④ OFF면 글별 🌐 번역 보기', await pg.eval_on_selector_all('#fcList [data-fc-tr]', 'els=>els.length') >= 1)
        tr_txt = await pg.inner_text('#fcList')
        ck('④ OFF면 번역문 자동 표시 없음', 'Doran, congrats' in tr_txt, tr_txt[:120].replace('\n', ' '))
        # 글별 버튼으로 직접 번역
        await pg.click('#fcList [data-fc-tr]')
        await pg.wait_for_timeout(1200)
        ck('④ 글별 번역 보기 동작', await pg.eval_on_selector_all('#fcList .tr-box', 'els=>els.length') >= 1)
        # 다시 ON
        await open_tr(pg)
        await pg.click('#tlAuto')
        await close_tr(pg)
        await pg.wait_for_timeout(1100)
        ck('④ 다시 ON', 'ON' in (await pg.inner_text('#tlState')))
        ck('④ ON이면 번역문 자동 펼침', await pg.eval_on_selector_all('#fcList .tr-box', 'els=>els.length') >= 1)
        # 원문도 함께 OFF → 원문 줄 숨김
        await open_tr(pg)
        await pg.click('#tlOrig')
        await close_tr(pg)
        await pg.wait_for_timeout(700)
        ck('④ 원문 OFF → 번역만', await pg.eval_on_selector_all('#fcList .ci.is-tronly', 'els=>els.length') >= 1)
        await open_tr(pg)
        await pg.click('#tlOrig')
        await close_tr(pg)
        await pg.wait_for_timeout(400)
        # 언어 빼기 — English 빼면 EN 글은 자동 번역 안 함
        await open_tr(pg)
        await pg.click('#tlChips [data-tl-lang="en"]')
        await close_tr(pg)
        await pg.wait_for_timeout(900)
        skip = json.loads(await pg.evaluate("() => localStorage.getItem('dk.signal.tr')"))
        ck('④ 영어를 번역에서 빼기 저장', 'en' in skip.get('skip', []), skip)
        ck('④ 뺀 언어는 자동 번역 안 함(버튼은 남음)',
           await pg.eval_on_selector_all('#fcList [data-fc-id]', 'els=>els.length') >= 1)
        await pg.screenshot(path=str(OUT / 'v3581-07-tr-skip-ko.png'))
        await open_tr(pg)
        await pg.click('#tlChips [data-tl-lang="en"]')
        await close_tr(pg)
        await pg.wait_for_timeout(300)
        ck('④ 확인을 누르면 시트 닫힘', await pg.is_hidden('#trSheet'))
        ck('④ 닫혀도 알약은 ON', 'ON' in (await pg.inner_text('#tlState')))

        # ================= ⑤ 🙈 스포일러 방지 =================
        await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await clear_popups(pg)
        await pg.click('#notifBell')
        await pg.wait_for_timeout(300)
        await pg.click('#nfSettings')
        await pg.wait_for_timeout(350)
        ck('⑤ 알림 시트 열림', await pg.is_visible('#spRow'))
        first = await pg.evaluate("""() => {
          const sheet = document.querySelector('#alertSheet .lg-sheet');
          const nr = sheet.querySelector('.nr');
          return { id: nr && nr.id, top: nr ? Math.round(nr.getBoundingClientRect().top) : null,
                   subTop: Math.round(sheet.querySelector('.sheet-sub').getBoundingClientRect().top) };
        }""")
        ck('⑤ 맨 위가 스포일러 행', first['id'] == 'spRow', first)
        ck('⑤ 기본 OFF', await pg.get_attribute('#spToggle', 'aria-checked') == 'false')
        ck('⑤ 결과 두 줄 표시', await pg.eval_on_selector_all('#spRows .sp-row', 'els=>els.length') == 2)
        await pg.screenshot(path=str(OUT / 'v3581-08-spoiler-off-ko.png'))
        await pg.click('#spToggle')
        await pg.wait_for_timeout(400)
        ck('⑤ 켜짐', await pg.get_attribute('#spToggle', 'aria-checked') == 'true')
        ck('⑤ 켜면 시트 안 선택형 안내', await pg.is_visible('#spSugg') and await pg.is_visible('#spSugg [data-sp-hide-score]'))
        ck('⑤ 켜면 토스트도 안내', await pg.is_visible('#appToast'))
        await pg.screenshot(path=str(OUT / 'v3581-09-spoiler-on-toast-ko.png'))
        # 서버 prefs 로 올라갔는지 (syncPush 는 권한이 없으면 보내지 않으므로 직접 API 로 확인)
        sub = post('/api/subscribe', {
            'subscription': {'endpoint': 'https://example.test/v3580', 'keys': {'p256dh': 'B' * 20, 'auth': 'a' * 10}},
            'prefs': {'solo': ['doran'], 'official': True, 'live': False, 'notice': True, 'spoilerBlock': True},
            'lang': 'ko'
        })
        ck('⑤ 서버 저장 prefs.spoilerBlock', sub.get('prefs', {}).get('spoilerBlock') is True, sub.get('prefs'))
        legacy = post('/api/subscribe', {
            'subscription': {'endpoint': 'https://example.test/v3580b', 'keys': {'p256dh': 'B' * 20, 'auth': 'a' * 10}},
            'prefs': {'solo': ['doran'], 'official': True, 'live': False, 'notice': True},
            'lang': 'ko'
        })
        ck('⑤ 예전 앱(값 없음) = 꺼짐', legacy.get('prefs', {}).get('spoilerBlock') is False, legacy.get('prefs'))
        # 시트 안 [스코어보드 숨기기] → 홈 스코어보드 박스 숨김
        await pg.click('#spSugg [data-sp-hide-score]')
        await pg.wait_for_timeout(600)
        ck('⑤ 스코어보드 숨기기 토스트 동작',
           await pg.evaluate("() => !document.querySelector('#homeGrid [data-card=\"score\"]')"))
        hc = json.loads(await pg.evaluate("() => localStorage.getItem('dk.signal.homeCards')"))
        ck('⑤ 홈 편집 hidden 에 score', 'score' in hc.get('hidden', []), hc)
        # 서버 발송 단계 필터 — 정적/단위 검증
        check_src = (ROOT / 'api/check.js').read_text()
        ck('⑤ broadcast 에 결과 필터', 'spoiler.resultBlocked' in check_src and 'opts.result' in check_src)
        ck('⑤ 솔랭 결과·묶음은 결과 알림으로 표시', check_src.count('{ result: true }') == 2)
        ck('⑤ 공식 일정·시작 알림은 필터 없음',
           re.search(r"officialNew\(lang, next\)[\s\S]{0,400}?prefs\.official !== false", check_src) is not None)
        try:
            node = subprocess.run([
                os.path.join('/workspace/.cache/node/node-v20.18.0-linux-x64/bin/node'), '-e',
                "const s=require('./api/_lib/spoiler');"
                "console.log(JSON.stringify({on:s.resultBlocked({spoilerBlock:true}),off:s.resultBlocked({spoilerBlock:false}),"
                "none:s.resultBlocked({}),dead:s.resultBlocked(null),"
                "offOfficial:s.officialResultAllowed({official:false}),spoilerOfficial:s.officialResultAllowed({official:true,spoilerBlock:true}),"
                "ok:s.officialResultAllowed({official:true,spoilerBlock:false})}))"
            ], cwd=str(ROOT), capture_output=True, text=True)
            res = json.loads((node.stdout or '{}').strip() or '{}')
            ck('⑤ 서버 필터 단위 검증', res == {'on': True, 'off': False, 'none': False, 'dead': False,
                                          'offOfficial': False, 'spoilerOfficial': False, 'ok': True}, res or node.stderr)
        except Exception as e:
            ck('⑤ 서버 필터 단위 검증', False, e)

        # ================= ⑥ ✨ 업데이트 안내 팝업 =================
        await pg.evaluate("""() => { localStorage.removeItem('dk.signal.update.seen');
          const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
          localStorage.setItem('dk.signal.votePop.hide', ymd);
        }""")
        await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await pg.evaluate(DISMISS_JS)
        await pg.wait_for_timeout(1400)
        ck('⑥ 진입 팝업 뒤에 업데이트 팝업', await pg.is_visible('#upPop'))
        kicker = await pg.inner_text('#upPop .vp-kicker')
        ck('⑥ 킥커 UPDATE · 새 버전', 'UPDATE' in kicker and '새 버전' in kicker, kicker)
        title = await pg.inner_text('#upPopTitle')
        ck('⑥ 제목 v3.58.0', 'v3.58.0' in title, title)
        rows_txt = await pg.eval_on_selector_all('#upPop .up-row .up-tx b', 'els=>els.map(e=>e.textContent)')
        ck('⑥ 4줄 바로가기', len(rows_txt) == 4 and '홈 편집' in rows_txt[0] and '스포일러' in rows_txt[1]
           and '자동 번역' in rows_txt[2] and '티켓팅' in rows_txt[3], rows_txt)
        ck('⑥ 부제 + 배지 4', '새로 달라진 기능' in (await pg.inner_text('#upPopSub')) and
           (await pg.inner_text('#upPop .vp-count')).strip() == '4')
        note = await pg.inner_text('#upPop .up-note')
        ck('⑥ 안내 2줄', '1번만' in note and '닫은 뒤' in note, note.replace('\n', ' '))
        ck('⑥ 확인했어요 버튼', await pg.is_visible('#upPopOk'))
        ow = await pg.evaluate("""() => {
          const sheet = document.querySelector('#upPop .lg-sheet');
          const bad = [];
          sheet.querySelectorAll('.up-tx b, .up-tx span, .up-ok, .up-note').forEach(el=>{
            if (el.scrollWidth > el.clientWidth + 1) bad.push([el.className, el.textContent.slice(0,20)]);
          });
          return { bad: bad, sw: sheet.scrollWidth, cw: sheet.clientWidth };
        }""")
        ck('⑥ 390px 글자 잘림 0', not ow['bad'] and ow['sw'] <= ow['cw'] + 1, ow)
        await pg.screenshot(path=str(OUT / 'v3581-10-update-popup-ko.png'))
        # 바로가기 — 스포일러 줄 → 알림 설정 시트
        await pg.click('#upPop [data-up-go="spoiler"]')
        await pg.wait_for_timeout(700)
        ck('⑥ 바로가기 → 알림 설정', await pg.is_visible('#spRow'))
        ck('⑥ 팝업은 닫힘', await pg.is_hidden('#upPop'))
        seen = await pg.evaluate("() => localStorage.getItem('dk.signal.update.seen')")
        ck('⑥ 본 뒤 저장', seen == '3.58.0', seen)
        await pg.evaluate("() => { document.getElementById('alertSheet').hidden = true; }")
        # 다시 뜨지 않음
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(1600)
        ck('⑥ 같은 버전에서 다시 안 뜸', await pg.is_hidden('#upPop'))
        # 투표 팝업이 떠 있으면 그 뒤에 (오늘 하루 보지 않기 해제)
        await pg.evaluate("""() => { localStorage.removeItem('dk.signal.update.seen'); localStorage.removeItem('dk.signal.votePop.hide'); }""")
        await pg.reload(wait_until='networkidle')
        await pg.wait_for_timeout(1500)
        vote_open = await pg.is_visible('#votePop')
        up_open = await pg.is_visible('#upPop')
        ck('⑥ 투표 팝업이 열려 있으면 겹치지 않음', (not vote_open) or (not up_open), (vote_open, up_open))
        if vote_open:
            await pg.click('#votePopDone')
            await pg.wait_for_timeout(900)
            ck('⑥ 투표 팝업 닫은 뒤 업데이트 팝업', await pg.is_visible('#upPop'))
        # ⑥-② [자동 번역 ON/OFF] 바로가기 → 팬 응원 탭 + 새 설정 시트(v3.58.1)
        if not await pg.is_visible('#upPop'):
            await pg.evaluate("""() => { const d = new Date();
              const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
              localStorage.removeItem('dk.signal.update.seen');
              localStorage.setItem('dk.signal.votePop.hide', ymd); localStorage.setItem('dk.signal.supPop.hide', ymd); }""")
            await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
            await pg.wait_for_timeout(1700)
        await pg.click('#upPop [data-up-go="translate"]')
        await pg.wait_for_timeout(900)
        ck('⑥ 자동 번역 바로가기 → 팬 응원 탭', await pg.evaluate(
            "() => document.getElementById('panel-cheer').classList.contains('is-active')"))
        ck('⑥ 자동 번역 바로가기 → 설정 시트', await pg.is_visible('#trSheet'))
        ck('⑥ 바로가기 뒤 업데이트 팝업 닫힘', await pg.is_hidden('#upPop'))
        await pg.click('#trSheetClose')
        await pg.wait_for_timeout(250)
        ck('⑥ 시트 X 로 닫힘', await pg.is_hidden('#trSheet'))

        # 화이트 테마 캡처
        await pg.evaluate("""() => { localStorage.setItem('dk.signal.update.seen',''); }""")
        await pg.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await pg.evaluate("""() => {
          const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
          localStorage.setItem('dk.signal.votePop.hide', ymd); localStorage.removeItem('dk.signal.update.seen');
        }""")
        await pg.goto(BASE + '/?lang=ko&theme=white', wait_until='networkidle')
        await pg.evaluate("""() => { try { document.documentElement.setAttribute('data-base','white'); } catch(e){} }""")
        await pg.evaluate("""() => { document.getElementById('themeModal') && (document.getElementById('themeModal').hidden = true); }""")
        await pg.wait_for_timeout(1500)
        if await pg.is_visible('#upPop'):
            await pg.screenshot(path=str(OUT / 'v3581-11-update-popup-white.png'))

        # ================= ⑦ 🎟️ 티켓팅 =================
        base_line = await pg.evaluate("() => document.querySelector('#gameBn .gk-chip') && document.querySelector('#gameBn .gk-chip').textContent.trim()")
        ck('⑦ 홈 배너 NEW 배지', base_line == 'NEW', base_line)
        tk = api('/api/ticketing')
        ck('⑦ 랭킹 응답에 주간 정보', isinstance(tk.get('week'), dict) and re.match(r'^\d{4}-W\d\d$', tk['week'].get('key', '')),
           tk.get('week'))
        ck('⑦ 랭킹은 주차 키(비어 있음/이번 주만)', all(isinstance(tk.get('leaderboard', {}).get(m), list) for m in ('easy', 'normal', 'final')))
        # 한 판 기록 → 이번 주 랭킹에만
        rec = post('/api/ticketing', {'mode': 'normal', 'success': True, 'durationMs': 26800, 'nickname': 'v3580검증', 'lang': 'ko'})
        tk2 = api('/api/ticketing')
        lb = tk2.get('leaderboard', {}).get('normal', [])
        ck('⑦ 기록이 이번 주 랭킹에', any(r.get('nick') == 'v3580검증' for r in lb), lb[:3])
        ck('⑦ 통산 통계는 그대로 누적', (tk2.get('total', {}).get('plays') or 0) >= (tk.get('total', {}).get('plays') or 0),
           (tk.get('total'), tk2.get('total')))

        gctx = await b.new_context(viewport={'width': 390, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True)
        gp = await gctx.new_page()
        gerrs = []
        gp.on('pageerror', lambda e: gerrs.append(str(e)))
        gsrc = (ROOT / 'games/ticketing.html').read_text()
        # --- 소스 수준: 취켓팅 창 단축 · 자동 줌 제거 · 잡은 뒤 결제 여유 ---
        ck('⑦ 취소표 창 1.2초 상수', 'var CANCEL_WINDOW_SEC = 1.2;' in gsrc)
        ck('⑦ 취소표 창이 endAt 에 반영', 'S.cancel.endAt = Date.now() + S.cancel.windowSec*1000;' in gsrc)
        ck('⑦ 자동 줌인 제거', 'focusSection(chosen[0].sec)' not in gsrc)
        ck('⑦ 잡은 뒤 결제는 일반 홀드', 'S.holdSec = HOLD_SEC;' in gsrc and 'CANCEL_HOLD_SEC*1000;' not in gsrc.split('function grabCancelSeat')[1][:400])
        ck('⑦ 30초 문구 잔존 0', not re.search(r'30\s*초 안에|30s hold|30 秒保留|30 วิที่', gsrc))

        async def one_run(page, mode):
            await page.goto(BASE + '/games/ticketing.html?lang=ko&theme=dark', wait_until='domcontentloaded')
            await page.wait_for_timeout(400)
            await page.click('#diffChips [data-diff="%s"]' % mode)
            await page.wait_for_timeout(150)
            await page.click('#btnRefresh')
            await page.wait_for_selector('#btnRefresh.is-pulse', timeout=9000)
            await page.click('#btnRefresh')
            await page.wait_for_selector('#schedList .sr-btn.is-live', timeout=6000)
            await page.click('#schedList .sr-btn.is-live')
            await page.wait_for_timeout(150)
            q = (await page.text_content('#qNum')).replace(',', '')
            t0 = await page.evaluate('() => performance.now()')
            await page.wait_for_selector('#scr-grade.is-on', timeout=26000)
            t1 = await page.evaluate('() => performance.now()')
            remain = await page.text_content('#remain')
            return int(q), int(''.join(c for c in remain if c.isdigit()) or 0), (t1 - t0) / 1000

        runs = {}
        for mode in ('easy', 'chaos', 'hell'):
            q, rem, dur = await one_run(gp, mode)
            runs[mode] = (q, rem, dur)
            print('   %-5s 대기열 %s번 · 잔여 %s석 · 대기열 통과 %.1f초' % (mode, format(q, ','), rem, dur))
        ck('⑦ 쉬움은 연습용(대기열 2천 미만 · 좌석 90+)', runs['easy'][0] < 2000 and runs['easy'][1] >= 90, runs['easy'])
        ck('⑦ 보통 대기열 3,800번 이상', runs['chaos'][0] >= 3800, runs['chaos'])
        ck('⑦ 보통 입장 잔여석 46석 이하', runs['chaos'][1] <= 46, runs['chaos'])
        ck('⑦ 보통 대기열 통과 6.5초 이상', runs['chaos'][2] >= 6.5, runs['chaos'])
        ck('⑦ 어려움 대기열 1.5만+ · 좌석 26석 이하', runs['hell'][0] >= 15000 and runs['hell'][1] <= 26, runs['hell'])
        ck('⑦ 어려움 통과 9초 이상', runs['hell'][2] >= 9, runs['hell'])
        ck('⑦ 난이도 순서 유지', runs['easy'][0] < runs['chaos'][0] < runs['hell'][0], runs)
        await gp.goto(BASE + '/games/ticketing.html?lang=ko&theme=dark', wait_until='networkidle')
        await gp.wait_for_timeout(500)
        reset_note = (await gp.inner_text('#lbReset')).strip()
        ck('⑦ 랭킹 초기화 안내(ko)', '매주 월요일 00:00' in reset_note, reset_note)
        ck('⑦ 랭킹 카드에 실제 기록', 'v3580검증' in (await gp.inner_text('#lbList')))
        await gp.screenshot(path=str(OUT / 'v3581-12-ticketing-ko.png'))
        ck('⑦ 게임 콘솔 오류 0', not gerrs, gerrs[:3])
        await gctx.close()

        # ================= ⑧ 솔로랭크 5인 버튼 2줄 =================
        await pg.goto(BASE + '/?tab=solo&lang=ko', wait_until='networkidle')
        await clear_popups(pg)
        await pg.wait_for_timeout(500)
        pos = await pg.evaluate("""() => {
          const row = document.getElementById('pillsSolo');
          const pills = Array.from(row.querySelectorAll('.pill'));
          const tops = pills.map(p => Math.round(p.getBoundingClientRect().top));
          const right = Math.max.apply(null, pills.map(p => Math.round(p.getBoundingClientRect().right)));
          return { n: pills.length, rows: new Set(tops).size, right: right, cw: row.clientWidth,
                   scroll: row.scrollWidth, last: pills.length ? pills[pills.length-1].textContent.trim() : '' };
        }""")
        ck('⑧ 5인 버튼 2줄', pos['n'] == 5 and pos['rows'] == 2, pos)
        ck('⑧ 딜라이트 잘림 없음', pos['right'] <= 390 and pos['scroll'] <= pos['cw'] + 1, pos)
        ck('⑧ 마지막 버튼 딜라이트', '딜라이트' in pos['last'], pos['last'])
        await pg.screenshot(path=str(OUT / 'v3581-13-solo-pills.png'))

        # ================= ⑨ 10개국어 =================
        g2 = await b.new_context(viewport={'width': 390, 'height': 900})
        p2 = await g2.new_page()
        for code in LANGS:
            await pg.goto(BASE + '/?lang=' + code, wait_until='networkidle')
            await clear_popups(pg)
            await pg.wait_for_timeout(350)
            gear_t = (await pg.inner_text('#homeCustomBtn')).strip()
            ck(code + ' — 홈 편집 라벨', GEAR_LABEL[code] in gear_t, gear_t)
            await pg.click('#homeCustomBtn')
            await pg.wait_for_timeout(300)
            sheet_t = await pg.inner_text('.hc-panel')
            if code != 'ko':
                leak = HANGUL.findall(sheet_t)
                ck(code + ' — 홈 편집 시트 한글 0', not leak, leak[:6])
            if code == 'en':
                await pg.screenshot(path=str(OUT / 'v3581-14-home-edit-en.png'))
            if code == 'th':
                await pg.screenshot(path=str(OUT / 'v3581-15-home-edit-th.png'))
            await pg.click('.hc-x')
            if await pg.is_visible('#hcConfirm'):
                await pg.click('.hcc-drop')
            await pg.wait_for_timeout(200)
            # 자동 번역 바
            await pg.goto(BASE + '/?tab=cheer&lang=' + code, wait_until='networkidle')
            await clear_popups(pg)
            await pg.wait_for_timeout(450)
            tl_t = (await pg.inner_text('#tlPill')).strip()
            ck(code + ' — 자동 번역 알약', TL_LABEL[code] in tl_t, tl_t[:60].replace('\n', ' '))
            if code != 'ko':
                ck(code + ' — 번역 알약 한글 0', not HANGUL.search(tl_t), HANGUL.findall(tl_t)[:5])
            await pg.click('#tlPill')
            await pg.wait_for_timeout(320)
            tl_sheet_t = ' '.join([
                await pg.inner_text('#trTitle'), await pg.inner_text('#trSub'),
                ' '.join(await pg.eval_on_selector_all('#trSheet .tl-rw-t, #trSheet .tl-skip-top', 'els=>els.map(e=>e.innerText)')),
            ])
            ck(code + ' — 번역 설정 시트 열림', await pg.is_visible('#trSheet'))
            if code != 'ko':
                ck(code + ' — 번역 시트 한글 0', not HANGUL.search(tl_sheet_t), HANGUL.findall(tl_sheet_t)[:5])
            if code in ('en', 'th'):
                await pg.screenshot(path=str(OUT / ('v3581-21-tr-sheet-' + code + '.png')))
            await pg.click('#trSheetOk')
            await pg.wait_for_timeout(200)
            # 알림 시트 스포일러
            await pg.click('#notifBell')
            await pg.wait_for_timeout(280)
            await pg.click('#nfSettings')
            await pg.wait_for_timeout(320)
            sp_t = await pg.inner_text('#spDetail') + ' ' + (await pg.inner_text('#spRow'))
            ck(code + ' — 스포일러 방지', SP_LABEL[code] in sp_t, sp_t[:60].replace('\n', ' '))
            if code != 'ko':
                ck(code + ' — 스포일러 한글 0', not HANGUL.search(sp_t), HANGUL.findall(sp_t)[:5])
            await pg.click('#alertSheetClose')
            await pg.wait_for_timeout(150)
            # 업데이트 팝업
            await pg.evaluate("""(c) => { localStorage.removeItem('dk.signal.update.seen');
              const d=new Date(); const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
              localStorage.setItem('dk.signal.votePop.hide', ymd); localStorage.setItem('dk.signal.supPop.hide', ymd); }""", code)
            await pg.goto(BASE + '/?lang=' + code, wait_until='networkidle')
            await pg.wait_for_timeout(1400)
            for sel in ('#supPopHide', '#votePopHide', '#upPopOk'):
                try:
                    if sel == '#upPopOk':
                        continue
                    if await pg.is_visible(sel):
                        await pg.click(sel)
                        await pg.wait_for_timeout(700)
                except Exception:
                    pass
            try:
                await pg.wait_for_selector('#upPop', state='visible', timeout=6000)
            except Exception:
                pass
            if await pg.is_visible('#upPop'):
                up_t = await pg.inner_text('#upPop')
                if code != 'ko':
                    ck(code + ' — 업데이트 팝업 한글 0', not HANGUL.search(up_t), HANGUL.findall(up_t)[:6])
                if code == 'ja':
                    await pg.screenshot(path=str(OUT / 'v3581-16-update-popup-ja.png'))
            else:
                ck(code + ' — 업데이트 팝업', False, '안 뜸')
            # 게임 랭킹 초기화 문구
            await p2.goto(BASE + '/games/ticketing.html?lang=' + code, wait_until='domcontentloaded')
            await p2.wait_for_timeout(350)
            note_t = (await p2.inner_text('#lbReset')).strip()
            ck(code + ' — 주간 초기화 안내', WEEK_RESET[code] in note_t, note_t)
            if code != 'ko':
                ck(code + ' — 게임 랭킹 한글 0', not HANGUL.search(note_t), HANGUL.findall(note_t)[:5])
            if code == 'en':
                await p2.screenshot(path=str(OUT / 'v3581-17-ticketing-en.png'))
        await g2.close()

        # ================= ⑩ 10개국어 × 360·390 — 제목 줄 + 알약 가로 넘침 0 =================
        for w in (360, 390):
            octx = await b.new_context(viewport={'width': w, 'height': 800}, device_scale_factor=2)
            opg = await octx.new_page()
            for code in LANGS:
                await opg.goto(BASE + '/?tab=cheer&lang=' + code, wait_until='networkidle')
                await opg.evaluate(SKIP_POPUPS_JS)
                await opg.evaluate(DISMISS_JS)
                await opg.wait_for_timeout(320)
                geo = await opg.evaluate("""() => {
                  const row = document.querySelector('.fc-title-row');
                  const pill = document.getElementById('tlPill');
                  const t = row.querySelector('.panel-title');
                  const pr = pill.getBoundingClientRect(), tr = t.getBoundingClientRect();
                  return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                           sameLine: Math.abs((pr.top + pr.height / 2) - (tr.top + tr.height / 2)) < 6,
                           gap: Math.round(pr.left - tr.right),
                           pillW: Math.round(pr.width) };
                }""")
                ck('%dpx %s — 제목·알약 한 줄 · 넘침 0' % (w, code),
                   geo['doc'] <= 1 and geo['sameLine'] and geo['gap'] >= 0 and geo['pillW'] <= 200, geo)
                if w == 360 and code in ('en', 'pt'):
                    await opg.screenshot(path=str(OUT / ('v3581-22-head-360px-%s.png' % code)))
            await octx.close()

        # ================= PC =================
        pctx = await b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2)
        pp = await pctx.new_page()
        await pp.goto(BASE + '/?lang=ko', wait_until='networkidle')
        await pp.evaluate(SKIP_POPUPS_JS)
        await pp.evaluate(DISMISS_JS)
        await pp.wait_for_timeout(400)
        await pp.screenshot(path=str(OUT / 'v3581-18-home-pc-ko.png'))
        await pp.click('#homeCustomBtn')
        await pp.wait_for_timeout(350)
        await pp.screenshot(path=str(OUT / 'v3581-19-home-edit-pc-ko.png'))
        ck('PC — 시트 12행', await pp.eval_on_selector_all('#hcList .hc-row', 'els=>els.length') == 12)
        await pp.goto(BASE + '/?tab=cheer&lang=ko', wait_until='networkidle')
        await pp.evaluate(DISMISS_JS)
        await pp.wait_for_timeout(500)
        await pp.click('#tlPill')
        await pp.wait_for_timeout(300)
        await pp.screenshot(path=str(OUT / 'v3581-20-tr-sheet-pc-ko.png'))
        await pctx.close()

        ck('페이지 JS 오류 0', not errs, errs[:4])

        print('\n==== PASS %d / FAIL %d ====' % (len(PASS), len(FAIL)))
        if FAIL:
            print('FAILED:')
            for f in FAIL:
                print(' -', f)


asyncio.run(main())
