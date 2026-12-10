"""Draws Hanasou's app icons: a white speech bubble with 話 on an indigo gradient.
Run from the nihongo folder: python3 tools/make_icons.py   (needs Pillow and the Noto Sans CJK font)"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"


def draw(size, safe=1.0):
    S = 4 * size  # draw big, then shrink: smooth edges
    im = Image.new("RGB", (S, S))
    px = im.load()
    a, b = (124, 140, 255), (52, 34, 128)
    for y in range(S):
        for x in range(0, S):
            t = (x + y) / (2 * S)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    d = ImageDraw.Draw(im)
    c = S / 2
    w = S * 0.62 * safe
    hgt = S * 0.50 * safe
    x0, y0 = c - w / 2, c - hgt / 2 - S * 0.03 * safe
    # soft shadow
    sh = Image.new("L", (S, S), 0)
    ImageDraw.Draw(sh).rounded_rectangle([x0, y0 + S * 0.02, x0 + w, y0 + hgt + S * 0.02], radius=hgt * 0.36, fill=90)
    sh = sh.filter(ImageFilter.GaussianBlur(S * 0.02))
    im.paste((30, 20, 80), (0, 0), sh)
    d.rounded_rectangle([x0, y0, x0 + w, y0 + hgt], radius=hgt * 0.36, fill=(255, 255, 255))
    # the bubble's tail, bottom left
    tx = x0 + w * 0.22
    d.polygon([(tx, y0 + hgt - 2), (tx + w * 0.2, y0 + hgt - 2), (tx - w * 0.06, y0 + hgt + hgt * 0.30)], fill=(255, 255, 255))
    f = ImageFont.truetype(FONT, int(hgt * 0.74), index=0)
    box = d.textbbox((0, 0), "話", font=f)
    gw, gh = box[2] - box[0], box[3] - box[1]
    d.text((c - gw / 2 - box[0], y0 + hgt / 2 - gh / 2 - box[1]), "話", font=f, fill=(70, 64, 196))
    return im.resize((size, size), Image.LANCZOS)


draw(512).save("icons/icon-512.png")
draw(192).save("icons/icon-192.png")
draw(180).save("icons/apple-touch-icon.png")
draw(512, safe=0.8).save("icons/icon-maskable.png")
print("icons drawn")
