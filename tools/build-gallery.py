#!/usr/bin/env python3
"""Resize gallery photos into web copies and write assets/gallery/manifest.json.

Put originals in  gallery-source/biobuzz/  and  gallery-source/decode/  (any subfolders ok),
then from the site root run:   python3 tools/build-gallery.py
Needs Pillow:  pip3 install pillow
Outputs (per photo): assets/gallery/<album>/<id>-t.webp (grid, 720px long side)
                     assets/gallery/<album>/<id>-l.webp (lightbox, 1800px long side)
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "gallery-source"
OUT = ROOT / "assets" / "gallery"
ALBUMS = {"biobuzz": "BIOBUZZ", "decode": "DECODE"}
EXT = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".tif", ".tiff"}
THUMB, LARGE = 720, 1800

try:
    from pillow_heif import register_heif_opener; register_heif_opener()
except Exception:
    pass

def save(im, path, long_side, q):
    im = im.copy(); im.thumbnail((long_side, long_side), Image.LANCZOS)
    im.save(path, "WEBP", quality=q, method=6)
    return im.size

manifest = {"albums": []}
for key, title in ALBUMS.items():
    files = sorted(p for p in (SRC / key).rglob("*") if p.suffix.lower() in EXT) if (SRC / key).is_dir() else []
    (OUT / key).mkdir(parents=True, exist_ok=True)
    photos = []
    for i, p in enumerate(files, 1):
        pid = f"{key}-{i:04d}"
        try:
            im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
        except Exception as e:
            print("skip", p.name, e, file=sys.stderr); continue
        w, h = save(im, OUT / key / f"{pid}-t.webp", THUMB, 72)
        save(im, OUT / key / f"{pid}-l.webp", LARGE, 78)
        photos.append({"id": pid, "w": w, "h": h})
    print(f"{title}: {len(photos)} photos")
    manifest["albums"].append({"key": key, "title": title, "photos": photos})
data = json.dumps(manifest, separators=(",", ":"))
(OUT / "manifest.json").write_text(data)
# Script copy so gallery.html also works when opened straight from disk (file://).
(OUT / "manifest.js").write_text(f"window.GALLERY_MANIFEST={data};\n")
