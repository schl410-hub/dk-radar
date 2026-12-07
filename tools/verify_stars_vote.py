"""'스타즈' 팬 투표(VOTES esports-hof-stars-2026) 10개국어 · 넘침 · 콘솔 오류 점검.

    cd work/dk-radar
    (python3 tools/mock_server.py 8771 &) ; python3 tools/verify_stars_vote.py

확인하는 것
  1) VOTES 항목이 10개국어 필드를 모두 갖췄는지 (페이지에서 data.js 를 직접 읽음)
  2) 10개 언어 × 360·390·430px: 진입 팝업(4건·스타즈 포함) → 홈 '다가오는 일정 & 투표' →
     🗳️ 투표 탭(4건·배지 4) → 캘린더 12.07 칸에 가로 넘침이 0건인지
  3) 번역 키('vote.xxx')가 날로 노출되지 않는지
  4) 콘솔·페이지 오류 0건
"""
import asyncio
import os
import sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/usr/lib/x86_64-linux-gnu")

from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8771/index.html"
CHROME = "/workspace/.pw-browsers/chromium-1255/chrome-linux64/chrome"
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
WIDTHS = [360, 390, 430]
LOCALES = {"ko": "ko-KR", "en": "en-US", "ja": "ja-JP", "zh": "zh-CN", "tw": "zh-TW",
           "vi": "vi-VN", "es": "es-ES", "pt": "pt-BR", "th": "th-TH", "id": "id-ID"}
STAR_WORD = {"ko": "스타즈", "en": "Stars", "ja": "スターズ", "zh": "明星", "tw": "明星",
             "vi": "Stars", "es": "Stars", "pt": "Stars", "th": "Stars", "id": "Stars"}
CAL_WORD = {"ko": "스타즈 팬 투표 마감", "en": "Stars fan vote ends", "ja": "スターズ投票 締切",
            "zh": "明星投票截止", "tw": "明星投票截止", "vi": "Hết hạn vote Stars",
            "es": "Cierra voto Stars", "pt": "Encerra votação Stars", "th": "ปิดโหวต Stars",
            "id": "Voting Stars ditutup"}

fails = []


def check(name, ok, detail=""):
    if not ok:
        fails.append(name + ((" :: " + str(detail)) if detail else ""))
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


OVERFLOW_JS = """
() => {
  var out = { page: document.documentElement.scrollWidth - window.innerWidth, wide: [] };
  var sel = ['#votesHost .vote-item', '#homeSched .hm-ev', '#homeSched .hv-row', '.vp-item', '#calGrid'];
  sel.forEach(function (s) {
    document.querySelectorAll(s).forEach(function (el, i) {
      var d = el.scrollWidth - el.clientWidth;
      if (d > 1) out.wide.push(s + '#' + i + ' +' + d);
    });
  });
  return out;
}
"""

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        for lang in LANGS:
            for w in WIDTHS:
                ctx = await browser.new_context(viewport={"width": w, "height": 844},
                                                locale=LOCALES[lang], timezone_id="Asia/Seoul")
                await ctx.add_init_script(
                    "(() => { try { localStorage.setItem('dk.signal.lang','%s');"
                    " localStorage.removeItem('dk.signal.votePop.hide');"
                    " localStorage.setItem('dk.signal.supPop.hide','9999-12-31');"
                    " localStorage.removeItem('dk.signal.mypick'); } catch(e){} })()" % lang)
                page = await ctx.new_page()
                errors = []
                page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)))
                await page.goto(URL, wait_until="load")
                await page.wait_for_timeout(2000)

                tag = f"[{lang}/{w}]"

                # 0) 데이터 점검 (ko/390 한 번)
                if lang == "ko" and w == 390:
                    data = await page.evaluate("""() => {
                      var v = (typeof VOTES !== 'undefined' ? VOTES : []).filter(function (x) { return x.id === 'esports-hof-stars-2026'; })[0];
                      if (!v) return { found: false };
                      var need = ['event','title','calLabel','calTitle','calSub','short','candidate','candidateNote','method','rule'];
                      var missing = [];
                      need.forEach(function (k) {
                        if (!v[k]) { missing.push(k); return; }
                        ['ko','en','ja','zh','tw','vi','es','pt','th','id'].forEach(function (l) {
                          if (!v[k][l]) missing.push(k + '.' + l);
                        });
                      });
                      return { found: true, missing: missing, deadline: v.deadline, url: v.url, dk: !!v.dk };
                    }""")
                    check("VOTES: esports-hof-stars-2026 있음", data.get("found"), data)
                    check("VOTES: 10개국어 필드 누락 0", data.get("found") and not data.get("missing"), data.get("missing"))
                    check("VOTES: 마감 2026-12-07T23:59:59+09:00", data.get("deadline") == "2026-12-07T23:59:59+09:00", data.get("deadline"))
                    check("VOTES: 구글 폼 링크", "docs.google.com/forms" in str(data.get("url")), data.get("url"))

                # 1) 진입 팝업
                pop = await page.evaluate("""() => {
                  var modal = document.querySelector('#votePop');
                  var items = Array.from(document.querySelectorAll('#votePopList .vp-item'));
                  var mine = items.filter(function (el) { return el.innerText.indexOf(WORD) > -1; });
                  return { hidden: !modal || modal.hidden, n: items.length,
                           hasMine: mine.length > 0,
                           text: mine.length ? mine[0].innerText.replace(/\\n/g, ' | ') : '' };
                }""".replace("WORD", "'" + STAR_WORD[lang] + "'"))
                ov = await page.evaluate(OVERFLOW_JS)
                check(tag + " 팝업 4건 · 스타즈 포함", (not pop["hidden"]) and pop["n"] == 4 and pop["hasMine"], pop)
                check(tag + " 팝업 가로 넘침 0", ov["page"] <= 1 and not ov["wide"], ov)

                # 팝업 닫기 (닫기 버튼 = 오늘 하루 보지 않기 아님)
                await page.evaluate("""() => { var b = document.querySelector('#votePopDone'); if (b) b.click(); }""")
                await page.wait_for_timeout(500)
                await page.evaluate("""() => { var b = document.querySelector('#supPopDone'); if (b) b.click(); }""")
                await page.wait_for_timeout(400)

                # 2) 홈 다가오는 일정 & 투표
                home = await page.evaluate("""() => {
                  var cards = Array.from(document.querySelectorAll('#homeSched .hm-ev'));
                  var rows = Array.from(document.querySelectorAll('#homeSched .hv-row'));
                  return { cards: cards.length, rows: rows.length,
                           texts: cards.map(function (e) { return e.innerText.replace(/\\n/g, ' | '); }),
                           hasMine: rows.some(function (r) { return r.innerText.indexOf(WORD) > -1; }) };
                }""".replace("\"WORD\"", "1").replace("WORD", "'" + STAR_WORD[lang] + "'"))
                hov = await page.evaluate(OVERFLOW_JS)
                check(tag + " 홈 카드에 스타즈 투표", home["hasMine"], home["texts"])
                check(tag + " 홈 가로 넘침 0", hov["page"] <= 1 and not hov["wide"], hov)

                # 3) 투표 탭
                await page.evaluate("""() => { var t = document.querySelector('[data-tab="official"]'); if (t) t.click(); }""")
                await page.wait_for_timeout(400)
                await page.evaluate("""() => { var v = document.querySelector('[data-official-view="votes"]'); if (v) v.click(); }""")
                await page.wait_for_timeout(700)
                tab = await page.evaluate("""() => {
                  var host = document.querySelector('#votesHost');
                  var openItems = Array.from(document.querySelectorAll('#votesHost .vote-sec:not(.is-shut) .vote-item'));
                  var badge = document.querySelector('#voteCountBadge');
                  var vb = document.querySelector('#vsVoteCount');
                  var mine = openItems.filter(function (el) { return el.innerText.indexOf(WORD) > -1; });
                  return { n: openItems.length, badge: badge ? badge.textContent.trim() : '',
                           vs: vb ? (vb.hidden ? 'hidden' : vb.textContent.trim()) : '',
                           hasMine: mine.length > 0,
                           text: mine.length ? mine[0].innerText.replace(/\\n/g, ' | ') : '',
                           keys: /\\b(vote|votePop|cal|home|official)\\.[a-zA-Z]/.test(host.innerText) };
                }""".replace("WORD", "'" + STAR_WORD[lang] + "'"))
                tov = await page.evaluate(OVERFLOW_JS)
                check(tag + " 투표 탭 진행 중 4건 · 배지 4", tab["n"] == 4 and tab["badge"] == "4" and tab["vs"] == "4", tab)
                check(tag + " 투표 탭에 스타즈 투표", tab["hasMine"], tab["text"])
                check(tag + " 투표 탭 번역 키 노출 없음", not tab["keys"], tab["keys"])
                check(tag + " 투표 탭 가로 넘침 0", tov["page"] <= 1 and not tov["wide"], tov)

                # 4) 캘린더 12.07
                await page.evaluate("""() => { var c = document.querySelector('[data-official-view="calendar"]'); if (c) c.click(); }""")
                await page.wait_for_timeout(700)
                cal = await page.evaluate("""() => {
                  var g = document.querySelector('#calGrid');
                  return { text: g ? g.innerText.replace(/\\n/g, ' | ') : '' };
                }""")
                cov = await page.evaluate(OVERFLOW_JS)
                check(tag + " 캘린더 칸에 스타즈 마감 표기", CAL_WORD[lang] in cal["text"], cal["text"][:160])
                check(tag + " 캘린더 가로 넘침 0", cov["page"] <= 1 and not cov["wide"], cov)

                check(tag + " 콘솔 오류 0", not errors, errors[:3])
                await ctx.close()
        await browser.close()


asyncio.run(main())
print()
print("FAILS:", len(fails))
for f in fails:
    print(" -", f)
sys.exit(1 if fails else 0)
