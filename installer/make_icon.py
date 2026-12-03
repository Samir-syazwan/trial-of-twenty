"""Draws the game icon (a gold rune in a blood-red seal) as icon.png and icon.ico.

Run once with Pillow installed: python installer/make_icon.py
The results are committed, so the build does not need Pillow.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
S = 512
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse((24, 24, S - 24, S - 24), fill=(255, 40, 30, 150))
img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))
d.ellipse((40, 40, S - 40, S - 40), fill=(20, 4, 6, 255), outline=(201, 162, 39, 255), width=18)
for r, color in ((190, (90, 6, 11, 255)), (150, (58, 10, 16, 255))):
    d.ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), fill=color)
gold = (242, 207, 91, 255)
w = 26
# rune: a diamond on two legs
top, mid, bottom = 120, 300, 400
d.line([(256, top), (346, 210), (256, mid), (166, 210), (256, top)], fill=gold, width=w, joint="curve")
d.line([(256, mid), (176, bottom)], fill=gold, width=w)
d.line([(256, mid), (336, bottom)], fill=gold, width=w)
img.save(HERE / "icon.png")
img.save(HERE / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.resize((64, 64), Image.LANCZOS).save(HERE.parent / "frontend" / "public" / "favicon.png")
print("icon.png, icon.ico and frontend/public/favicon.png written")
