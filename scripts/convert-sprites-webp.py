#!/usr/bin/env python3
"""Converte sprites Digimon e furniture de PNG para WebP q80 (uso unico, PR perf/sprites-webp-q80)."""
import glob
import os
from PIL import Image

for pattern in ("public/assets/digimon-voxel/*.png", "public/assets/furniture/*.png"):
    for png in sorted(glob.glob(pattern)):
        webp = png[:-4] + ".webp"
        Image.open(png).save(webp, "WEBP", quality=80, method=6)
        os.remove(png)
        print("converted", png, "->", webp)
