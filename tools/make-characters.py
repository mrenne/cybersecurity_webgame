#!/usr/bin/env python3
"""
CTRL-C, CTRL-V: build character portraits from the 2D Character Creator art.

    python tools/make-characters.py <path-to-2d-character-creator>   # build portraits
    python tools/make-characters.py <path> --catalog                 # list every part
    python tools/make-characters.py <path> --sheet "Hair"            # contact sheet of one part type

Art: https://github.com/pjanaya/2d-character-creator (MIT, (c) 2020 Pablo Anaya).
The creator is NOT committed to this repo. Clone it next to this project
(for example ../vendor/2d-character-creator) and pass its path.

Recipes live in characters/cast.json. Each character lists parts by their
creator names ("Body 3", "Hair 14", ...) plus a color for each part, and a
set of expressions that swap only the face parts. Output goes to
assets/characters/<id>_<expression>.png (waist-up crop, transparent).
"""
import json, re, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
CAST = ROOT / "characters" / "cast.json"
OUT = ROOT / "assets" / "characters"


def load_ts_array(path, zindex=None):
    """Turn one of the creator's config .ts files (a plain data array) into Python data
    without running it: drop imports/exports, inline zIndex constants, then parse as JSON."""
    src = path.read_text(encoding="utf8")
    body = src[src.index("= [") + 2: src.rindex("]") + 1]
    if zindex:
        body = re.sub(r"zIndex\.(\w+)", lambda m: str(zindex[m.group(1)]), body)
    body = re.sub(r"//[^\n]*", "", body)
    body = re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', body)
    body = re.sub(r",(\s*[\]}])", r"\1", body)
    return json.loads(body)


def load_config(creator):
    cfg = creator / "src" / "config"
    ztxt = (cfg / "zIndex.ts").read_text(encoding="utf8")
    zindex = {k: int(v) for k, v in re.findall(r"(\w+):\s*(\d+)", ztxt)}
    parts = load_ts_array(cfg / "parts.ts", zindex)
    colors = load_ts_array(cfg / "colors.ts")
    types = load_ts_array(cfg / "partTypes.ts")
    return parts, colors, types


def index_parts(parts, colors, types):
    color_name = {c["id"]: c["name"] for c in colors}
    type_name = {t["id"]: t["name"] for t in types}
    idx = {}
    for p in parts:
        key = (p["name"], color_name.get(p.get("colorId")), p.get("bodyShapeId"))
        idx.setdefault(p["name"], []).append((key, p))
    return idx, color_name, type_name


def find_part(idx, color_name, name, color=None, body=None):
    options = idx.get(name)
    if not options:
        sys.exit(f"make-characters: no part named {name!r}")
    hits = [p for (n, c, b), p in options
            if (color is None or c == color) and (body is None or b is None or b == body)]
    if not hits:
        have = sorted({(color_name.get(p.get('colorId')), p.get('bodyShapeId')) for _, p in options}, key=str)
        sys.exit(f"make-characters: {name!r} has no color {color!r} for body shape {body}. Options: {have}")
    return hits[0]


def compose(creator, layers):
    imgs = sorted(layers, key=lambda im: im["zIndex"])
    canvas = None
    for im in imgs:
        f = creator / "public" / "character_parts" / (im["filename"] + ".png")
        if not f.exists():
            sys.exit(f"make-characters: missing image {f.name}")
        layer = Image.open(f).convert("RGBA")
        if canvas is None:
            canvas = Image.new("RGBA", layer.size, (0, 0, 0, 0))
        canvas.alpha_composite(layer)
    return canvas


def build(creator, cast, parts_idx, color_name):
    OUT.mkdir(parents=True, exist_ok=True)
    crop = cast.get("crop")  # [left, top, right, bottom] as fractions of the canvas
    made = []
    for ch in cast["characters"]:
        body = None
        base = []
        for spec in ch["parts"]:
            p = find_part(parts_idx, color_name, spec["name"], spec.get("color"), body)
            if p["partTypeId"] == 0:
                body = p.get("bodyShapeId")
            base.append(p)
        for expr, face in ch["expressions"].items():
            if expr in ch.get("handDrawn", []):   # retouched by hand: keep the PNG as it is
                continue
            layers = []
            face_types = set()
            face_parts = [find_part(parts_idx, color_name, s["name"], s.get("color"), body) for s in face]
            for fp in face_parts:
                face_types.add(fp["partTypeId"])
            for p in base:
                if p["partTypeId"] not in face_types:
                    layers += p["images"]
            for fp in face_parts:
                layers += fp["images"]
            img = compose(creator, layers)
            if crop:
                w, h = img.size
                img = img.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
            # trim empty columns left and right (keep the height so every portrait shares one scale)
            bbox = img.getbbox()
            if bbox:
                img = img.crop((bbox[0], 0, bbox[2], img.size[1]))
            target = cast.get("height")
            if target and img.size[1] > target:
                img = img.resize((round(img.size[0] * target / img.size[1]), target), Image.LANCZOS)
            out = OUT / f"{ch['id']}_{expr}.png"
            img.save(out, optimize=True)
            made.append(out)
            print("wrote", out.relative_to(ROOT))
    # the game reads names and portrait paths from this generated file
    manifest = {
        ch["id"]: {
            "name": ch["name"],
            "tag": ch.get("tag", ch["name"].upper()),
            "mood": next(iter(ch["expressions"])),
            "moods": {e: f"assets/characters/{ch['id']}_{e}.png" for e in ch["expressions"]},
        }
        for ch in cast["characters"]
    }
    js = OUT / "characters.js"
    js.write_text("// Generated by tools/make-characters.py. Do not edit by hand.\n"
                  "// " + cast.get("credit", "") + "\n"
                  "window.CHARACTERS = " + json.dumps(manifest, indent=2) + ";\n", encoding="utf8")
    print("wrote", js.relative_to(ROOT))
    return made


def sheet(creator, parts, color_name, type_name, type_label, base_names, color=None, box=(.2, 0, .8, .45)):
    """Contact sheet: every part of one type, drawn over a base character."""
    tid = [k for k, v in type_name.items() if v == type_label][0]
    idx, _, _ = index_parts(parts, [{"id": k, "name": v} for k, v in color_name.items()], [])
    base = [find_part(idx, color_name, n, c) for n, c in base_names]
    body = base[0].get("bodyShapeId")
    seen, cells = set(), []
    for p in parts:
        if p["partTypeId"] != tid or p["name"] in seen:
            continue
        if tid != 0 and p.get("bodyShapeId") not in (None, body):
            continue
        if color and color_name.get(p.get("colorId")) not in (color, None):
            continue
        seen.add(p["name"])
        layers = [im for b in base if b["partTypeId"] != tid for im in b["images"]] + p["images"]
        img = compose(creator, layers)
        w, h = img.size
        img = img.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
        img = img.resize((180, int(180 * img.size[1] / img.size[0])))
        cells.append((p["name"], img))
    cols = 8
    rows = (len(cells) + cols - 1) // cols
    ch = cells[0][1].size[1] + 20
    out = Image.new("RGB", (cols * 180, rows * ch), "white")
    d = ImageDraw.Draw(out)
    for i, (n, im) in enumerate(cells):
        x, y = (i % cols) * 180, (i // cols) * ch
        out.paste(im, (x, y), im)
        d.text((x + 4, y + ch - 16), n, fill="black")
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    creator = Path(sys.argv[1]).resolve()
    parts, colors, types = load_config(creator)
    idx, color_name, type_name = index_parts(parts, colors, types)
    if "--catalog" in sys.argv:
        for tid, tname in type_name.items():
            names = sorted({p["name"] for p in parts if p["partTypeId"] == tid},
                           key=lambda s: [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", s)])
            cols = sorted({color_name.get(p.get("colorId")) for p in parts if p["partTypeId"] == tid}, key=str)
            print(f"[{tid}] {tname}: {len(names)} parts\n   {', '.join(names)}\n   colors: {cols}")
        return
    if "--sheet" in sys.argv:
        label = sys.argv[sys.argv.index("--sheet") + 1]
        color = sys.argv[sys.argv.index("--color") + 1] if "--color" in sys.argv else None
        cast = json.loads(CAST.read_text(encoding="utf8"))
        base = cast["sheetBase"]
        if "--base" in sys.argv:   # draw the sheet over one of the cast instead
            who = sys.argv[sys.argv.index("--base") + 1]
            base = [c for c in cast["characters"] if c["id"] == who][0]["parts"]
        box = tuple(float(v) for v in sys.argv[sys.argv.index("--box") + 1].split(",")) if "--box" in sys.argv else (.2, 0, .8, .45)
        img = sheet(creator, parts, color_name, type_name, label, [(b["name"], b.get("color")) for b in base], color, box)
        dest = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else ROOT / f"sheet-{label}.png"
        img.save(dest)
        print("wrote", dest)
        return
    cast = json.loads(CAST.read_text(encoding="utf8"))
    build(creator, cast, idx, color_name)


if __name__ == "__main__":
    main()
