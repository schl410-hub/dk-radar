"""v3.55.0 라이브 확인 — https://dk-signal.vercel.app 390px (읽기 전용 · 아무것도 쓰지 않음)

    python3 tools/shoot_v355_live.py

 · /api/config version 3.55.0
 · /api/notices?lang=zh|tw|en — 제목·일정 발췌 번역(titleTr·summaryTr) · 원문 유지
 · /api/live?lang=zh|tw|en — 200 · players 그대로(방송 중이면 titleTr)
 · 홈 ① 오늘의 방송 공지·최근 소식 — zh/tw/en 제목이 그 언어로(한글 0) · ko 는 원문
 · 390px 가로 넘침 0 · 콘솔 에러 0
캡처: /workspace/downloads/dk-signal/v3550-live-{ko,zh,tw,en}.png
"""
import asyncio, json, os, re, sys, time, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

SITE = "https://dk-signal.vercel.app"
BASE = SITE + "/index.html"
OUT = "/workspace/downloads/dk-signal"
os.makedirs(OUT, exist_ok=True)
PASS, FAIL = [], []
HANGUL = re.compile(r"[\uac00-\ud7a3]")


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)[:300]) if detail else ""))


def get_json(path):
    with urllib.request.urlopen(SITE + path, timeout=25) as r:
        return json.loads(r.read().decode())


def init_js(lang="ko"):
    return """try{
  if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});
}catch(e){}
try{
  var d=new Date();var t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  localStorage.setItem('dk.signal.votePop.hide',t);
  localStorage.setItem('dk.signal.supPop.hide',t);
  localStorage.setItem('dk.signal.lang','%s');
  localStorage.setItem('dk.signal.notifReadAt','9999999999999');
  localStorage.setItem('dk.signal.base','black');
  localStorage.setItem('dk.signal.point','signal');
}catch(e){}
""" % lang


async def open_home(p, lang):
    br = await p.chromium.launch(args=["--no-sandbox", "--disable-application-cache", "--disk-cache-size=1"])
    ctx = await br.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2,
                               locale="ko-KR" if lang == "ko" else "en-US", timezone_id="Asia/Seoul")
    await ctx.add_init_script(init_js(lang))
    pg = await ctx.new_page()
    errors = []
    pg.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    await pg.goto(BASE, wait_until="domcontentloaded")
    await pg.wait_for_timeout(3000)
    await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub','bkViewModal'].forEach(function(id){var e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
    await pg.wait_for_timeout(300)
    return br, pg, errors


async def notice_state(pg):
    return await pg.evaluate("""()=>{const c=document.querySelector('#homeGrid [data-card="notice"]');
      if(!c) return {found:false};
      const t=document.querySelector('#homeGrid [data-card="notice"] .mn-title');
      return {found:true,
        title:t?t.textContent.trim():'',
        list:[...document.querySelectorAll('#homeGrid [data-card="notice"] .mn-t')].map(function(x){return x.textContent.trim();}),
        hc:c.querySelector('.hc-title')?c.querySelector('.hc-title').textContent.trim():'',
        ovf:document.documentElement.scrollWidth-window.innerWidth,
        docW:document.documentElement.scrollWidth};}""")


async def main():
    cfg = get_json("/api/config?t=" + str(int(time.time())))
    ck("live /api/config version 3.55.0", cfg.get("version") == "3.55.0", cfg.get("version"))

    for lang, must in (("zh", "直播"), ("tw", "直播"), ("en", "SOOP")):
        d = get_json("/api/notices?lang=%s&t=%s" % (lang, int(time.time())))
        ns = d.get("notices") or []
        trs = [n for n in ns if n.get("titleTr")]
        ck("/api/notices?lang=%s titleTr·trLang" % lang,
           bool(ns) and len(trs) == len(ns) and all(n.get("trLang") == lang for n in trs),
           [(n.get("titleName"), n.get("titleTr"), n.get("trLang")) for n in ns][:2])
        ck("/api/notices?lang=%s 번역 제목에 한글 없음 · 원문 유지" % lang,
           all((not HANGUL.search(n.get("titleTr") or "")) and (n.get("titleName") or "") for n in trs),
           [n.get("titleTr") for n in trs][:3])
        sch = [s for n in ns for s in (n.get("schedules") or []) if s.get("summaryTr")]
        print("   %s 일정 발췌 번역 %d개 %s" % (lang, len(sch), (sch[0].get("summaryTr") if sch else "")))

    for lang in ("zh", "tw", "en", "ko"):
        lv = get_json("/api/live?lang=%s&t=%s" % (lang, int(time.time())))
        live_titles = [(k, v.get("title"), v.get("titleTr"), v.get("titleTrLang"))
                       for k, v in (lv.get("players") or {}).items() if v.get("live")]
        ck("/api/live?lang=%s → 200 · players" % lang,
           lv.get("ok") is True and isinstance(lv.get("players"), dict) and len(lv.get("players") or {}) >= 5,
           {"ok": lv.get("ok"), "live": lv.get("liveCount")})
        if lang != "ko" and live_titles:
            ck("/api/live?lang=%s 방송 중 제목 번역" % lang,
               all(t[2] and t[3] == lang for t in live_titles), live_titles)
        elif lang != "ko":
            print("   /api/live?lang=%s — 지금 방송 중인 선수 없음(liveCount 0) · titleTr 은 단위 검증(check_live_tr 6/6)으로 확인" % lang)

    async with async_playwright() as p:
        for lang in ("ko", "zh", "tw", "en"):
            br, pg, errors = await open_home(p, lang)
            st = await notice_state(pg)
            ck("[%s] 홈 최근 소식 카드" % lang, st.get("found") and bool(st.get("title")), st)
            if lang == "ko":
                ck("[ko] 한국어 화면은 원문 제목", bool(HANGUL.search(st.get("title") or "")), st.get("title"))
            else:
                ck("[%s] 최근 소식 제목이 그 언어(한글 0)" % lang,
                   bool(st.get("title")) and not HANGUL.search(st.get("title")), st.get("title"))
                ck("[%s] 목록 제목도 한글 0" % lang,
                   all(not HANGUL.search(x) for x in (st.get("list") or [])), st.get("list"))
            ck("[%s] 390px 가로 넘침 0" % lang, st.get("ovf", 1) <= 0, {"ovf": st.get("ovf"), "docW": st.get("docW")})
            await pg.evaluate("""()=>{const c=document.querySelector('#homeGrid [data-card="notice"]');if(c)c.scrollIntoView({block:'center'});}""")
            await pg.wait_for_timeout(500)
            await pg.screenshot(path="%s/v3550-live-%s.png" % (OUT, lang))
            ck("[%s] 콘솔 에러 0" % lang,
               not [e for e in errors if "429" not in e and "Failed to load resource" not in e], errors[:3])
            await br.close()

    print("\n== v3.55.0 live ==")
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
