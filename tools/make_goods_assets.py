#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🛍️ 굿즈 오픈런 상품 이미지 정리 (v3.63) — assets/goods/*.webp

수아 님 지적(2026-12-12): "일부 webp(예: 왕부채 흰 원, 무드등 검은 사각)에 배경이 박혀 있습니다."
  · 원본: mini-apps/dk-goods-demo/assets/{fan,mood,rabbit}.png
          work/dk-v362-cute-mockup/assets/uniform-{jacket,shirt,worlds}-cut.png
  · 손보는 것
    1) 사진에서 따낸 흰 배경 테두리(흰 헤일로) 제거 — 어두운 카드에서 흰 원/네모로 보이던 원인
    2) 따낸 가장자리의 반투명 흰 픽셀을 흰 배경 기준으로 되돌려(unpremultiply) 실제 색으로
    3) 누끼 안쪽 미세 구멍(딮끼 오른쪽 소매 등)을 둘레 색으로 메움
    4) 사방에 투명 여백을 둬서 CSS drop-shadow 가 사각형으로 보이지 않게
    5) 투명 알파를 살린 WebP(화면용) + PNG(원본 보관용) 저장
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..'))
OUT = os.path.join(APP, 'assets', 'goods')
SRC_DIR = os.path.abspath(os.path.join(APP, '..', '..', 'mini-apps', 'dk-goods-demo', 'assets'))
CUT_DIR = os.path.abspath(os.path.join(APP, '..', 'dk-v362-cute-mockup', 'assets'))

JOBS = [
    # (출력 이름, 원본 경로, 흰 테두리 다듬기 횟수)
    ('mood.webp', os.path.join(SRC_DIR, 'mood.png'), 0),
    ('fan.webp', os.path.join(SRC_DIR, 'fan.png'), 2),
    ('rabbit.webp', os.path.join(SRC_DIR, 'rabbit.png'), 2),
    ('jacket.webp', os.path.join(CUT_DIR, 'uniform-jacket-cut.png'), 0),
    ('shirt.webp', os.path.join(CUT_DIR, 'uniform-shirt-cut.png'), 0),
    ('worlds.webp', os.path.join(CUT_DIR, 'uniform-worlds-cut.png'), 0),
]


def unpremultiply_white(a):
    """반투명 픽셀의 색은 흰 배경과 섞인 값입니다. 되돌려 실제 색으로."""
    rgb = a[:, :, :3].astype(np.float32)
    al = a[:, :, 3].astype(np.float32) / 255.0
    m = (al > 0.02) & (al < 0.995)
    if not m.any():
        return a
    c = rgb[m]
    a0 = al[m][:, None]
    fixed = (c - 255.0 * (1.0 - a0)) / np.maximum(a0, 0.02)
    a[m, :3] = np.clip(fixed, 0, 255).astype(np.uint8)
    return a


def trim_white_halo(a, passes):
    """투명 영역에 닿은 흰 테두리 픽셀을 바깥부터 조금씩 지웁니다 (사진 배경 잔여)."""
    al = a[:, :, 3]
    rgb = a[:, :, :3].astype(np.int16)
    for _ in range(passes):
        opaque = al > 0
        grown = ndimage.binary_dilation(~opaque, iterations=1)
        near_white = (rgb > 228).all(axis=2)
        kill = opaque & grown & near_white
        if not kill.any():
            break
        al[kill] = 0
    a[:, :, 3] = al
    return a


def fill_pinholes(a, max_area=40):
    """누끼 안쪽에 뚫린 작은 투명 구멍을 둘레 색으로 메웁니다 (딮끼 소매 등)."""
    al = a[:, :, 3]
    trans = al < 40
    lab, n = ndimage.label(trans)
    if n == 0:
        return a
    border = set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])
    _, (iy, ix) = ndimage.distance_transform_edt(trans, return_indices=True)
    for i in range(1, n + 1):
        if i in border:
            continue
        ys, xs = np.where(lab == i)
        if len(ys) > max_area:
            continue
        a[ys, xs, :3] = a[iy[ys, xs], ix[ys, xs], :3]
        a[ys, xs, 3] = 255
    return a


def pad_transparent(im, ratio=0.05):
    w, h = im.size
    p = int(round(max(w, h) * ratio))
    out = Image.new('RGBA', (w + 2 * p, h + 2 * p), (0, 0, 0, 0))
    out.paste(im, (p, p))
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, src, halo in JOBS:
        im = Image.open(src).convert('RGBA')
        a = np.array(im)
        a = unpremultiply_white(a)
        if halo:
            a = trim_white_halo(a, halo)
        a = fill_pinholes(a)
        # 아주 옅은 잔여 알파는 0 으로 (흰 테두리 방지)
        a[:, :, 3] = np.where(a[:, :, 3] < 18, 0, a[:, :, 3])
        im = Image.fromarray(a, 'RGBA')
        im = pad_transparent(im, 0.05)
        webp = os.path.join(OUT, name)
        png = os.path.join(OUT, name.replace('.webp', '.png'))
        im.save(webp, 'WEBP', quality=92, method=6, alpha_quality=100)
        im.save(png, 'PNG', optimize=True)
        print('wrote', name, im.size, os.path.getsize(webp), 'bytes ·', os.path.getsize(png), 'bytes (png)')


if __name__ == '__main__':
    main()
