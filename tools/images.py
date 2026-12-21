"""Prépare les images du site depuis les originaux WhatsApp (dossier DarVision). Usage : python tools/images.py"""
import pathlib, shutil
import cv2
import numpy as np
from PIL import Image, ImageDraw

SITE = pathlib.Path(__file__).resolve().parents[1]
SRC, OUT = SITE.parent, SITE / "site" / "img"
OUT.mkdir(parents=True, exist_ok=True)
find = lambda s: next(SRC.glob(f"*{s}.jpeg"))

def save(im, name):
    im = im.convert("RGB")
    if im.width > 1000: im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", quality=66, method=6)
    w = min(720, im.width)
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(OUT / f"{name}-s.webp", quality=58, method=6)
    print(name, im.size)

for name, t in {"entree": "2.39.30 AM", "pierre": "2.39.43 AM", "terrasse": "2.40.44 AM", "villa-soir": "2.41.09 AM",
                "villa-jour": "2.41.21 AM", "maquette": "2.43.31 AM", "villa-salon": "2.43.32 AM", "salon": "2.43.36 AM",
                "hero": "2.44.00 AM", "balcons": "2.46.23 AM", "arcades": "2.46.24 AM"}.items():
    save(Image.open(find(t)), name)

# Capture du logiciel : on retire seulement les éléments d'interface
im = Image.open(find("2.39.32 AM")).convert("RGB")
ImageDraw.Draw(im).rectangle((1160, 30, 1275, 172), fill="white")
save(im.crop((0, 30, 1240, 760)), "plan3d")

# Logo : le fond noir devient transparent, les couleurs restent celles du fichier
a = np.asarray(Image.open(find("2.43.40 AM")).convert("RGB")).astype(float)
m = a.max(2)
alpha = np.clip((m - 7) / 22, 0, 1)
logo = Image.fromarray(np.dstack([np.clip(a / np.maximum(alpha, .35)[..., None], 0, 255) * (alpha > 0)[..., None], alpha * 255]).astype("uint8"), "RGBA")
for name, box, w in (("logo", (50, 78, 1230, 716), 720), ("mark", (255, 78, 1042, 456), 240), ("word", (84, 456, 1196, 586), 420)):
    c = logo.crop(box)
    c.resize((w, round(c.height * w / c.width)), Image.LANCZOS).save(OUT / f"{name}.webp", quality=78, method=6)
c = Image.new("RGB", (256, 256), "white")
k = logo.crop((255, 78, 1042, 456)).resize((232, 111), Image.LANCZOS)
c.paste(k, (12, 72), k)
c.save(OUT / "icon.png")

for name, t in (("video1", "2.46.30 AM"), ("video2", "2.43.42 AM")):
    f = next(SRC.glob(f"*{t}.mp4"))
    shutil.copy(f, OUT / f"{name}.mp4")
    ok, fr = cv2.VideoCapture(str(f)).read()
    Image.fromarray(fr[:, :, ::-1]).save(OUT / f"{name}.webp", quality=66, method=6)

# Logo pour fond sombre : le gris anthracite passe en blanc, l'or ne change pas
for name in ("logo", "mark", "word"):
    p = np.asarray(Image.open(OUT / f"{name}.webp").convert("RGBA")).copy()
    c = p[..., :3].astype(int)
    p[(c.max(2) - c.min(2)) < 45, :3] = 255
    Image.fromarray(p).save(OUT / f"{name}-w.webp", quality=78, method=6)
