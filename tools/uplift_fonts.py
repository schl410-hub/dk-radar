"""v3.42.0 ② 글씨 크기 — 기본(보통) 상향 + 크게(+15%)

CSS 의 px 고정 font-size 를 `calc(<새 기본> * var(--fs))` 로 바꿉니다.
- 보통(--fs:1)  : 새 기본값 (본문 12.5→13.5 · 라벨 8.5→10 · 칩 10→11)
- 크게(--fs:1.15): 그 위에서 +15%

사용: python3 tools/uplift_fonts.py [--apply]
(인자 없이 실행하면 바뀔 값만 미리 보여 줍니다.)
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ['styles.css', 'home.css', 'desktop.css', 'langmenu.css']

# 기존 px → 새 기본 px (작은 라벨일수록 더 올려 가독성을 확보하되, 크기 순서는 유지)
MAP = {
    6: 6.6, 6.5: 7.2, 6.8: 7.5, 6.9: 7.6, 7: 7.7, 7.1: 7.8, 7.2: 7.9,
    7.5: 8.6, 8: 9.0, 8.2: 9.2, 8.4: 9.6, 8.5: 10.0, 8.6: 10.0, 8.8: 10.1,
    9: 10.3, 9.2: 10.4, 9.5: 10.6, 10: 11.0, 10.5: 11.3, 10.8: 11.5,
    11: 11.8, 11.2: 11.9, 11.3: 12.0, 11.5: 12.2, 12: 12.8, 12.2: 12.9,
    12.5: 13.5, 13: 13.8, 13.5: 14.2, 14: 14.7, 14.5: 15.2, 15: 15.7,
    15.5: 16.2, 16: 16.7, 17: 17.7, 18: 18.7, 19: 19.7, 20: 20.7, 21: 21.7,
    22: 22.7, 23: 23.7, 24: 24.7, 30: 30.7, 38: 38.7, 42: 42.7,
}

RX = re.compile(r'font-size:\s*([0-9]+(?:\.[0-9]+)?)px')


def new_px(old: float) -> float:
    if old in MAP:
        return MAP[old]
    # 표에 없는 값 — 1.09배로 올리고 0.1px 단위로 맞춥니다.
    return round(old * 1.09, 1)


def fmt(v: float) -> str:
    return ('%.1f' % v).rstrip('0').rstrip('.')


def convert(text: str):
    stats = {}
    def sub(m):
        old = float(m.group(1))
        nx = new_px(old)
        stats[old] = stats.get(old, 0) + 1
        return 'font-size: calc(%spx * var(--fs))' % fmt(nx)
    return RX.sub(sub, text), stats


def main():
    apply = '--apply' in sys.argv
    total = {}
    for name in FILES:
        p = ROOT / name
        src = p.read_text(encoding='utf-8')
        out, stats = convert(src)
        n = int(sum(stats.values()))
        print('%-12s %4d곳' % (name, n))
        for old in sorted(stats):
            print('    %5spx → %5spx ×%d' % (fmt(old), fmt(new_px(old)), stats[old]))
            total[old] = total.get(old, 0) + stats[old]
        if apply and n:
            p.write_text(out, encoding='utf-8')
    print('합계 %d곳' % sum(total.values()))
    if not apply:
        print('(--apply 를 붙이면 실제로 씁니다)')


if __name__ == '__main__':
    main()
