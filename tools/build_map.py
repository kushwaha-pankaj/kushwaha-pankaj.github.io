"""Builds the dotted journey map from Natural Earth country outlines.

    python tools/build_map.py <countries-50m.json>

Reads world-atlas TopoJSON (Natural Earth, public domain), projects the
region from the UK to Nepal, fills land with dots (denser over the UK so
London and Birmingham separate when zoomed in), and writes the SVG
fragment and stop positions into index.html between the map markers.
"""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LON0, LON1, LAT0, LAT1 = -12.0, 95.0, 4.0, 60.0
COS = math.cos(math.radians(35))
W = 1200
K = W / ((LON1 - LON0) * COS)
H = round((LAT1 - LAT0) * K)
HOME = "Nepal"
VISITED = {"United Kingdom"}
COUNTRY_LABELS = [("Nepal", 84.1, 28.35), ("United Kingdom", -2.6, 54.6)]

STOPS = [
    dict(id="banepa", year="2019", city="Banepa", country="Nepal", lat=27.6332, lon=85.5219, zoom=215, flon=82.9, flat=27.6,
         title="Where it started", short="Home",
         text="A diploma in IT at Banepa Polytechnic, then my first backend jobs in Kathmandu."),
    dict(id="london", year="2022", city="London", country="United Kingdom", lat=51.5074, lon=-0.1278, zoom=150,
         title="University of East London", short="BSc at UEL",
         text="Moved for a BSc in Data Science and AI. Graduated with a First in 2025, plus the BCS London Central Branch Prize."),
    dict(id="hyderabad", year="2025", city="Hyderabad", country="India", lat=17.3850, lon=78.4867, zoom=520,
         title="T-Hub internship", short="T-Hub internship",
         text="AI Specialist Intern at Fishery.News, fine-tuning an LLM to help fish farmers."),
    dict(id="london2", year="2025", city="London", country="United Kingdom", lat=51.5074, lon=-0.1278, zoom=150,
         title="Back for Comotour", short="Comotour",
         text="Machine Learning Engineer, building an agentic travel assistant that plans whole trips."),
    dict(id="birmingham", year="2026", city="Birmingham", country="United Kingdom", lat=52.4862, lon=-1.8904, zoom=150,
         title="KTP Associate, now", short="KTP Associate",
         text="Generative AI & Intelligent Systems Engineer on a Knowledge Transfer Partnership with Birmingham City University and Hockley Mint."),
]


def proj(lon, lat):
    return (lon - LON0) * COS * K, (LAT1 - lat) * K


def decode(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(idx):
        out = []
        for i in idx:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(a if not out else a[1:])
        return out

    countries = []
    for g in topo["objects"]["countries"]["geometries"]:
        polys = []
        if g["type"] == "Polygon":
            polys = [[ring(r) for r in g["arcs"]]]
        elif g["type"] == "MultiPolygon":
            polys = [[ring(r) for r in p] for p in g["arcs"]]
        for p in polys:
            xs = [pt[0] for pt in p[0]]
            ys = [pt[1] for pt in p[0]]
            bbox = (min(xs), min(ys), max(xs), max(ys))
            if bbox[2] < LON0 - 2 or bbox[0] > LON1 + 2 or bbox[3] < LAT0 - 2 or bbox[1] > LAT1 + 2:
                continue
            countries.append((g["properties"].get("name", ""), bbox, p))
    return countries


def inside(x, y, ring):
    c = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            c = not c
        j = i
    return c


def where(lon, lat, countries):
    for name, (x0, y0, x1, y1), poly in countries:
        if x0 <= lon <= x1 and y0 <= lat <= y1 and inside(lon, lat, poly[0]) and not any(inside(lon, lat, h) for h in poly[1:]):
            return name
    return None


def grid(lon0, lon1, lat0, lat1, step):
    lat = lat1
    while lat >= lat0:
        lon = lon0
        while lon <= lon1:
            yield lon, lat
            lon += step / COS * .8
        lat -= step


def main(src):
    countries = decode(json.loads(Path(src).read_text()))
    fine_boxes = [(-11.0, 8.5, 47.0, 61.0), (79.6, 88.7, 26.0, 30.8)]  # UK and Nepal, so both zoom in crisply
    inbox = lambda lon, lat: any(b[0] <= lon <= b[1] and b[2] <= lat <= b[3] for b in fine_boxes)
    layers = {}  # (kind, fine) -> list of points

    def add(lon, lat, fine):
        name = where(lon, lat, countries)
        if not name:
            return
        special = name == HOME or name in VISITED
        if fine != special and inbox(lon, lat):
            return  # inside the fine boxes only Nepal and the UK get the dense dots
        x, y = proj(lon, lat)
        kind = "home" if name == HOME else "visited" if name in VISITED else "land"
        layers.setdefault((kind, fine), []).append((x, y))

    for lon, lat in grid(LON0, LON1, LAT0, LAT1, 0.78):
        add(lon, lat, False)
    for box in fine_boxes:
        for lon, lat in grid(*box, 0.15 if box[0] < 0 else 0.16):
            add(lon, lat, True)

    style = {("land", False): ("land", 3.6), ("visited", False): ("land visited", 3.8), ("home", False): ("land home", 3.8),
             ("land", True): ("land fine", 2.8), ("visited", True): ("land visited fine", 3.0), ("home", True): ("land home fine", 3.0)}
    paths = []
    for key, pts in layers.items():
        cls, sw = style[key]
        d = "".join(f"M{x:.1f} {y:.1f}h0" for x, y in pts)
        paths.append(f'<path class="{cls}" stroke-width="{sw}" d="{d}"/>')

    stops = []
    for s in STOPS:
        x, y = proj(s["lon"], s["lat"])
        fx, fy = proj(s.get("flon", s["lon"]), s.get("flat", s["lat"]))
        stops.append({k: v for k, v in s.items() if k not in ("lat", "lon", "flat", "flon")}
                     | {"x": round(x, 1), "y": round(y, 1), "fx": round(fx, 1), "fy": round(fy, 1)})
    labels = [{"name": n, "x": round(proj(lo, la)[0], 1), "y": round(proj(lo, la)[1], 1)} for n, lo, la in COUNTRY_LABELS]

    frag = (f'<svg id="map" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
            f'<g id="land">{"".join(paths)}</g><g id="arcs"></g></svg>'
            f'<script type="application/json" id="stops">{json.dumps(stops)}</script>'
            f'<script type="application/json" id="countries">{json.dumps(labels)}</script>')
    page = ROOT / "index.html"
    html = page.read_text()
    a, b = "<!--map:start-->", "<!--map:end-->"
    i, j = html.index(a) + len(a), html.index(b)
    page.write_text(html[:i] + frag + html[j:])
    print(f"map {W}x{H}, {sum(len(v) for v in layers.values())} dots, fragment {len(frag) / 1024:.0f} KB")


if __name__ == "__main__":
    main(sys.argv[1])
