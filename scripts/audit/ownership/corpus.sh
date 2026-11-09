#!/usr/bin/env bash
# Usage: [EXTENSION=<extension.js>] scripts/audit/ownership/corpus.sh <out-dir>
# Walks the ownership corpus and writes <out-dir>/<workspace>.json per workspace (compare two out-dirs with compare.py):
#   showcase  samples/python, with cases/ (lookup-shortcut edge cases) copied into its src/: check.py, fetch.py,
#             parse.py, methods.py, cases.py
#   click, requests, huggingface_hub (40 largest files)
#             installed packages copied out and opened as your project, so sibling modules (`types.convert_type`)
#             are project names: the case the module-member shortcut must not get wrong
# Workspaces are copied once to <out-dir>/../workspaces. VENV (default ./.venv here) comes from setup.sh.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
OUTDIR="$(mkdir -p "$1" && cd "$1" && pwd)"
WS="$(dirname "$OUTDIR")/workspaces"
VENV="${VENV:-$HERE/.venv}"
[ -d "$VENV" ] || { echo "corpus.sh: no venv at $VENV; run $HERE/setup.sh first" >&2; exit 1; }
SITE="$(ls -d "$VENV"/lib/python3*/site-packages | head -1)"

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

walk() {  # <workspace> <files...>
  local name="$1"
  shift
  echo "$name: $# files" >&2
  FOLDER="$WS/$name" FILES="$*" OUT="$OUTDIR/$name.json" TIMEOUT=1200 "$HERE/run.sh"
}

walk showcase src/linkcheck/check.py src/linkcheck/fetch.py src/linkcheck/parse.py src/methods.py src/cases.py
walk click $(files click)
walk requests $(files requests)
walk huggingface_hub $(files huggingface_hub 40)
