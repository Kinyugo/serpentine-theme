#!/usr/bin/env bash
# Usage: scripts/sandbox/run.sh scripts/audit/pyright/capture.sh <pylance|basedpyright> [fixtures|probe] [tag]
# One warm VS Code session over Python files with the chosen language server: a capture per file into
# screenshots/ports/python/servers/<run>/, the server's tokens (tokens-<run>.json) and what extension.js painted
# (stats-<run>.json) into .cache/captures/pyright/. <run> is <server>[-probe][-tag].
#   fixtures  the showcase port's three files and fixtures/coverage.py
#   probe     fixtures/pyright/: the constructs the two servers report differently (aliases, callable values,
#             class constants, decorators, dunders), with a sibling module to import from
# basedpyright is what editors that install from Open VSX run (Pylance isn't published there); the image keeps it in
# its own extensions directory. Compare two runs with pixels.py. DISPLAY_NUM picks the Xvfb display (default 21), so
# two servers can be captured at once.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
SERVER="${1:?pylance or basedpyright}"; SET="${2:-fixtures}"
DISPLAY_NUM="${DISPLAY_NUM:-21}"
OUT="$ROOT/.cache/captures/pyright"
if [ "$SET" = probe ]; then
  NAME="$SERVER-probe${3:+-$3}"; WORKSPACE="$ROOT/scripts/audit/fixtures/pyright"
  FILES=("$WORKSPACE/probe.py" "$WORKSPACE/other.py")
else
  NAME="$SERVER${3:+-$3}"; WORKSPACE="$ROOT/samples/python"
  FILES=("$WORKSPACE/src/linkcheck/check.py" "$WORKSPACE/src/linkcheck/fetch.py" "$WORKSPACE/src/linkcheck/parse.py"
    "$ROOT/scripts/audit/fixtures/coverage.py")
fi
SHOTS="$ROOT/screenshots/ports/python/servers/$NAME"
cd "$ROOT"
mkdir -p "$OUT"
dump="$OUT/semdump-$NAME"
rm -rf "$dump" "$OUT/done-$NAME" "$OUT/stats-$NAME.json" "$OUT/stats-$NAME.json.requests" "$OUT/tokens-$NAME.json"
cp -r scripts/audit/semdump "$dump"
python3 -I - "$OUT" "$NAME" "$SHOTS" "$DISPLAY_NUM" "${FILES[@]}" > "$dump/config.json" <<'PY'
import json, os, sys
out, name, shots, display, *files = sys.argv[1:]
print(json.dumps({
    "files": files, "out": f"{out}/tokens-{name}.json", "delay": 0, "display": f":{display}", "done": f"{out}/done-{name}",
    "shots": [{"file": file, "out": f"{shots}/{os.path.splitext(os.path.basename(file))[0]}.png", "resize": "",
               "waitForPaint": True, "wait": 75 if index == 0 else 45} for index, file in enumerate(files)],
}, indent=2))
PY
extra="--extensionDevelopmentPath=$dump"
# Inlay hints off (basedpyright's are on by default): they shift the text, and pixels.py compares by position.
settings='"editor.inlayHints.enabled": "off",'
if [ "$SERVER" = basedpyright ]; then
  extra="$extra --extensions-dir /home/dev/.vscode-openvsx/extensions"
  settings="$settings \"python.languageServer\": \"None\","
fi
node scripts/build.js >/dev/null
FOLDER="$WORKSPACE" SCREEN=1800x2700 RESIZE= DISPLAY_NUM="$DISPLAY_NUM" SKIP_BUILD=1 \
  SERPENTINE_DARK_OWNERSHIP_STATS="$OUT/stats-$NAME.json" DONE_FILE="$OUT/done-$NAME" \
  EXTRA_ARGS="$extra" SETTINGS="$settings" WAIT=420 \
  scripts/shot.sh "ports/python/servers/$NAME/session" "${FILES[0]}"
echo "captured $NAME (${#FILES[@]} files)"
