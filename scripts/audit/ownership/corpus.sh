#!/usr/bin/env bash
# Usage: [EXTENSION=<extension.js>] [JOBS=4] scripts/audit/ownership/corpus.sh <out-dir>
# Walks the ownership corpus and writes <out-dir>/<workspace>.json per workspace (compare two out-dirs with compare.py):
#   showcase  samples/python, with cases/ (lookup-shortcut edge cases) copied into its src/: check.py, fetch.py,
#             parse.py, methods.py, cases.py
#   click, requests, huggingface_hub (40 largest files)
#             installed packages copied out and opened as your project, so sibling modules (`types.convert_type`)
#             are project names: the case the module-member shortcut must not get wrong
# Workspaces are copied once to <out-dir>/../workspaces. VENV (default ./.venv here) comes from setup.sh.
# Runs up to JOBS (default 4) workspaces concurrently, each on its own Xvfb display and profile.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
OUTDIR="$(mkdir -p "$1" && cd "$1" && pwd)"
WS="$(dirname "$OUTDIR")/workspaces"
VENV="${VENV:-$HERE/.venv}"
[ -d "$VENV" ] || { echo "corpus.sh: no venv at $VENV; run $HERE/setup.sh first" >&2; exit 1; }
SITE="$(ls -d "$VENV"/lib/python3*/site-packages | head -1)"

node "$ROOT/scripts/build.js" >/dev/null

if [ ! -d "$WS/showcase" ]; then
  "$HERE/project.sh" "$ROOT/samples/python" "$WS/showcase" "$VENV" >/dev/null
  cp "$HERE"/cases/*.py "$WS/showcase/src/"
fi
for package in click requests huggingface_hub; do
  [ -d "$WS/$package" ] || "$HERE/project.sh" "$SITE/$package" "$WS/$package" "$VENV" >/dev/null
done

files() {  # <workspace> [limit]: python files, largest first
  (cd "$WS/$1" && find . -name '*.py' -not -path './.vscode/*' -printf '%s %P\n' | sort -rn | head -n "${2:-1000}" | cut -d' ' -f2-)
}

walk() {  # <display_num> <workspace> <files...>
  local disp="$1"
  local name="$2"
  shift 2
  echo "$name: $# files (display :$disp)" >&2
  DISPLAY_NUM="$disp" SKIP_BUILD=1 FOLDER="$WS/$name" FILES="$*" OUT="$OUTDIR/$name.json" TIMEOUT=1200 "$HERE/run.sh"
}

JOBS="${JOBS:-4}"
if [ "$JOBS" -le 1 ]; then
  walk 10 showcase src/linkcheck/check.py src/linkcheck/fetch.py src/linkcheck/parse.py src/methods.py src/cases.py
  walk 11 click $(files click)
  walk 12 requests $(files requests)
  walk 13 huggingface_hub $(files huggingface_hub 40)
else
  pids=()
  status=0
  launch() {
    while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.2; done
    walk "$@" &
    pids+=("$!")
  }
  launch 10 showcase src/linkcheck/check.py src/linkcheck/fetch.py src/linkcheck/parse.py src/methods.py src/cases.py
  launch 11 click $(files click)
  launch 12 requests $(files requests)
  launch 13 huggingface_hub $(files huggingface_hub 40)
  for pid in "${pids[@]}"; do
    wait "$pid" || status=1
  done
  exit "$status"
fi
