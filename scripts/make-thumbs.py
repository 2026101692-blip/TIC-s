#!/usr/bin/env python3
"""Gera miniaturas responsivas preservando proporção e sem recortar obras."""
from pathlib import Path
from PIL import Image, ImageOps

source=Path("assets/obras")
dest=source/"miniaturas"
dest.mkdir(parents=True,exist_ok=True)
files=sorted(source.glob("obra-*.jpg"))
assert len(files)==28, f"Esperadas 28 imagens; encontradas {len(files)}"
for file in files:
    output=dest/file.name
    with Image.open(file) as original:
        photo=ImageOps.exif_transpose(original)
        photo.thumbnail((480,400), Image.Resampling.LANCZOS)
        if photo.mode not in ("RGB","L"): photo=photo.convert("RGB")
        photo.save(output,format="JPEG",quality=78,optimize=True,progressive=True)
        print(f"{output}: {output.stat().st_size} bytes")
