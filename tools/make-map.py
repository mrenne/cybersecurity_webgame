#!/usr/bin/env python3
"""
CTRL-C, CTRL-V: build the Port Calder map shapes.

    python tools/make-map.py                 # writes assets/map/map-data.js
    python tools/make-map.py --preview out.png

Reads map/calder-bay.fmg.json: a land/water mask and river courses sampled
from a map made with Azgaar's Fantasy Map Generator (MIT). Traces smooth
coastlines from the mask (marching squares on a blurred copy), simplifies
them, and writes SVG path data the game draws in its own style.
"""
import base64, gzip, json, sys
from pathlib import Path
from PIL import Image, ImageFilter, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "map" / "calder-bay.fmg.json"
OUT = ROOT / "assets" / "map" / "map-data.js"
PAD = 8          # border carried past the map edge so every land shape closes off-screen
BLUR = 1.6       # smoothing before tracing (map pixels)

# ---- street layer (map units, 320 x 240) ----
# Grids are rotated lattices clipped to land; outskirts thin out. A district's
# grid is anchored on (x, y): put that on a story place (PLACES in story.js)
# and its named streets run right past it.
DISTRICTS = [
    {"name": "downtown",    "x": 120, "y": 138, "r": 30, "step": 4.0, "angle": 14},   # NCDF Field Office
    {"name": "elm heights", "x": 60,  "y": 165, "r": 28, "step": 4.8, "angle": -6},   # your apartment
    {"name": "northside",   "x": 62,  "y": 64,  "r": 24, "step": 5.5, "angle": 8},
    {"name": "east shore",  "x": 265, "y": 136, "r": 26, "step": 6.5, "angle": 28},   # treatment plant
    {"name": "bayview",     "x": 205, "y": 214, "r": 22, "step": 5.5, "angle": -10},
    {"name": "north point", "x": 226, "y": 40,  "r": 18, "step": 5.0, "angle": 4},
]
# Named streets follow a grid line: "row" k runs along i, "col" k along j.
# They are drawn heavier, labelled, and also shown on the mini-map.
NAMED = [
    {"name": "HARBOR AVE",     "district": "downtown",    "axis": "col", "k": 0, "len": 9},   # past the office
    {"name": "WHARF ST",       "district": "downtown",    "axis": "row", "k": 5, "len": 9},   # past the café
    {"name": "ELM ST",         "district": "elm heights", "axis": "row", "k": 0, "len": 8},   # past your apartment
    {"name": "INDUSTRIAL WAY", "district": "east shore",  "axis": "row", "k": 0, "len": 5},   # past the plant
]


def load():
    d = json.loads(SRC.read_text(encoding="utf8"))
    crop = d["crop"]
    W, H = crop["width"], crop["height"]
    bits = gzip.decompress(base64.b64decode(d["mask"]["data"]))
    img = Image.new("L", (W + 2 * PAD, H + 2 * PAD), 0)
    px = img.load()
    for y in range(H):
        for x in range(W):
            k = y * W + x
            if bits[k >> 3] >> (k & 7) & 1:
                px[x + PAD, y + PAD] = 255
    # carry the edge pixels outward (all but the last ring), so shapes that run
    # off the map close outside the visible area instead of along its edge
    for y in range(H + 2 * PAD):
        for x in range(W + 2 * PAD):
            if 0 < x < W + 2 * PAD - 1 and 0 < y < H + 2 * PAD - 1:
                sx = min(max(x, PAD), W + PAD - 1)
                sy = min(max(y, PAD), H + PAD - 1)
                if (sx, sy) != (x, y):
                    px[x, y] = px[sx, sy]
    return d, crop, img


def trace(field, level=128):
    """Marching squares on an 'L' image; returns closed loops of (x, y) in field coords."""
    w, h = field.size
    v = field.load()
    segs = {}
    def interp(a, b, pa, pb):
        t = (level - a) / (b - a) if b != a else .5
        return (pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t)
    edges = []
    for y in range(h - 1):
        for x in range(w - 1):
            tl, tr, br, bl = v[x, y], v[x + 1, y], v[x + 1, y + 1], v[x, y + 1]
            idx = (tl >= level) << 3 | (tr >= level) << 2 | (br >= level) << 1 | (bl >= level)
            if idx in (0, 15):
                continue
            P = {
                "t": lambda: interp(tl, tr, (x, y), (x + 1, y)),
                "r": lambda: interp(tr, br, (x + 1, y), (x + 1, y + 1)),
                "b": lambda: interp(bl, br, (x, y + 1), (x + 1, y + 1)),
                "l": lambda: interp(tl, bl, (x, y), (x, y + 1)),
            }
            K = {(x, y, "t"): None}
            key = lambda e: {"t": (x, y, "h"), "b": (x, y + 1, "h"), "l": (x, y, "v"), "r": (x + 1, y, "v")}[e]
            table = {
                1: [("l", "b")], 2: [("b", "r")], 3: [("l", "r")], 4: [("t", "r")],
                5: [("l", "t"), ("b", "r")], 6: [("t", "b")], 7: [("l", "t")], 8: [("t", "l")],
                9: [("t", "b")], 10: [("t", "r"), ("l", "b")], 11: [("t", "r")], 12: [("l", "r")],
                13: [("b", "r")], 14: [("l", "b")],
            }
            for a, b in table[idx]:
                edges.append(((key(a), P[a]()), (key(b), P[b]())))
    # chain segments into loops
    adj = {}
    pos = {}
    for (ka, pa), (kb, pb) in edges:
        adj.setdefault(ka, []).append(kb)
        adj.setdefault(kb, []).append(ka)
        pos[ka], pos[kb] = pa, pb
    seen, loops = set(), []
    for start in adj:
        if start in seen:
            continue
        loop, prev, cur = [start], None, start
        seen.add(start)
        while True:
            nxt = [n for n in adj[cur] if n != prev and n not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
        if len(loop) > 2:
            loops.append([pos[k] for k in loop])
    return loops


def sampler(field):
    """Bilinear lookup into the blurred land field, in map units (0..255)."""
    v = field.load()
    w, h = field.size
    def at(x, y):
        x, y = x + PAD, y + PAD
        if not (0 <= x < w - 1 and 0 <= y < h - 1):
            return 0
        x0, y0 = int(x), int(y)
        fx, fy = x - x0, y - y0
        a = v[x0, y0] * (1 - fx) + v[x0 + 1, y0] * fx
        b = v[x0, y0 + 1] * (1 - fx) + v[x0 + 1, y0 + 1] * fx
        return a * (1 - fy) + b * fy
    return at


INLAND = 165     # field level a street must stay above (keeps roads off the waterline)


def on_land(at, a, b, n=6):
    return all(at(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n) >= INLAND for t in range(n + 1))


def hash01(*k):
    h = 2166136261
    for c in repr(k).encode():
        h = (h ^ c) * 16777619 & 0xFFFFFFFF
    return h / 0xFFFFFFFF


def grid_streets(at, d):
    """Rotated street grid for a district; returns 'M..L..' runs."""
    import math
    ang = math.radians(d["angle"])
    ca, sa, st = math.cos(ang), math.sin(ang), d["step"]
    n = int(d["r"] / st) + 2
    node = lambda i, j: (d["x"] + (i * ca - j * sa) * st, d["y"] + (i * sa + j * ca) * st)
    def keep(a, b, *k):
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        q = math.hypot(mx - d["x"], my - d["y"]) / d["r"]
        # ragged edge: full grid in the middle, thinning to nothing past r
        if q > 1.2 or hash01(d["name"], *k) < (q - 0.7) * 1.8:
            return False
        return on_land(at, a, b)
    f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    out = []
    for horiz in (True, False):
        for j in range(-n, n + 1):
            run = []
            for i in range(-n, n + 1):
                a = node(i, j) if horiz else node(j, i)
                b = node(i + 1, j) if horiz else node(j, i + 1)
                if keep(a, b, horiz, i, j):
                    if not run:
                        run = [a]
                    run.append(b)
                else:
                    if len(run) > 1:
                        out.append(run)
                    run = []
            if len(run) > 1:
                out.append(run)
    return "".join("M" + " L".join(f"{f(x)} {f(y)}" for x, y in r) for r in out)


def named_street(at, s):
    """A named street along one grid line, clipped to land; open paths, left to right."""
    import math
    d = next(x for x in DISTRICTS if x["name"] == s["district"])
    ang = math.radians(d["angle"])
    ca, sa, st = math.cos(ang), math.sin(ang), d["step"]
    node = lambda i, j: (d["x"] + (i * ca - j * sa) * st, d["y"] + (i * sa + j * ca) * st)
    k, n = s["k"], s["len"]
    line = [node(t, k) if s["axis"] == "row" else node(k, t) for t in range(-n, n + 1)]
    runs, run = [], []
    for a, b in zip(line, line[1:]):
        if on_land(at, a, b):
            run = run or [a]
            run.append(b)
        else:
            if len(run) > 2:
                runs.append(run)
            run = []
    if len(run) > 2:
        runs.append(run)
    f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    out = []
    for r in runs:
        if r[0][0] > r[-1][0]:
            r = r[::-1]
        out.append(f"M{f(r[0][0])} {f(r[0][1])}L{f(r[-1][0])} {f(r[-1][1])}")
    return out


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    n = (dx * dx + dy * dy) ** .5 or 1
    best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / n
        if d > best:
            best, bi = d, i
    if best > eps:
        return rdp(pts[:bi + 1], eps)[:-1] + rdp(pts[bi:], eps)
    return [pts[0], pts[-1]]


def area(loop):
    return sum(loop[i][0] * loop[i - 1][1] - loop[i - 1][0] * loop[i][1] for i in range(len(loop))) / 2


def smooth_path(pts, closed=True):
    """Catmull-Rom through the points, written as cubic Beziers."""
    f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    n = len(pts)
    if n < 3:
        return ""
    out = [f"M{f(pts[0][0])} {f(pts[0][1])}"]
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]
        p1, p2 = pts[i], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed or i + 2 < n else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append(f"C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}")
    return "".join(out) + ("Z" if closed else "")


def main():
    d, crop, mask = load()
    if "--preview" in sys.argv:
        dest = Path(sys.argv[sys.argv.index("--preview") + 1])
        mask.resize((mask.size[0] * 3, mask.size[1] * 3), Image.NEAREST).save(dest)
        print("wrote", dest)
        return
    field = mask.filter(ImageFilter.GaussianBlur(BLUR))
    # the blur can carry land onto the outermost ring; keep it water so every loop closes
    ImageDraw.Draw(field).rectangle([0, 0, field.size[0] - 1, field.size[1] - 1], outline=0)
    loops = [l for l in trace(field) if abs(area(l)) > 6]
    # one even-odd shape: the padded border is water, so lakes inside land become holes
    land = []
    for l in loops:
        # simplify a closed loop as two open halves (split at the point farthest from the start)
        far = max(range(len(l)), key=lambda i: (l[i][0] - l[0][0]) ** 2 + (l[i][1] - l[0][1]) ** 2)
        simple = rdp(l[:far + 1], .35)[:-1] + rdp(l[far:] + [l[0]], .35)[:-1]
        pts = [(x - PAD, y - PAD) for x, y in simple]
        land.append(smooth_path(pts))
    water = []
    rivers = []
    for r in d["rivers"]["list"]:
        p = r["pts"]
        pts = [(p[i] - crop["x"], p[i + 1] - crop["y"]) for i in range(0, len(p), 2)]
        rivers.append({"w": r["w"], "d": smooth_path(pts, closed=False)})
    at = sampler(field)
    streets = "".join(grid_streets(at, dd) for dd in DISTRICTS)
    named = []
    for sdef in NAMED:
        for piece in named_street(at, sdef):
            if piece:
                named.append({"name": sdef["name"], "d": piece})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "width": crop["width"], "height": crop["height"],
        "land": land, "holes": water, "rivers": rivers,
        "streets": streets, "named": named,
        "credit": "Geography from Azgaar's Fantasy Map Generator (MIT)",
    }
    OUT.write_text("// Generated by tools/make-map.py from map/calder-bay.fmg.json. Do not edit by hand.\n"
                   "window.MAP_GEO = " + json.dumps(data) + ";\n", encoding="utf8")
    print("wrote", OUT.relative_to(ROOT), f"({len(land)} land shapes, {len(water)} holes, {len(rivers)} rivers,"
          f" {len(named)} named streets, {OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
