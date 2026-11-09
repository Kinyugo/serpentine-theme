#!/usr/bin/env python3 -I
"""Apply a hex->hex mapping (JSON file) to every src/*.json, then print contrast stats vs the editor bg."""
import json, re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
mapping = {k.upper(): v.upper() for k, v in json.load(open(sys.argv[1])).items()}
for f in (root / "src").glob("*.json"):
    s = f.read_text()
    s = re.sub(r"#[0-9a-fA-F]{6}\b", lambda m: mapping.get(m.group(0).upper(), m.group(0)), s)
    f.write_text(s)
def lum(h):
    h = h.lstrip("#"); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
bg = lum("#1F1F1F")
for v in sorted(set(mapping.values()), key=lambda h: (lum(h) + .05) / (bg + .05)):
    print(v, round((lum(v) + .05) / (bg + .05), 2))
