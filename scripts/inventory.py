#!/usr/bin/env python3
"""Print every foreground colour in src/, its contrast on the editor background, and the roles that share it."""
import collections
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
BG = "#1F1F1F"


def luminance(hex_colour):
    channels = [int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def contrast(hex_colour):
    return (luminance(hex_colour) + 0.05) / (luminance(BG) + 0.05)


def read_jsonc(path):
    """Sources may contain comments / trailing commas (JSONC); same stripping as scripts/build.js."""
    stripped = re.sub(r'("(?:\\.|[^"\\])*")|/\*[\s\S]*?\*/|//[^\n]*', lambda m: m.group(1) or "", path.read_text())
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", stripped))


roles = collections.defaultdict(list)
for src in sorted(ROOT.glob("src/*.json")):
    if src.name == "workbench.json":
        continue
    data = read_jsonc(src)
    for rule in data.get("tokenColors", []):
        fg = rule["settings"].get("foreground")
        if fg:
            scope = rule["scope"]
            roles[fg.upper()].append(rule.get("name") or (scope if isinstance(scope, str) else scope[0]))
    for selector, value in data.get("semanticTokenColors", {}).items():
        fg = value if isinstance(value, str) else value.get("foreground")
        if fg:
            roles[fg.upper()].append(f"sem:{selector}")

print(f"{len(roles)} distinct foregrounds on {BG}\n")
for colour, names in sorted(roles.items(), key=lambda item: contrast(item[0])):
    print(f"{colour}  {contrast(colour):4.1f}:1  {len(names):3}  {'; '.join(names[:4])}")
