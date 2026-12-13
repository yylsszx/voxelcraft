#!/usr/bin/env python3
"""VoxelCraft - PWA 图标生成（原创像素画：等距草方块 + 渐变天空背景）"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
os.makedirs(OUT, exist_ok=True)

# 调色（与游戏内材质一致的风格）
SKY_TOP = (98, 155, 224)
SKY_BOT = (168, 210, 240)
GRASS_T = [(96, 158, 56), (104, 168, 62), (86, 146, 50), (110, 175, 68)]
DIRT = [(134, 96, 67), (122, 86, 58), (142, 104, 72), (116, 82, 55)]
STONE = [(125, 125, 125), (115, 115, 115), (135, 135, 135), (120, 120, 122)]
SHADE = 0.62  # 右侧暗面系数


def px(draw, x, y, c, s, alpha=255):
    draw.rectangle([x * s, y * s, x * s + s - 1, y * s + s - 1], fill=c + (alpha,))


def draw_block(draw, ox, oy, s):
    """在 16x16 网格坐标系画等距方块（ox/oy 为方块左上角网格原点）"""
    # 顶面（菱形 8x8）
    for row in range(8):
        for col in range(8):
            if 8 - row - 1 < col < 8 + row:
                if row + col < 8:
                    continue
                c = GRASS_T[(row * 3 + col) % 4]
                x = ox + col + (8 - row) - 8 + 4
                y = oy + row + col // 2
                if 0 <= x < 16 and 0 <= y < 16:
                    px(draw, x, y, c, s)
    # 简化方案：直接画三块平行四边形
    return


def draw_iso(draw, s):
    """直接按 16x16 像素网格绘制等距小方块"""
    g = Image.new('RGBA', (16, 16))
    d = ImageDraw.Draw(g)

    import random
    random.seed(7)

    # 顶面：菱形（等距投影）
    top = [
        (7, 2), (8, 2),
        (5, 3), (6, 3), (7, 3), (8, 3), (9, 3), (10, 3),
        (4, 4), (5, 4), (6, 4), (7, 4), (8, 4), (9, 4), (10, 4), (11, 4),
        (3, 5), (4, 5), (5, 5), (6, 5), (7, 5), (8, 5), (9, 5), (10, 5), (11, 5), (12, 5),
        (3, 6), (4, 6), (5, 6), (6, 6), (7, 6), (8, 6), (9, 6), (10, 6), (11, 6), (12, 6),
        (4, 7), (5, 7), (6, 7), (7, 7), (8, 7), (9, 7), (10, 7), (11, 7),
        (5, 8), (6, 8), (7, 8), (8, 8), (9, 8), (10, 8),
        (6, 9), (7, 9), (8, 9), (9, 9),
        (7, 10), (8, 10),
    ]
    # 左面
    left = [
        (4, 6), (3, 7), (4, 7),
    ]
    # 手工逐面绘制更可控：分别画顶/左/右三面
    # 顶面（上三角带）: y=2..10
    for (x, y) in top:
        c = GRASS_T[(x * 5 + y * 3) % 4]
        d.rectangle([x, y, x, y], fill=c)
    # 左面 x=3..7, y = 8..14（从左边缘向下）
    for yy in range(11, 15):
        for xx in range(2, 8):
            if (xx - 2) + (yy - 11) < 7:
                c = DIRT[(xx * 3 + yy) % 4]
                d.rectangle([xx, yy, xx, yy], fill=tuple(int(v * 0.78) for v in c))
    # 右面
    for yy in range(11, 15):
        for xx in range(8, 14):
            if (13 - xx) + (yy - 11) < 7:
                c = DIRT[(xx * 7 + yy * 5) % 4]
                d.rectangle([xx, yy, xx, yy], fill=tuple(int(v * SHADE) for v in c))
    # 侧面草皮边
    for i in range(7):
        c = GRASS_T[(i * 5) % 4]
        d.rectangle([2 + i, 11 + (6 - i) - 6 + 0, 2 + i, 11], fill=c)  # 顶部草皮左
        d.rectangle([7, 10, 7 + i, 10], fill=c)
    # 重新精绘左/右面（覆盖）：左侧亮些的泥土
    for yy in range(10, 15):
        for xx in range(2, 8):
            t = (xx - 2) + (yy - 10)
            if t <= 6 and yy >= 10:
                base = DIRT[(xx * 3 + yy * 2) % 4]
                c = tuple(int(v * 0.82) for v in base)
                if t <= 1:  # 顶部一行草
                    c = GRASS_T[(xx + yy) % 4]
                d.rectangle([xx, yy, xx, yy], fill=c)
    for yy in range(10, 15):
        for xx in range(8, 14):
            t = (13 - xx) + (yy - 10)
            if t <= 6:
                base = DIRT[(xx * 5 + yy * 3) % 4]
                c = tuple(int(v * SHADE) for v in base)
                if t <= 1:
                    c = tuple(int(v * SHADE) for v in GRASS_T[(xx + yy) % 4])
                d.rectangle([xx, yy, xx, yy], fill=c)
    return g


def make_icon(size, maskable=False):
    img = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(img)
    # 垂直渐变天空
    for y in range(size):
        t = y / size
        c = tuple(int(SKY_TOP[i] + (SKY_BOT[i] - SKY_TOP[i]) * t) for i in range(3))
        d.rectangle([0, y, size, y], fill=c + (255,))

    # 等距方块（居中，占 72%）
    if maskable:
        bs = int(size * 0.62)
        pad = (size - bs) // 2
    else:
        bs = int(size * 0.76)
        pad = (size - bs) // 2
    block = draw_iso(ImageDraw.Draw(Image.new('RGBA', (16, 16))), 1)
    block = block.resize((bs, bs), Image.NEAREST)
    img.alpha_composite(block, (pad, pad))
    return img


for name, size, maskable in [
    ('icon-192.png', 192, False),
    ('icon-512.png', 512, False),
    ('maskable-512.png', 512, True),
    ('apple-touch-icon.png', 180, False),
    ('favicon-32.png', 32, False),
]:
    make_icon(size, maskable).save(os.path.join(OUT, name))
    print('生成', name)

print('完成')
