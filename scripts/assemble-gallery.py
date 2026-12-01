#!/usr/bin/env python3
"""Recompõe as duas imagens maiores a partir das partes versionadas no GitHub.
Sem dependências externas nem acesso ao Google Drive."""
from pathlib import Path
import base64
import hashlib

ASSETS = Path("assets/obras")
EXPECTED = {
    "07": (3357449, "f78b9166461e1ceba20d286237831859c5f73138d17ca5da069440652b6437d7"),
    "23": (7619222, "713734aa3e1f741bc2406633e74b49299dd0dbcaceed8c3579b50a4122f8f7e6"),
}
for key, (expected_size, expected_hash) in EXPECTED.items():
    pieces = sorted((ASSETS / "partes").glob(f"obra-{key}-*.b64"))
    if not pieces:
        raise SystemExit(f"Sem partes de imagem para obra-{key}")
    full = b"".join(part.read_bytes().strip() for part in pieces)
    raw = base64.b64decode(full, validate=True)
    digest = hashlib.sha256(raw).hexdigest()
    if len(raw) != expected_size or digest != expected_hash or not raw.startswith(b"\xff\xd8"):
        raise SystemExit(f"Imagem obra-{key} não passou na verificação de integridade")
    target = ASSETS / f"obra-{key}.jpg"
    target.write_bytes(raw)
    print(f"{target}: {len(raw)} bytes; sha256={digest}")
