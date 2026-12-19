"""딮기 시그널 v3.67.28 로컬 E2E — 알림 진단 박스(서버 명단 dk:subs) · 앱 닫고 10초 뒤 테스트

    python3 tools/e2e_push_diag_v36728.py          (이 스크립트가 로컬 dev 서버를 직접 띄우고 내립니다)

브라우저의 PushSubscription 은 가짜로 바꾸고, /api/config · /api/subscribe 응답만 갈아끼워
app.js 의 실제 코드 경로(openAlertSheet · refreshPushDiag · pushDiagFixNow · sendTest(10000))를 그대로 태웁니다.

검증
  ① registered : 시트를 열면 GET(truth=1) → 민트 ✓ 박스 + 켜진 알림 요약 + 마지막 확인: 방금
  ② 10초 테스트 : [앱 닫고 10초 뒤 테스트] → POST {action:'test', delayMs:10000} · 안내·완료 문구 · 정본 재동기화(force)
  ③ missing    : 경고 박스 + [지금 다시 등록] → force:true POST (같은 endpoint 유지 · 구독 교체 없음) → 박스 갱신
  ④ gone(410)  : 경고 박스 + [지금 다시 등록] → unsubscribe → subscribe → POST → 박스 갱신
  ⑤ nosub      : 권한 default · 구독 없음 → 경고 박스 → [지금 다시 등록] → 권한 요청·구독 → 박스 갱신
  ⑥ denied     : 권한 꺼짐 → 경고 박스 안내만(버튼 없음)
  ⑦ 언어 변경  : 시트를 연 채 영어로 바꾸면 박스 문구도 영어로 다시 그려짐(추가 요청 없음)
  ⑧ 스크린샷   : 다크/화이트 · 모바일/PC
"""
import asyncio, json, os, socket, subprocess, time, sys, urllib.parse
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
PUBKEY = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U"
SHOT_DIR = "/workspace/tmp/diag-v36728-shots"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail else ""))


def port_open(port=8765):
    s = socket.socket()
    s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port))
        return True
    except Exception:
        return False
    finally:
        s.close()


def start_server():
    if port_open():
        return None
    env = dict(os.environ, DK_FIXTURE="none", DK_ALLOW_MEMORY_STORE="1",
               PATH="/workspace/.node/bin:/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-pushdiag.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


def fake_push_js(initial_ep, permission):
    return r"""
(() => {
  window.__unsubCalls = 0;
  window.__subscribeCalls = 0;
  window.__initialEp = %s;
  window.__perm = %s;
  function mkSub(endpoint) {
    return {
      endpoint: endpoint,
      toJSON() { return { endpoint: endpoint, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }; },
      unsubscribe() { window.__unsubCalls++; window.__sub = null; return Promise.resolve(true); }
    };
  }
  window.__mkSub = mkSub;
  window.__sub = window.__initialEp ? mkSub(window.__initialEp) : null;
  const reg = {
    pushManager: {
      getSubscription() { return Promise.resolve(window.__sub); },
      subscribe() {
        window.__subscribeCalls++;
        window.__sub = window.__mkSub('https://push.example/fresh-' + window.__subscribeCalls);
        return Promise.resolve(window.__sub);
      }
    },
    showNotification() { return Promise.resolve(); },
    update() { return Promise.resolve(); }
  };
  const fakeSW = {
    ready: Promise.resolve(reg),
    controller: null,
    getRegistration() { return Promise.resolve(reg); },
    register() { return Promise.resolve(reg); },
    addEventListener() {},
    removeEventListener() {}
  };
  try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get() { return fakeSW; } }); } catch (e) {}
  try {
    Object.defineProperty(Notification, 'permission', { configurable: true, get() { return window.__perm; } });
    Notification.requestPermission = function () {
      window.__perm = 'granted';
      if (window.__sub === null && window.__pendingPerm) { /* noop */ }
      return Promise.resolve('granted');
    };
  } catch (e) {}
  /* 앱을 열 때 자동 점검(verifyPush)이 먼저 돌지 않게: 지금 endpoint 를 오늘 이미 확인한 것으로 */
  try {
    if (window.__initialEp) {
      localStorage.setItem('dk.signal.push.verify.v2', JSON.stringify({ ep: window.__initialEp, at: Date.now() }));
    }
  } catch (e) {}
})();
""" % (json.dumps(initial_ep), json.dumps(permission))


ALL_ON_PREFS = {"solo": ["doran", "kanavi", "showmaker", "smash", "delight"],
                "show": ["doran", "kanavi", "showmaker", "smash", "delight"],
                "official": True, "live": True, "notice": True, "spoilerBlock": False}


class S:
    """가짜 서버 상태: 정본(dk:subs) · 사본(copy) · 만료(gone) · 테스트 요청 기록"""
    def __init__(self, initial_ep, registered, gone=False, prefs=None):
        self.initial_ep = initial_ep
        self.canon = {}            # id(endpoint) -> prefs
        self.copy = set()          # 사본이 있는 endpoint
        self.gone = set()
        self.ep_prefs = {}
        if initial_ep:
            self.copy.add(initial_ep)
            self.ep_prefs[initial_ep] = prefs or dict(ALL_ON_PREFS)
            if registered:
                self.canon[initial_ep] = self.ep_prefs[initial_ep]
            if gone:
                self.gone.add(initial_ep)
        self.gets = []
        self.posts = []
        self.tests = []
        self.test_delay_reply = 0.0


async def wait_for(page, expr, timeout=15.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = await page.evaluate(expr)
            if v:
                return v
        except Exception:
            pass
        await page.wait_for_timeout(140)
    return None


async def hide_popups(page):
    await page.evaluate("document.querySelectorAll('.lg-modal').forEach(function (m) { if (m.id !== 'alertSheet' && m.id !== 'notifHub') m.hidden = true; });")
    await page.wait_for_timeout(80)


async def shot(page, name):
    await hide_popups(page)
    await page.screenshot(path=os.path.join(SHOT_DIR, name))


async def open_sheet(page):
    # 첫 방문 안내 팝업(서포트·투표·업뎃)이 시트 위에 뜨면 스크린샷을 가리므로 닫아 둡니다
    await hide_popups(page)
    await page.evaluate("document.querySelector('#notifBell').click()")
    await wait_for(page, "!document.querySelector('#notifHub').hidden")
    await page.evaluate("document.querySelector('#nfSettings').click()")
    await wait_for(page, "!document.querySelector('#alertSheet').hidden")
    await wait_for(page, "window.DKPUSH && window.DKPUSH.diag && window.DKPUSH.diag.state().state !== 'loading'")
    await page.wait_for_timeout(120)


async def wire_routes(page, st):
    async def on_config(route):
        try:
            resp = await route.fetch()
            body = await resp.json()
        except Exception:
            body = {}
        body["ok"] = True
        body.setdefault("push", {})
        body["push"]["ready"] = True
        body["push"]["publicKey"] = PUBKEY
        body.setdefault("store", {})
        body["store"]["durable"] = True
        await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))

    async def on_subscribe(route):
        req = route.request
        url = req.url
        method = req.method
        if method == "GET":
            q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            ep = (q.get("endpoint") or [""])[0]
            truth = (q.get("truth") or [""])[0] == "1"
            st.gets.append({"ep": ep, "truth": truth})
            if ep in st.gone:
                body = {"ok": True, "registered": ep in st.canon, "gone": True, "status": "gone",
                        "id": "x", "prefs": st.canon.get(ep), "total": len(st.canon), "durable": True}
            elif ep in st.canon:
                body = {"ok": True, "registered": True, "gone": False, "status": "registered",
                        "id": "x", "prefs": st.canon[ep], "total": len(st.canon), "durable": True}
            else:
                body = {"ok": True, "registered": False, "gone": False, "status": "missing",
                        "id": "x", "prefs": None, "total": len(st.canon), "durable": True}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            return
        try:
            data = json.loads(req.post_data or "{}")
        except Exception:
            data = {}
        sub = data.get("subscription") or {}
        ep = sub.get("endpoint") or data.get("endpoint") or ""
        if data.get("action") == "test":
            st.tests.append(data)
            if st.test_delay_reply:
                await asyncio.sleep(st.test_delay_reply)
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                {"ok": True, "sent": True, "delayMs": data.get("delayMs", 0), "broadcast": False}))
            return
        if method == "DELETE":
            st.posts.append({"method": "DELETE", "ep": ep})
            st.canon.pop(ep, None)
            st.copy.discard(ep)
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                {"ok": True, "removed": True, "total": len(st.canon)}))
            return
        force = data.get("force") is True
        st.posts.append({"method": "POST", "ep": ep, "force": force, "prefs": data.get("prefs")})
        prefs = data.get("prefs") or dict(ALL_ON_PREFS)
        prev = st.ep_prefs.get(ep)
        st.ep_prefs[ep] = prefs
        if force:
            st.canon[ep] = prefs
            st.copy.add(ep)
            st.gone.discard(ep)
        else:
            # 사본이 이미 있는 기기의 '같은 내용' POST 는 실제로는 '변화 없음'으로 빠집니다(정본에 못 넣음).
            # 내용이 바뀌었으면(토글 변경) 실제 서버처럼 정본을 읽어 고칩니다.
            if ep not in st.copy or prefs != prev:
                st.canon[ep] = prefs
                st.copy.add(ep)
        await route.fulfill(status=200, content_type="application/json", body=json.dumps(
            {"ok": True, "id": "x", "created": ep not in st.canon, "total": len(st.canon), "durable": True,
             "pushReady": True}))

    await page.route("**/api/config**", on_config)
    await page.route("**/api/subscribe**", on_subscribe)


async def boot(pw, initial_ep, registered, gone=False, permission="granted", prefs=None, viewport=None, theme=None, storage=None):
    st = S(initial_ep, registered, gone, prefs)
    browser = await pw.chromium.launch(args=["--no-sandbox"])
    ctx = await browser.new_context(viewport=viewport or {"width": 390, "height": 844}, locale="ko-KR")
    page = await ctx.new_page()
    await page.add_init_script(fake_push_js(initial_ep, permission))
    if storage:
        await page.add_init_script("try { var s = %s; Object.keys(s).forEach(function (k) { localStorage.setItem(k, s[k]); }); } catch (e) {}" % json.dumps(storage))
    if theme:
        await page.add_init_script("try { localStorage.setItem('dk.signal.theme.base', %s); } catch (e) {}" % json.dumps(theme))
    await wire_routes(page, st)
    await page.goto(BASE + "/index.html", wait_until="domcontentloaded")
    await wait_for(page, "window.DKPUSH && window.DKPUSH.diag && window.DKPS")
    await wait_for(page, "document.querySelector('#alertSheet')")
    return browser, ctx, page, st


async def case_registered_and_test10(pw):
    browser, ctx, page, st = await boot(pw, 'https://push.example/reg-1', True)
    st.test_delay_reply = 0.9
    await open_sheet(page)
    box = await page.evaluate("(() => { const b = document.querySelector('#pushDiag'); return { hidden: b.hidden, mode: b.getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent, subHidden: document.querySelector('#pushDiagSub').hidden, actHidden: document.querySelector('#pushDiagAct').hidden, ico: document.querySelector('#pushDiagIco').textContent }; })()")
    ck("[registered] 시트를 열면 GET truth=1 로 정본 명단 확인", len(st.gets) >= 1 and st.gets[-1]["truth"] is True and st.gets[-1]["ep"] == 'https://push.example/reg-1', st.gets[-1:])
    ck("[registered] 민트 ✓ 박스 · 제목", box["hidden"] is False and box["mode"] == "ok" and box["ico"] == "✓" and box["title"] == "서버 명단(dk:subs) 등록 확인됨", box)
    ck("[registered] 켜진 알림 요약 + 마지막 확인: 방금", "모두 ON" in box["sub"] and "마지막 확인: 방금" in box["sub"] and box["subHidden"] is False, box["sub"])
    ck("[registered] [지금 다시 등록] 버튼 숨김", box["actHidden"] is True, box["actHidden"])

    # 10초 테스트 버튼 · 안내 문구
    b10 = await page.evaluate("(() => { const b = document.querySelector('#test10Btn'); const h = document.querySelector('#test10Hint'); const r = b.getBoundingClientRect(); const r2 = document.querySelector('#testBtn').getBoundingClientRect(); return { exists: !!b, label: b.textContent, hint: h.textContent, w: r.width, h: r.height, x: r.x, y: r.y, x2: r2.x, y2: r2.y }; })()")
    ck("[test10] 버튼 문구 · 안내 문구", b10["exists"] and b10["label"] == "앱 닫고 10초 뒤 테스트" and "앱을 닫고 화면을 꺼도 내 폰 1대에만" in b10["hint"], b10)
    ck("[test10] 두 버튼이 한 줄에 나란히(같은 y · 오른쪽이 10초)", abs(b10["y"] - b10["y2"]) < 2 and b10["x"] > b10["x2"], {"x": b10["x"], "x2": b10["x2"], "y": b10["y"], "y2": b10["y2"]})

    await page.evaluate("document.querySelector('#test10Btn').click()")
    await page.wait_for_timeout(350)
    note_during = await page.evaluate("document.querySelector('#testNote').textContent")
    ck("[test10] 누르는 즉시 안내 문구(10초 뒤 · 앱 닫고 화면 꺼도)", "10초 뒤에 이 폰 1대에만" in note_during and "앱을 닫고 화면을 꺼도" in note_during, note_during)
    await wait_for(page, "true", timeout=0.1)
    ok = await wait_for(page, "document.querySelector('#testNote').textContent.indexOf('테스트 알림을 보냈어요') > -1", 6)
    ck("[test10] POST {action:'test', delayMs:10000}", len(st.tests) == 1 and st.tests[0].get("delayMs") == 10000 and st.tests[0].get("action") == "test", st.tests)
    ck("[test10] 응답 뒤 완료 문구", bool(ok), await page.evaluate("document.querySelector('#testNote').textContent"))
    await page.wait_for_timeout(250)
    ck("[test10] 성공 뒤 정본 재동기화(force POST)", any(p.get("force") for p in st.posts if p.get("method") == "POST"), st.posts[-2:])
    # 시트가 열려 있으면 박스가 다시 조회됨
    await page.wait_for_timeout(250)
    ck("[test10] 성공 뒤 박스 재조회", st.gets[-1]["ep"] == 'https://push.example/reg-1' and len(st.gets) >= 2, len(st.gets))

    # ⑦ 언어 변경 — 요청 없이 박스 문구만 영어로
    gets_before = len(st.gets)
    await page.evaluate("window.I18N.setLang('en', { persist: false })")
    await page.wait_for_timeout(350)
    en = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent, btn: document.querySelector('#test10Btn').textContent, hint: document.querySelector('#test10Hint').textContent })")
    ck("[lang] 시트를 연 채 영어로 바꾸면 박스·버튼 문구도 영어", en["title"] == "Confirmed on the server list (dk:subs)" and "Last checked:" in en["sub"] and en["btn"] == "Close app, test in 10s" and ("10-second test" in en["hint"]), en)
    ck("[lang] 언어 변경은 새 GET 요청 없이 다시 그림", len(st.gets) == gets_before, (len(st.gets), gets_before))
    await page.evaluate("window.I18N.setLang('ko', { persist: false })")
    await page.wait_for_timeout(250)

    os.makedirs(SHOT_DIR, exist_ok=True)
    await shot(page, "m-dark-ok.png")
    # 화이트 테마
    await page.evaluate("document.documentElement.setAttribute('data-base', 'white'); 0")
    await page.wait_for_timeout(250)
    await shot(page, "m-white-ok.png")
    await browser.close()


async def case_missing(pw):
    browser, ctx, page, st = await boot(pw, 'https://push.example/miss-1', False)
    await open_sheet(page)
    box = await page.evaluate("(() => { const b = document.querySelector('#pushDiag'); return { mode: b.getAttribute('data-mode'), ico: document.querySelector('#pushDiagIco').textContent, title: document.querySelector('#pushDiagTitle').textContent, actHidden: document.querySelector('#pushDiagAct').hidden, fix: document.querySelector('#pushDiagFix').textContent, hint: document.querySelector('#pushDiagFixHint').textContent }; })()")
    ck("[missing] 경고 박스 · 제목", box["mode"] == "warn" and box["ico"] == "!" and box["title"] == "서버 명단에서 빠져 있어요 (실전 알림 안 옴)", box)
    ck("[missing] [지금 다시 등록] · 안내", box["actHidden"] is False and box["fix"] == "지금 다시 등록" and box["hint"] == "누르면 즉시 새 구독으로 서버 재등록", box)
    await shot(page, "m-dark-warn.png")
    await page.evaluate("document.documentElement.setAttribute('data-base', 'white'); 0")
    await page.wait_for_timeout(200)
    await shot(page, "m-white-warn.png")
    await page.evaluate("document.documentElement.setAttribute('data-base', 'black'); 0")

    await page.evaluate("document.querySelector('#pushDiagFix').click()")
    await wait_for(page, "document.querySelector('#pushDiag').getAttribute('data-mode') === 'ok'", 8)
    after = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent })")
    forced = [p for p in st.posts if p.get("method") == "POST" and p.get("force")]
    ck("[missing] 다시 등록 → force:true POST · 같은 endpoint 유지", len(forced) >= 1 and forced[-1]["ep"] == 'https://push.example/miss-1', forced[-1:])
    ck("[missing] 구독 교체 없음(unsubscribe 0 · subscribe 0)", (await page.evaluate("window.__unsubCalls")) == 0 and (await page.evaluate("window.__subscribeCalls")) == 0, await page.evaluate("[window.__unsubCalls, window.__subscribeCalls]"))
    ck("[missing] 다시 조회해 박스가 ✓ 등록 확인됨으로 갱신", after["mode"] == "ok" and after["title"] == "서버 명단(dk:subs) 등록 확인됨" and "모두 ON" in after["sub"], after)
    await browser.close()


async def case_gone(pw):
    browser, ctx, page, st = await boot(pw, 'https://push.example/exp-1', True)
    # 부팅(POST) 뒤에 만료(410) 표시가 생긴 상황 — 시트를 열면 gone
    st.gone.add('https://push.example/exp-1')
    st.canon['https://push.example/exp-1'] = dict(ALL_ON_PREFS)
    await open_sheet(page)
    box = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, actHidden: document.querySelector('#pushDiagAct').hidden, fix: document.querySelector('#pushDiagFix').textContent })")
    ck("[gone] 경고 박스 · [지금 다시 등록]", box["mode"] == "warn" and box["title"] == "서버 명단에서 빠져 있어요 (실전 알림 안 옴)" and box["actHidden"] is False, box)
    await page.evaluate("document.querySelector('#pushDiagFix').click()")
    await wait_for(page, "document.querySelector('#pushDiag').getAttribute('data-mode') === 'ok'", 8)
    after = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent, subEp: window.__sub && window.__sub.endpoint })")
    ck("[gone] unsubscribe → subscribe 로 새 구독 교체", (await page.evaluate("window.__unsubCalls")) == 1 and (await page.evaluate("window.__subscribeCalls")) == 1, await page.evaluate("[window.__unsubCalls, window.__subscribeCalls, window.__sub && window.__sub.endpoint]"))
    ck("[gone] 새 구독 endpoint 로 POST", any(p.get("method") == "POST" and p.get("ep") == 'https://push.example/fresh-1' for p in st.posts), st.posts[-2:])
    ck("[gone] 다시 조회해 박스가 ✓ 등록 확인됨으로 갱신", after["mode"] == "ok" and after["title"] == "서버 명단(dk:subs) 등록 확인됨" and "모두 ON" in after["sub"], after)
    await browser.close()


async def case_nosub(pw):
    browser, ctx, page, st = await boot(pw, None, False, permission="default")
    await open_sheet(page)
    box = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent, actHidden: document.querySelector('#pushDiagAct').hidden, fix: document.querySelector('#pushDiagFix').textContent })")
    ck("[nosub] 경고 박스 · 아직 구독 전 안내 · [지금 다시 등록]", box["mode"] == "warn" and box["title"] == "서버 명단에서 빠져 있어요 (실전 알림 안 옴)" and "아직 알림을 구독하지 않았어요" in box["sub"] and box["actHidden"] is False, box)
    await page.evaluate("document.querySelector('#pushDiagFix').click()")
    await wait_for(page, "document.querySelector('#pushDiag').getAttribute('data-mode') === 'ok'", 8)
    after = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent })")
    ck("[nosub] 다시 등록 → 권한 요청·새 구독 → POST", (await page.evaluate("window.__subscribeCalls")) >= 1 and any(p.get("method") == "POST" and 'fresh-' in p.get("ep", "") for p in st.posts), await page.evaluate("window.__subscribeCalls"))
    ck("[nosub] 박스가 ✓ 등록 확인됨으로 갱신", after["mode"] == "ok" and after["title"] == "서버 명단(dk:subs) 등록 확인됨", after)
    await browser.close()


async def case_denied(pw):
    browser, ctx, page, st = await boot(pw, None, False, permission="denied")
    await open_sheet(page)
    box = await page.evaluate("({ mode: document.querySelector('#pushDiag').getAttribute('data-mode'), title: document.querySelector('#pushDiagTitle').textContent, sub: document.querySelector('#pushDiagSub').textContent, actHidden: document.querySelector('#pushDiagAct').hidden })")
    ck("[denied] 경고 박스 · 권한 안내 · 버튼 없음", box["mode"] == "warn" and "빠져 있어요" in box["title"] and "브라우저 알림 권한이 꺼져 있어요" in box["sub"] and box["actHidden"] is True, box)
    await browser.close()


async def case_partial_prefs(pw):
    prefs = {"solo": ["doran", "showmaker"], "show": ["doran", "showmaker"], "official": True, "live": False, "notice": False, "spoilerBlock": True}
    storage = {"dk.signal.push.doran": "1", "dk.signal.push.showmaker": "1", "dk.signal.push.kanavi": "0",
               "dk.signal.push.smash": "0", "dk.signal.push.delight": "0", "dk.signal.official": "1",
               "dk.signal.live": "0", "dk.signal.notice": "0", "dk.signal.spoiler": "1"}
    browser, ctx, page, st = await boot(pw, 'https://push.example/part-1', True, prefs=prefs, storage=storage)
    await open_sheet(page)
    sub = await page.evaluate("document.querySelector('#pushDiagSub').textContent")
    ck("[prefs] 일부만 켜짐 → 켜진 알림만 요약 + 스포일러 방지 ON", ("도란 · 쇼메이커 솔랭·인게임" in sub) and ("공식 경기" in sub) and ("라이브 방송" not in sub) and ("방송국 공지" not in sub) and ("스포일러 방지 ON" in sub), sub)
    await browser.close()


async def case_toggle_refresh(pw):
    """시트를 연 채 알림을 하나 끄면 POST 뒤 박스 요약도 다시 조회해 바뀝니다."""
    browser, ctx, page, st = await boot(pw, 'https://push.example/tog-1', True)
    await open_sheet(page)
    before = await page.evaluate("document.querySelector('#pushDiagSub').textContent")
    gets0 = len(st.gets)
    await page.evaluate("document.querySelector('[data-push-toggle=\"doran\"]').click()")
    ok = await wait_for(page, "document.querySelector('#pushDiagSub').textContent.indexOf('모두 ON') < 0", 6)
    after = await page.evaluate("document.querySelector('#pushDiagSub').textContent")
    ck("[toggle] 알림을 하나 끄면 POST 뒤 박스 요약 갱신(다시 조회)", bool(ok) and len(st.gets) > gets0 and "카나비" in after and "도란" not in after, {"before": before, "after": after, "gets": len(st.gets) - gets0})
    await browser.close()


async def case_desktop(pw):
    browser, ctx, page, st = await boot(pw, 'https://push.example/reg-1', True, viewport={"width": 1280, "height": 900})
    await open_sheet(page)
    await page.wait_for_timeout(200)
    await shot(page, "pc-dark-ok.png")
    ck("[pc] PC 시트에서도 박스 표시", (await page.evaluate("document.querySelector('#pushDiag').getAttribute('data-mode')")) == "ok", None)
    await browser.close()


async def main():
    os.makedirs(SHOT_DIR, exist_ok=True)
    srv = start_server()
    try:
        async with async_playwright() as pw:
            await case_registered_and_test10(pw)
            await case_missing(pw)
            await case_gone(pw)
            await case_nosub(pw)
            await case_denied(pw)
            await case_partial_prefs(pw)
            await case_toggle_refresh(pw)
            await case_desktop(pw)
    finally:
        if srv:
            srv.terminate()
            try:
                srv.wait(timeout=5)
            except Exception:
                srv.kill()
    print("\n== push diag e2e v3.67.28 ==\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED: " + ", ".join(FAIL))
    sys.exit(0 if not FAIL else 1)


if __name__ == "__main__":
    asyncio.run(main())
