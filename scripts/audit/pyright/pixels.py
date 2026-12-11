#!/usr/bin/env python3
"""The colour each semantic token is drawn in, in two capture.sh runs of the same files, and where the two differ.

    pixels.py <run-a> <run-b>        e.g. pixels.py pylance basedpyright

Reads the captures themselves, so it sees what the editor drew: theme rules, VS Code's fallbacks for token types
without a rule, and extension.js's paint together. A token's colour is the pixel furthest from the background in its
cells (glyph cores carry the exact colour). Differences that aren't the theme's also show: a strikethrough on a
deprecated name, an unused name faded by one server only. Geometry is capture.sh's (JetBrains Mono, 1800x2700)."""
import collections
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
TOKENS, SHOTS = ROOT / ".cache/captures/pyright", ROOT / "screenshots/ports/python/servers"
BACKGROUND = (0x1F, 0x1F, 0x1F)
LEFT, FIRST_LINE, CELL_WIDTH, LINE_HEIGHT = 430, 77, 9, 24


def ink(image, line, char, length):
    """The token's colour, or None when its line is below the capture."""
    top = FIRST_LINE + LINE_HEIGHT * line - 9
    if top + 18 > image.height:
        return None
    cells = image.crop((LEFT + CELL_WIDTH * char, top, LEFT + CELL_WIDTH * (char + length), top + 18))
    furthest = max(cells.get_flattened_data(), key=lambda pixel: sum(abs(a - b) for a, b in zip(pixel, BACKGROUND)))
    return "#{:02X}{:02X}{:02X}".format(*furthest)


def combo(token):
    return "(no token)" if token is None else ".".join([token["type"], *token["modifiers"]])


def main(run_a, run_b):
    tokens = {run: json.loads((TOKENS / f"tokens-{run}.json").read_text()) for run in (run_a, run_b)}
    groups, same, total = collections.defaultdict(list), 0, 0
    for path in tokens[run_a]:
        name = Path(path).stem
        images = {run: Image.open(SHOTS / run / f"{name}.png").convert("RGB") for run in (run_a, run_b)}
        at = {run: {(token["line"], token["char"]): token for token in tokens[run][path]} for run in (run_a, run_b)}
        for line, char in sorted(set(at[run_a]) | set(at[run_b])):
            a, b = at[run_a].get((line, char)), at[run_b].get((line, char))
            colours = [ink(images[run], line, char, (a or b)["length"]) for run in (run_a, run_b)]
            if None in colours:
                continue
            total += 1
            if colours[0] == colours[1]:
                same += 1
            else:
                groups[(colours[0], combo(a), colours[1], combo(b))].append(f"{(a or b)['text']} ({name}:{line})")
    print(f"{run_a} vs {run_b}: {total} tokens on screen, {same} drawn the same, {total - same} not")
    for (colour_a, combo_a, colour_b, combo_b), examples in sorted(groups.items(), key=lambda item: -len(item[1])):
        print(f"{len(examples):4}  {colour_a} {combo_a:44} | {colour_b} {combo_b:44} {', '.join(examples[:3])}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
