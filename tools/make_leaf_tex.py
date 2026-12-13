#!/usr/bin/env python3
"""Generates tileable leaf-pattern textures (original art, CC0) for the Blender tree generator. usage: make_leaf_tex.py OUTDIR [bark.jpg]"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def leafmap(name, base, cols, n=420, size=(9, 19), seed=1):
    random.seed(seed); S = 256; im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im)
    for k in range(n):
        x, y = random.uniform(0, S), random.uniform(0, S); a = random.uniform(0, math.pi); L = random.uniform(*size); W = L * random.uniform(0.38, 0.5)
        c = random.choice(cols); c = tuple(max(0, min(255, int(v * random.uniform(0.82, 1.15)))) for v in c)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                px, py = x + ox, y + oy
                if px < -30 or px > S + 30 or py < -30 or py > S + 30: continue
                pts = []
                for t in range(0, 17):
                    u = t / 16 * 2 * math.pi; lx = math.cos(u) * L / 2; ly = math.sin(u) * W / 2 * (0.6 + 0.4 * abs(math.cos(u)) ** 0.5)
                    pts.append((px + lx * math.cos(a) - ly * math.sin(a), py + lx * math.sin(a) + ly * math.cos(a)))
                d.polygon(pts, fill=c)
                d.line([(px - math.cos(a) * L / 2, py - math.sin(a) * L / 2), (px + math.cos(a) * L / 2, py + math.sin(a) * L / 2)], fill=tuple(min(255, v + 28) for v in c), width=1)
    im = im.filter(ImageFilter.GaussianBlur(0.6)); im.save(os.path.join(out, name + '.jpg'), quality=88)
G = [(46, 112, 38), (58, 128, 44), (38, 96, 36), (74, 140, 50)]
leafmap('leaf_green_a', (22, 58, 20), G, seed=1)
leafmap('leaf_green_b', (26, 66, 24), [(70, 130, 40), (92, 150, 48), (52, 112, 40)], seed=2)
leafmap('leaf_green_c', (30, 70, 24), [(110, 150, 44), (130, 160, 52), (84, 132, 40), (150, 150, 50)], seed=3)
leafmap('leaf_autumn', (40, 62, 22), [(150, 120, 30), (170, 96, 30), (96, 130, 40), (186, 140, 40)], seed=4)
leafmap('leaf_lilac', (40, 70, 40), [(150, 110, 190), (170, 130, 210), (126, 90, 170), (96, 130, 70)], seed=5, size=(7, 13), n=600)
leafmap('leaf_pine', (14, 44, 26), [(24, 78, 44), (34, 96, 52), (18, 64, 38)], seed=6, size=(14, 26), n=380)
if len(sys.argv) > 2:
    b = Image.open(sys.argv[2]).convert('RGB').resize((256, 256)); b.save(os.path.join(out, 'bark.jpg'), quality=88)
