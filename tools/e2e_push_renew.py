"""딮기 시그널 v3.38.1 로컬 E2E — 만료(410 Gone) 푸시 구독 자동 재구독

    python3 tools/e2e_push_renew.py          (이 스크립트가 로컬 dev 서버를 직접 띄우고 내립니다)

브라우저의 PushSubscription 은 가짜로 바꾸고, /api/config · /api/subscribe 응답만 갈아끼워
app.js 의 실제 코드 경로(syncPush · postSubscription · serverTestPush)를 그대로 태웁니다.

검증
  ① 첫 저장: 서버가 renew:true → 브라우저의 만료 구독 unsubscribe 1회 → 새 구독(subscribe 1회)
     → 새 endpoint 로 다시 저장 → 상태 subscribed
  ② 테스트 알림: 서버가 502 {status:'gone', renew:true} → unsubscribe → 새 구독
     → 테스트 알림 1회 자동 재시도 → 성공 문구(새로 연결했어요)
  ③ 서버가 계속 renew:true 를 줘도 재구독은 1회만(무한 루프 없음)
"""
import asyncio, json, os, socket, subprocess, time, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = "http://127.0.0.1:8765"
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
               PATH="/workspace/.cache/node/node-v20.18.0-linux-x64/bin:" + os.environ.get("PATH", ""))
    p = subprocess.Popen(["node", "tools/dev_server.js"], cwd=ROOT, env=env,
                         stdout=open("/tmp/dev8765-pushrenew.log", "wb"), stderr=subprocess.STDOUT)
    for _ in range(80):
        time.sleep(0.25)
        if port_open():
            return p
    raise RuntimeError("dev server did not start")


# 브라우저 PushSubscription · ServiceWorkerRegistration 가짜
FAKE_PUSH = r"""
(() => {
  window.__unsubCalls = 0;
  window.__subscribeCalls = 0;
  window.__pushErr = null;
  function mkSub(endpoint) {
    return {
      endpoint: endpoint,
      toJSON() { return { endpoint: endpoint, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }; },
      unsubscribe() { window.__unsubCalls++; window.__sub = null; return Promise.resolve(true); }
    };
  }
  window.__mkSub = mkSub;
  window.__sub = mkSub('https://push.example/expired-1');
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
  try {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get() { return fakeSW; } });
  } catch (e) { window.__pushErr = 'sw:' + e; }
  try {
    Object.defineProperty(Notification, 'permission', { configurable: true, get() { return 'granted'; } });
    Notification.requestPermission = function () { return Promise.resolve('granted'); };
  } catch (e) { window.__permErr = 'perm:' + e; }
})();
"""


async def wait_for(page, expr, timeout=15.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = await page.evaluate(expr)
            if v:
                return v
        except Exception:
            pass
        await page.wait_for_timeout(150)
    return None


async def run_case(pw, mode):
    """mode: 'renew' — 첫 저장·테스트에서 각각 한 번 renew / 'loop' — 서버가 계속 renew"""
    state = {"subs": [], "tests": 0, "renewOnce": True}
    browser = await pw.chromium.launch(args=["--no-sandbox"])
    ctx = await browser.new_context(viewport={"width": 390, "height": 844}, permissions=["notifications"], locale="ko-KR")
    page = await ctx.new_page()
    await page.add_init_script(FAKE_PUSH)

    async def on_config(route):
        try:
            resp = await route.fetch()
            body = await resp.json()
        except Exception:
            body = {}
        body.setdefault("push", {})
        body["push"]["ready"] = True
        body["push"]["publicKey"] = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U"
        body.setdefault("store", {})
        body["store"]["durable"] = True
        await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))

    async def on_subscribe(route):
        req = route.request
        try:
            data = json.loads(req.post_data or "{}")
        except Exception:
            data = {}
        sub = (data.get("subscription") or {})
        ep = sub.get("endpoint") or data.get("endpoint") or ""
        if data.get("action") == "test":
            state["tests"] += 1
            if mode == "renew" and state["tests"] == 1:
                await route.fulfill(status=502, content_type="application/json", body=json.dumps(
                    {"ok": False, "error": "push_failed", "status": "gone", "code": 410, "renew": True,
                     "message": "이 기기의 푸시 구독이 만료됐어요. 알림을 다시 켜 주세요."}))
                return
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                {"ok": True, "sent": True, "delayMs": 0, "broadcast": False}))
            return
        state["subs"].append(ep)
        renew = False
        if mode == "renew":
            renew = state["renewOnce"] and ep.endswith("expired-1")
            if renew:
                state["renewOnce"] = False
        else:
            renew = True
        if renew:
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                {"ok": True, "renew": True, "expired": True, "id": "x", "created": False, "total": 1}))
        else:
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(
                {"ok": True, "id": "x", "created": True, "total": 1}))

    await page.route("**/api/config**", on_config)
    await page.route("**/api/subscribe**", on_subscribe)

    await page.goto(BASE + "/index.html", wait_until="domcontentloaded")
    ok = await wait_for(page, "window.__sub && window.__sub.endpoint === 'https://push.example/fresh-1'")
    ck("[" + mode + "] 만료 구독 → 새 구독으로 교체", bool(ok),
       await page.evaluate("({sub: window.__sub && window.__sub.endpoint, unsub: window.__unsubCalls, sub: window.__subscribeCalls, posts: %s})" % json.dumps(state["subs"])))
    ck("[" + mode + "] 기존 구독 unsubscribe 1회", (await page.evaluate("window.__unsubCalls")) == 1,
       await page.evaluate("window.__unsubCalls"))
    ck("[" + mode + "] pushManager.subscribe 1회", (await page.evaluate("window.__subscribeCalls")) == 1,
       await page.evaluate("window.__subscribeCalls"))
    ck("[" + mode + "] 새 구독을 서버에 다시 저장", len(state["subs"]) == 2 and state["subs"][1].find("fresh-1") > -1,
       json.dumps(state["subs"]))

    if mode == "loop":
        ck("[loop] 계속 renew 여도 재구독 1회에서 멈춤", (await page.evaluate("window.__subscribeCalls")) == 1 and len(state["subs"]) == 2,
           json.dumps(state))
        await browser.close()
        return

    # ② 테스트 알림 — 서버가 410(gone) → 자동 재구독 → 재시도 성공
    await page.evaluate("document.querySelector('#testBtn').click()")
    await wait_for(page, "(window.__sub && window.__sub.endpoint === 'https://push.example/fresh-2')")
    note = await wait_for(page, "document.querySelector('#testNote') && document.querySelector('#testNote').textContent")
    ck("[renew] 테스트 410 → 새 구독(fresh-2)", (await page.evaluate("window.__sub && window.__sub.endpoint")) == "https://push.example/fresh-2",
       await page.evaluate("window.__sub && window.__sub.endpoint"))
    ck("[renew] 테스트 알림 1회 자동 재시도", state["tests"] == 2, state["tests"])
    ck("[renew] 재구독 뒤 서버 저장 3번째", len(state["subs"]) == 3 and state["subs"][2].find("fresh-2") > -1, json.dumps(state["subs"]))
    ck("[renew] 성공 안내 문구", bool(note) and ("새로 연결했어요" in note or "reconnected" in note), note)
    await browser.close()


async def main():
    srv = start_server()
    try:
        async with async_playwright() as pw:
            await run_case(pw, "renew")
            await run_case(pw, "loop")
    finally:
        if srv:
            srv.terminate()
            try:
                srv.wait(timeout=5)
            except Exception:
                srv.kill()
    print("\n== push renew e2e ==\n%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("FAILED: " + ", ".join(FAIL))
    sys.exit(0 if not FAIL else 1)


if __name__ == "__main__":
    asyncio.run(main())
