#!/usr/bin/env python3
"""Share-card art for The Crooked Nook (Laingsburg MI) — websites lane build 2026-11-26.
Own painter, pine/parchment/marigold palette matching the site. Facts only."""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
def serif_path():
    for c in ["/System/Library/Fonts/Supplemental/Iowan Old Style Bold.ttf",
              "/System/Library/Fonts/Supplemental/Palatino Bold.ttf",
              "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
              "/System/Library/Fonts/SuperClarendon.ttc",
              "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
              "/System/Library/Fonts/Helvetica.ttc"]:
        if os.path.exists(c): return c
    return c
import os
SERIF = serif_path()
MONO = "/System/Library/Fonts/SFNSMono.ttf" if os.path.exists("/System/Library/Fonts/SFNSMono.ttf") else "/System/Library/Fonts/Menlo.ttc"
PINE = (29, 46, 35); PINE_DK = (21, 34, 26); PAPER = (246, 239, 222); CARD = (251, 246, 234)
INK = (34, 29, 21); MARIGOLD = (201, 132, 43); PLUM = (109, 59, 94); SOFT = (228, 220, 198)

def F(path, size): return ImageFont.truetype(path, size, index=0)

def tracked_w(d, s, font, tracking):
    total = 0
    for ch in s: total += d.textlength(ch, font=font) + tracking
    return max(total - tracking, 0)

def tracked_text(d, xy, s, font, fill, tracking):
    x, y = xy
    for ch in s:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + tracking

im = Image.new("RGB", (W, H), PINE)
d = ImageDraw.Draw(im)
# faint starfield + dashed route arriving at a pin bottom-right (mirrors the site hero)
import random
random.seed(1121)
for _ in range(90):
    x, y = random.randrange(0, W), random.randrange(0, 210)
    r = random.choice([1, 1, 2])
    d.ellipse((x, y, x + r, y + r), fill=(243, 234, 214))
y0 = 168
for x in range(0, W, 26):
    d.rectangle((x, y0, x + 13, y0 + 2), fill=MARIGOLD)
d.ellipse((1022, 152, 1054, 184), fill=PLUM, outline=PAPER, width=3)
# shelf strip along bottom (book spines)
x = 0
cycle = [(PINE_DK, 12), (MARIGOLD, 7), (PLUM, 7), ((238, 227, 202), 6), (PINE, 12),
         ((168, 106, 29, 255), 6), (PLUM, 11), ((39, 65, 47), 13)]
i = 0
while x < W:
    col, w = cycle[i % len(cycle)]
    d.rectangle((x, 588, x + w - 2, H), fill=col[:3])
    x += w; i += 1
# marigold frame ticks
d.rectangle((0, 0, W, 4), fill=MARIGOLD); d.rectangle((0, H - 4, W, H), fill=(21, 34, 26))
d.rectangle((0, 0, 4, 210), fill=MARIGOLD); d.rectangle((W - 4, 0, W, 210), fill=MARIGOLD)

lab = F(MONO, 20); title = F(SERIF, 96); sub = F(SERIF, 34); addr = F(MONO, 21)
t1 = "LAINGSBURG'S ONLY BOOKSTORE · MI"
while tracked_w(d, t1, lab, 4) > 1140: t1 = t1[:-1]
tracked_text(d, (60, 226), t1, lab, (201, 132, 43), 4)
d.text((60, 262), "The Crooked Nook", font=title, fill=PAPER)
d.text((62, 388), "Books in every genre · stuffies · gifts", font=sub, fill=SOFT)
d.text((62, 438), "Downtown Laingsburg — open since Nov 21, 2026", font=sub, fill=SOFT)
line = "260 E GRAND RIVER ROAD · LAINGSBURG, MI 48848"
while d.textlength(line, font=addr) > 1040: line = line[:-1]
d.text((62, 520), line, font=addr, fill=(201, 132, 43))
im.save("public/og.png")
print("wrote public/og.png", im.size)
