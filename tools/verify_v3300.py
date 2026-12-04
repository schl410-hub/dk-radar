# -*- coding: utf-8 -*-
"""v3.30.0 2단 테마 검증 (베이스 × 포인트 4종)

    cd work/dk-radar
    export LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu
    python3 tools/verify_v3300.py

정적(파일) 검사 + 실제 화면(로컬 목 서버 · Chromium) 검사.
"""
import asyncio
import json
import os
import pathlib
import re
import subprocess
import sys
import time

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8811
BASE = f"http://127.0.0.1:{PORT}"

pass_n = 0
fail = []


def check(name, ok, detail=""):
    global pass_n
    if ok:
        pass_n += 1
        print("PASS " + name + ((" :: " + str(detail)) if detail else ""))
    else:
        fail.append(name)
        print("FAIL " + name + ((" :: " + str(detail)) if detail else ""))


# ---------------------------------------------------------------- 정적 검사
styles = (ROOT / "styles.css").read_text(encoding="utf-8")
appjs = (ROOT / "app.js").read_text(encoding="utf-8")
idx = (ROOT / "index.html").read_text(encoding="utf-8")
i18n = (ROOT / "i18n.js").read_text(encoding="utf-8")

for attr in ('html[data-base="black"]', 'html[data-base="white"]'):
    check("styles token block " + attr, attr in styles)
for pt in ("signal", "gongt", "damwon", "lime"):
    check("point block " + pt, f'html[data-point="{pt}"]' in styles)
check("fill/on tokens", "--accent-fill:" in styles and "--accent-on:" in styles and "--accent-fill-2:" in styles)
check("no data-theme left in css", 'data-theme=' not in styles and 'data-theme=' not in (ROOT / "home.css").read_text(encoding="utf-8"))
check("no data-theme left in app.js", "data-theme" not in appjs)
check("html carries base+point", 'data-base="black"' in idx and 'data-point="signal"' in idx)
check("meta theme-color 0B1117", 'id="themeColor" content="#0B1117"' in idx)
check("palette button", "ic-palette" in idx and 'aria-haspopup="dialog"' in idx)
check("theme sheet markup", 'id="themeModal"' in idx and 'data-th-base="black"' in idx and 'data-th-point="lime"' in idx)
check("localStorage keys", "'dk.signal.base'" in appjs and "'dk.signal.point'" in appjs and "'dk.signal.theme'" in appjs)
check("version api 3.30.0", "const VERSION = '3.30.0';" in (ROOT / "api/config.js").read_text(encoding="utf-8"))
check("version package 3.30.0", json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"] == "3.30.0")
check("sw cache v52", "dk-signal-v52" in (ROOT / "sw.js").read_text(encoding="utf-8"))

KEYS = ["open", "sheetTitle", "sheetSub", "sheetBadge", "stepBase", "stepBaseHint", "stepPoint", "stepPointHint",
        "baseBlack", "baseBlackHint", "baseWhite", "baseWhiteHint", "now", "note",
        "ptSignal", "ptGongt", "ptDamwon", "ptLime"]
lang_codes = re.findall(r"^\s{4}\{ code: '(ko|en|ja|zh|tw|vi|es|pt|th|id)'", i18n, re.M)
check("10 language blocks", len(lang_codes) == 10, lang_codes)
miss = [k for k in KEYS if i18n.count(f"'theme.{k}':") != 10]
check("18 theme keys × 10 languages", not miss, miss)

# ---------------------------------------------------------------- 화면 검사
HIDE = """() => { const d=new Date(); const t=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
 localStorage.setItem('dk.signal.supPop.hide',t); localStorage.setItem('dk.signal.votePop.hide',t);
 document.querySelectorAll('#supPop,#votePop,#onboard').forEach(e=>{if(e)e.style.display='none';}); }"""

CONTRAST = """() => {
  const css = getComputedStyle(document.documentElement);
  function hex(c){ const m=c.trim().match(/^#([0-9a-f]{6})$/i); if(!m) return null; const n=parseInt(m[1],16); return [(n>>16)&255,(n>>8)&255,n&255]; }
  function lum(rgb){ const a=rgb.map(v=>{v/=255; return v<=.03928? v/12.92 : Math.pow((v+.055)/1.055,2.4);}); return .2126*a[0]+.7152*a[1]+.0722*a[2]; }
  function ratio(a,b){ const l1=lum(a), l2=lum(b); const hi=Math.max(l1,l2), lo=Math.min(l1,l2); return (hi+.05)/(lo+.05); }
  function resolve(name){ const raw=css.getPropertyValue(name).trim(); return hex(raw); }
  const bg = resolve('--bg'), card = resolve('--card');
  const acc = resolve('--accent'), fill = resolve('--accent-fill'), on = resolve('--accent-on');
  if(!bg||!acc||!fill||!on) return null;
  return { accentOnBg: Math.round(ratio(acc,bg)*100)/100, accentOnCard: card? Math.round(ratio(acc,card)*100)/100 : null,
           onFill: Math.round(ratio(on,fill)*100)/100 };
}"""


async def scenario(b, w, h, lang, base, point, page_errors):
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, locale="ko-KR")
    page = await ctx.new_page()
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    await page.add_init_script(
        f"localStorage.setItem('dk.signal.lang','{lang}');localStorage.setItem('dk.signal.base','{base}');localStorage.setItem('dk.signal.point','{point}');")
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_timeout(1300)
    await page.evaluate(HIDE)
    return page, ctx


async def main():
    srv = subprocess.Popen([sys.executable, "tools/mock_server.py", str(PORT)], cwd=str(ROOT),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    errs = []
    try:
        async with async_playwright() as pw:
            b = await pw.chromium.launch()

            # 1) 예전 테마 이어받기
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: errs.append(str(e)))
            await page.goto(BASE, wait_until="networkidle")
            await page.wait_for_timeout(500)
            await page.evaluate("() => { localStorage.clear(); localStorage.setItem('dk.signal.theme','mint'); }")
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(1200)
            s = await page.evaluate("""() => ({b:document.documentElement.getAttribute('data-base'), p:document.documentElement.getAttribute('data-point'),
              lb:localStorage.getItem('dk.signal.base'), lp:localStorage.getItem('dk.signal.point'), old:localStorage.getItem('dk.signal.theme')})""")
            check("mint → white + signal", s["b"] == "white" and s["p"] == "signal" and s["old"] is None, s)
            await ctx.close()

            # 2) 8조합 화면 · 대비
            for base in ("black", "white"):
                for point in ("signal", "gongt", "damwon", "lime"):
                    page, ctx = await scenario(b, 390, 844, "ko", base, point, errs)
                    st = await page.evaluate("() => [document.documentElement.getAttribute('data-base'), document.documentElement.getAttribute('data-point')]")
                    check(f"combine {base}+{point}", st == [base, point], st)
                    c = await page.evaluate(CONTRAST)
                    if base == "white":
                        check(f"contrast {base}+{point} accent/bg ≥ 4.5", c and c["accentOnBg"] >= 4.5, c)
                        check(f"contrast {base}+{point} on/fill ≥ 4.5", c and c["onFill"] >= 4.5, c)
                    await ctx.close()

            # 3) 시트 조작
            page, ctx = await scenario(b, 390, 844, "ko", "black", "signal", errs)
            await page.click("#themeBtn")
            await page.wait_for_timeout(400)
            check("sheet opens", await page.evaluate("() => !document.getElementById('themeModal').hidden"))
            await page.click('[data-th-base="white"]')
            await page.wait_for_timeout(250)
            await page.click('[data-th-point="lime"]')
            await page.wait_for_timeout(300)
            s2 = await page.evaluate("""() => ({b:document.documentElement.getAttribute('data-base'), p:document.documentElement.getAttribute('data-point'),
              ls:[localStorage.getItem('dk.signal.base'), localStorage.getItem('dk.signal.point')],
              now:document.getElementById('thNowLabel').textContent,
              baseOn:document.querySelector('[data-th-base="white"]').classList.contains('is-on'),
              pointOn:document.querySelector('[data-th-point="lime"]').classList.contains('is-on')})""")
            check("click applies + stores", s2["b"] == "white" and s2["p"] == "lime" and s2["ls"] == ["white", "lime"], s2)
            check("selection marks + now label", s2["baseOn"] and s2["pointOn"] and s2["now"].startswith("화이트 +"), s2["now"])
            await page.keyboard.press("Escape")
            await page.wait_for_timeout(250)
            check("Esc closes", await page.evaluate("() => document.getElementById('themeModal').hidden"))
            # 저장 유지: 같은 컨텍스트의 새 탭(초기값 주입 없이)으로 열어 확인
            page2 = await ctx.new_page()
            await page2.goto(BASE, wait_until="networkidle")
            await page2.wait_for_timeout(1100)
            kept = await page2.evaluate("() => [document.documentElement.getAttribute('data-base'), document.documentElement.getAttribute('data-point')]")
            check("keeps theme on next open", kept == ["white", "lime"], kept)
            await ctx.close()

            # 4) 다른 언어 · 폭
            page, ctx = await scenario(b, 390, 844, "en", "white", "gongt", errs)
            await page.click("#themeBtn")
            await page.wait_for_timeout(400)
            txt = await page.evaluate("() => document.getElementById('thTitle').textContent + '|' + document.querySelector('[data-th-point=\"signal\"] b').textContent")
            check("english sheet labels", txt.startswith("Theme|Signal Mint"), txt)
            await ctx.close()
            for w in (320, 1280):
                page, ctx = await scenario(b, w, 860, "ko", "white", "lime", errs)
                size = await page.evaluate("""() => { const s=document.querySelector('#themeBtn svg'); const r=s.getBoundingClientRect();
                  const b=document.querySelector('#themeBtn').getBoundingClientRect(); return [Math.round(r.width), Math.round(b.width)]; }""")
                check(f"palette icon not squashed @{w}", size[0] >= 14 and size[1] <= 40, size)
                await ctx.close()

            check("no page errors", not errs, errs[:3])
            await b.close()
    finally:
        srv.terminate()

    print("\n== verify v3.30.0 ==")
    print(f"{pass_n} passed, {len(fail)} failed")
    if fail:
        print("failed:", ", ".join(fail))
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
