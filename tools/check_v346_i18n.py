"""v3.46.0 번역 누수·토큰 검사 — 비한국어 화면에 한글이 새어 나오는지, {name} 같은 토큰이 남는지

    sh tools/with_dev.sh 8802 python3 tools/check_v346_i18n.py 8802
"""
import asyncio, os, re, sys
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
PORT = sys.argv[1] if len(sys.argv) > 1 else "8802"
BASE = "http://127.0.0.1:" + PORT
LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
HANGUL = re.compile(r"[\uac00-\ud7a3]")
PASS, FAIL = [], []


def ck(n, ok, d=""):
    (PASS if ok else FAIL).append(n)
    print(("PASS " if ok else "FAIL ") + n + (" :: " + str(d)[:300] if d else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in LANGS:
            pg = await b.new_page(viewport={"width": 390, "height": 844})
            await pg.goto(BASE + "/?tab=cheer&lang=" + lang, wait_until="networkidle")
            for _ in range(3):
                await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});document.body.style.overflow=''}")
                await pg.wait_for_timeout(400)
            for view in ("cheer", "playlist", "book"):
                await pg.click('[data-fc-view="%s"]' % view)
                await pg.wait_for_timeout(900)
                txt = await pg.evaluate("""() => {
                  const host = document.getElementById('panel-cheer');
                  const out = [];
                  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
                  let n;
                  while ((n = walker.nextNode())) {
                    const t = (n.nodeValue || '').trim();
                    if (!t) continue;
                    const el = n.parentElement;
                    if (!el || el.closest('[hidden]')) continue;
                    if (el.classList.contains('num') || el.tagName === 'SCRIPT') continue;
                    out.push(t);
                  }
                  return out;
                }""")
                joined = " ".join(txt)
                if lang != 'ko':
                    bad = [t for t in txt if HANGUL.search(t)]
                    # 메시지북에는 팬이 쓴 한국어 글이 실제로 있을 수 있어 '글 내용'은 제외하고 UI 문구만 봅니다.
                    ui_bad = [t for t in bad if not (view == 'book' and len(t) > 40)]
                    ck("한글 누수 없음 %s/%s" % (lang, view), not ui_bad, ui_bad[:3])
                tok = [t for t in txt if re.search(r"\{[a-zA-Z]+\}", t)]
                ck("치환 토큰 잔여 없음 %s/%s" % (lang, view), not tok, tok[:3])
                if lang != 'ko':
                    keys = [t for t in txt if re.match(r"^(pl|bk|fc)\.", t)]
                    ck("키 문자열 노출 없음 %s/%s" % (lang, view), not keys, keys[:3])
            await pg.close()
        await b.close()
    print("\n==== PASS %d · FAIL %d ====" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


asyncio.run(main())
