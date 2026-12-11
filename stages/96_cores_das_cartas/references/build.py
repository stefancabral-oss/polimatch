"""Gera as 20 cartas de política com uma pedra por pessoa (ICM 96, #389).

Uso, da raiz do repositório, no macOS (a máscara da pessoa vem do Vision):
    python3 stages/96_cores_das_cartas/references/build.py [--masks]

--masks gera de novo as máscaras em output/masks com personmask.swift; sem ele,
usa as máscaras guardadas. As artes de origem são as do estágio 29, conferidas
pelo SHA-256 do manifesto de lá; elas não mudam.
"""
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from recolor import WINDOW, recolor, replace_subtitle, subtitle_box, text_color  # noqa: E402

ROOT = HERE.parents[2]
STAGE = HERE.parent
SOURCE = json.loads((ROOT / "stages/29_political_chromas/output/manifest.json").read_text())
GEMS = json.loads((HERE / "gems.json").read_text())
FONT = ("/System/Library/Fonts/Palatino.ttc", 2)  # Palatino Bold, do macOS
EDITION = GEMS["edition"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_suffix(path.suffix + ".pending")
    with pending.open("wb") as out:
        out.write(data)
        out.flush()
        os.fsync(out.fileno())
    pending.replace(path)
    assert path.read_bytes() == data


def person_mask(card_id, master, regenerate):
    target = STAGE / "output/masks" / f"{card_id}.png"
    if regenerate or not target.exists():
        tool = Path(tempfile.gettempdir()) / "polimatch-personmask"
        if not tool.exists():
            subprocess.run(["swiftc", "-O", str(HERE / "personmask.swift"), "-o", str(tool)], check=True)
        raw = Path(tempfile.gettempdir()) / f"polimatch-mask-{card_id}.png"
        subprocess.run([str(tool), str(master), str(raw)], check=True, capture_output=True)
        buffer = io.BytesIO()
        Image.open(raw).convert("L").save(buffer, format="PNG", optimize=True)
        write_atomic(target, buffer.getvalue())
    return target


def webp(image, width):
    resized = image.resize((width, round(width * 7 / 5)), Image.Resampling.LANCZOS)
    quality = 90
    while True:
        buffer = io.BytesIO()
        resized.save(buffer, format="WEBP", quality=quality, method=6)
        data = buffer.getvalue()
        if len(data) < 600000:
            return data, resized.height, quality
        quality -= 2
        assert quality >= 76


def main():
    regenerate = "--masks" in sys.argv
    by_id = {item["id"]: item for item in SOURCE}
    runtime, evidence, before_after = [], [], []
    for gem in GEMS["cards"]:
        source = by_id[gem["id"]]
        master = ROOT / source["master"]
        assert sha(master.read_bytes()) == source["masterSha256"], gem["id"]
        mask_path = person_mask(gem["id"], master, regenerate)
        rgb = np.asarray(Image.open(master).convert("RGB")) / 255.0
        person = np.asarray(Image.open(mask_path).convert("L")) / 255.0
        assert person.shape == rgb.shape[:2], gem["id"]
        out, weight = recolor(rgb, person, gem)
        image = Image.fromarray((out * 255 + 0.5).astype("uint8"))
        label = f"{gem['gem'].upper()} • POLÍTICOS 2026"
        image = replace_subtitle(image, label, text_color(rgb, gem), FONT, subtitle_box(rgb))
        # A pessoa sai idêntica: nenhum pixel de peso zero dentro da máscara muda.
        x0, y0, x1, y1 = WINDOW
        core = np.zeros(person.shape, bool)
        core[y0:y1, x0:x1] = person[y0:y1, x0:x1] >= 0.92
        original = np.asarray(Image.open(master).convert("RGB"))
        changed = int((np.asarray(image) != original).any(-1)[core].sum())
        assert changed == 0, (gem["id"], changed)
        variants = []
        for width in (530, 1060):
            data, height, quality = webp(image, width)
            path = f"/chromas/politicos/{gem['id']}-v03-{sha(data)[:8]}-{width}.webp"
            write_atomic(ROOT / "app/public" / path.lstrip("/"), data)
            variants.append({"src": path, "width": width, "height": height, "sha256": sha(data), "bytes": len(data), "quality": quality})
        art = {
            "id": gem["id"], "name": source["name"], "src": variants[0]["src"],
            "srcset": ", ".join(f"{v['src']} {v['width']}w" for v in variants),
            "width": 1060, "height": 1484, "aiEdited": True, "edition": EDITION,
            "gem": gem["gem"], "masterSha256": source["masterSha256"],
        }
        runtime.append(art)
        evidence.append({
            **art, "hex": gem["hex"], "colorSource": gem["source"],
            "master": source["master"], "mask": str(mask_path.relative_to(ROOT)),
            "maskSha256": sha(mask_path.read_bytes()),
            "personPixels": int(core.sum()), "personPixelsChanged": changed,
            "recoloredShare": round(float((weight > 0.5).mean()), 4),
            "subtitle": label, "variants": variants,
        })
        before_after.append((Image.open(master).convert("RGB"), image))
        print(gem["id"], gem["gem"], sum(v["bytes"] for v in variants), flush=True)
    (ROOT / "app/src/political-chromas.json").write_text(json.dumps(runtime, ensure_ascii=False, indent=2) + "\n")
    (STAGE / "output/manifest.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n")
    # Folha de revisão: antes (em cima) e depois (embaixo), cinco por linha.
    w, h = 212, 297
    sheet = Image.new("RGB", (5 * w, 8 * h), "white")
    for i, (old, new) in enumerate(before_after):
        col, row = i % 5, (i // 5) * 2
        sheet.paste(old.resize((w, h)), (col * w, row * h))
        sheet.paste(new.resize((w, h)), (col * w, (row + 1) * h))
    sheet.save(STAGE / "output/review.jpg", quality=86, optimize=True)


if __name__ == "__main__":
    main()
