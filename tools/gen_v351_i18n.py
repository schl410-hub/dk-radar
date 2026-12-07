"""i18n V351 블록 생성 — 오늘의 질문 48문항 + 주간 앙케이트 5안 (10개국어).

  python3 tools/gen_v351_i18n.py            # i18n.js 에 블록을 써 넣습니다(같은 블록은 교체)
  python3 tools/gen_v351_i18n.py --check    # 파일을 고치지 않고 검사만

데이터: tools/data/v351_q1.json · v351_q2.json · v351_polls.json
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
START = "  /* ===== v3.51.0 오늘의 질문 48문항 + 주간 앙케이트 5안 (10개국어) — tools/gen_v351_i18n.py 가 만듭니다 ====="
END = "  /* 복수형 고르기"

# 3번 설문 피드백(zh·en 어색) 반영 + 48문항에 맞춘 안내 문구
POLISH = {
    "fc.qSub": {
        "ko": "매일 0시에 새 질문 · 48개 질문 순환",
        "en": "New question every midnight · 48 questions in rotation",
        "ja": "毎日0時に新しい質問 · 48問を順番に出題",
        "zh": "每天零点换新问题 · 48 个问题轮换",
        "tw": "每天0點換新問題 · 48 個問題輪換",
        "vi": "Câu hỏi mới mỗi nửa đêm · 48 câu luân phiên",
        "es": "Pregunta nueva cada medianoche · 48 preguntas en rotación",
        "pt": "Pergunta nova toda meia-noite · 48 perguntas em rotação",
        "th": "คำถามใหม่ทุกเที่ยงคืน · 48 คำถามหมุนเวียน",
        "id": "Pertanyaan baru tiap tengah malam · 48 pertanyaan bergiliran",
    },
    # 메시지북 표지·입덕 계기 — en/zh/tw 를 팬덤 자연어로
    "bk.coverTitle": {"en": "A book for the five"},
    "bk.storySub": {
        "en": "Share the moment you fell for them",
        "zh": "写下你入坑的那一刻",
        "tw": "寫下你入坑的那一刻",
    },
    "bk.coverAria": {"zh": "选择写给哪位选手", "tw": "選擇寫給哪位選手"},
    "bk.pollSub": {
        "en": "One tap to show how you feel",
        "zh": "点一下，让大家看到你的心意",
        "tw": "點一下，讓大家看到你的心意",
    },
    # 오늘의 질문·응원 UI — en 의 콩글리시/번역투 정리
    "fc.rxFight": {"en": "Rooting for you today"},
    "fc.rxEffort": {"en": "Great work out there"},
    "fc.qpDesc": {
        "en": "Public cheers you leave may be used in the {name} message book.",
        "zh": "你留下的公开应援，可能会收录进 {name} 的留言册。",
        "tw": "你留下的公開應援，可能會收錄進 {name} 的留言冊。",
    },
}


def load(path):
    return json.loads((ROOT / "tools" / "data" / path).read_text(encoding="utf-8"))


def main():
    qs = load("v351_q1.json")["questions"] + load("v351_q2.json")["questions"]
    polls = load("v351_polls.json")["polls"]
    fi = load("v351_firstimp.json")["keys"]
    errors = []

    if len(qs) != 48:
        errors.append("question count %d != 48" % len(qs))
    if [q["n"] for q in qs] != list(range(1, 49)):
        errors.append("question numbers are not 1..48")
    tags = {"A": 0, "S": 0, "O": 0}
    for q in qs:
        tags[q["n"] > 30 and ("S" if q["n"] <= 39 else "O") or "A"] += 1
    if tags != {"A": 30, "S": 9, "O": 9}:
        errors.append("tag counts %s" % tags)

    for q in qs:
        for lang in LANGS:
            t = q["t"].get(lang)
            if not t:
                errors.append("Q%d missing text %s" % (q["n"], lang))
                continue
            if q["t"]["ko"].count("{name}") != t.count("{name}"):
                errors.append("Q%d %s name token mismatch: %s" % (q["n"], lang, t))
            for bad in ("{year}", "{nextYear}", "{wa}", "{ga}", "{neun}"):
                if bad in t and lang != "ko":
                    errors.append("Q%d %s has %s" % (q["n"], lang, bad))
            chips = q["c"].get(lang) or []
            if len(chips) != 3:
                errors.append("Q%d %s chip count %d" % (q["n"], lang, len(chips)))
            for ch in chips:
                if q["c"]["ko"][0] == ch and False:
                    pass
            for ch in chips:
                if "{" in ch.replace("{name}", ""):
                    errors.append("Q%d %s chip has token: %s" % (q["n"], lang, ch))
    # q1 장 첫 문항이 앱 i18n 정본(한국어)과 서버 뱅크 문구가 같은지
    try:
        bank = {}
        src = (ROOT / "api" / "_lib" / "questions.js").read_text(encoding="utf-8")
        for m in re.finditer(r'\{\s*"no":\s*(\d+),\s*"tag":\s*"([AOS])",\s*"ko":\s*"((?:[^"\\]|\\.)*)"', src):
            bank[int(m.group(1))] = (m.group(2), m.group(3))
        for q in qs:
            if q["n"] not in bank:
                errors.append("server bank missing Q%d" % q["n"])
            elif bank[q["n"]][1] != q["t"]["ko"]:
                errors.append("Q%d ko differs from server bank: %r / %r" % (q["n"], bank[q["n"]][1], q["t"]["ko"]))
            elif bank[q["n"]][0] != q["tag"]:
                errors.append("Q%d tag differs: %s / %s" % (q["n"], bank[q["n"]][0], q["tag"]))
        if len(bank) != 48:
            errors.append("server bank has %d entries" % len(bank))
    except FileNotFoundError:
        errors.append("api/_lib/questions.js not found")

    for key, per_lang in fi.items():
        for lang in LANGS:
            if not per_lang.get(lang):
                errors.append("%s missing %s" % (key, lang))

    for p in polls:
        opts = p["opts"]
        if opts != 4:
            errors.append("P%d opts %d != 4" % (p["n"], opts))
        for lang in LANGS:
            if not p["q"].get(lang):
                errors.append("P%d missing question %s" % (p["n"], lang))
            if len(p["o"].get(lang) or []) != opts:
                errors.append("P%d %s option count %d != %d" % (p["n"], lang, len(p["o"].get(lang) or []), opts))
            t = p["q"].get(lang) or ""
            if t.count("{name}") != (1 if p["n"] == 5 else 0):
                errors.append("P%d %s {name} count %d" % (p["n"], lang, t.count("{name}")))
            if lang != "ko" and "{rang}" in t:
                errors.append("P%d %s has {rang}" % (p["n"], lang))
        # v3.51.1 - P5 는 '고른 선수 + 본인 제외 4명'이라 {name}/{rang} 가 들어가고, 나머지 문항은 안 들어갑니다.
        if p["n"] == 5 and "{rang}" not in p["q"]["ko"]:
            errors.append("P5 ko needs {rang}")
        if p["n"] == 5 and len(set(p["o"]["ko"])) != 4:
            errors.append("P5 ko options are not 4 distinct players")
    if [p["n"] for p in polls] != [1, 2, 3, 4, 5]:
        errors.append("poll numbers are not 1..5")

    if errors:
        print("FAIL")
        for e in errors[:40]:
            print(" -", e)
        sys.exit(1)
    print("data OK — 48 questions × %d langs · %d polls" % (len(LANGS), len(polls)))

    if "--check" in sys.argv:
        return

    # ---- JS 블록 ----
    out = []
    out.append(START)
    out.append("   *  · 서버(api/_lib/questions.js)가 48문항 풀에서 그날의 질문을 고르고, 문구·칩은 여기서 그립니다.")
    out.append("   *  · {name} 뒤 조사는 앱 qVars 가 그 선수 받침에 맞춰 {neun}·{eul}·{wa}·{ga} 를 바꿔 그립니다.")
    out.append("   *  · 앙케이트는 5문항 로테이션(모두 보기 4개). P5 보기는 고른 선수의 책에서 본인을 뺀 나머지 4명 —")
    out.append("   *    보기 이름은 서버가 주는 선수 키로 앱이 그 언어 선수 이름을 그립니다(bk.p5o1~4 는 서버가 없을 때 폴백). */")
    out.append("  var V351 = {")
    for li, lang in enumerate(LANGS):
        rows = []
        for q in qs:
            rows.extend(["fc.q%d" % q["n"], q["t"][lang]])
            for ci, ch in enumerate(q["c"][lang], 1):
                rows.extend(["fc.q%dh%d" % (q["n"], ci), ch])
        for p in polls:
            rows.extend(["bk.p%dq" % p["n"], p["q"][lang]])
            for oi, o in enumerate(p["o"][lang], 1):
                rows.extend(["bk.p%do%d" % (p["n"], oi), o])
        for key, per_lang in POLISH.items():
            if lang in per_lang:
                rows.extend([key, per_lang[lang]])
        for key, per_lang in fi.items():
            rows.extend([key, per_lang[lang]])
        out.append("    %s: {" % lang)
        body = []
        for i in range(0, len(rows), 2):
            body.append("      %s: %s" % (json.dumps(rows[i], ensure_ascii=False), json.dumps(rows[i + 1], ensure_ascii=False)))
        out.append(",\n".join(body))
        out.append("    }" + ("" if li == len(LANGS) - 1 else ","))
    out.append("  };")
    out.append("  Object.keys(V351).forEach(function (code) {")
    out.append("    if (!DICT[code]) return;")
    out.append("    Object.keys(V351[code]).forEach(function (k) { DICT[code][k] = V351[code][k]; });")
    out.append("  });")
    out.append("")
    block = "\n".join(out) + "\n"

    p = ROOT / "i18n.js"
    src = p.read_text(encoding="utf-8")
    if START in src and END in src:
        head, rest = src.split(START, 1)
        _, tail = rest.split(END, 1)
        src = head + block + END + tail
    elif END in src:
        head, tail = src.split(END, 1)
        src = head + block + END + tail
    else:
        print("FAIL — insertion point not found")
        sys.exit(1)
    p.write_text(src, encoding="utf-8")
    print("wrote V351 into i18n.js (%d keys per language)" % len(rows))


if __name__ == "__main__":
    main()
