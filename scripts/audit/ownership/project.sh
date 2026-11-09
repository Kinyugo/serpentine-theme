#!/usr/bin/env bash
# Usage: project.sh <source> <workspace> [venv]
# Copies a Python project to <workspace> so a session can edit and save without touching the original, and points
# Pylance at [venv] (default <source>/.venv). A package (a directory with __init__.py) lands at <workspace>/<name>, so
# its relative imports resolve and its sibling modules count as "your project".
set -euo pipefail
SOURCE="$(cd "$1" && pwd)"
WORKSPACE="$2"
VENV="${3:-$SOURCE/.venv}"
DEST="$WORKSPACE"
[ -f "$SOURCE/__init__.py" ] && DEST="$WORKSPACE/$(basename "$SOURCE")"
mkdir -p "$DEST" "$WORKSPACE/.vscode"
rsync -a --delete --exclude .venv --exclude .git --exclude __pycache__ --exclude .vscode "$SOURCE/" "$DEST/"
SITE="$(ls -d "$VENV"/lib/python3*/site-packages | head -1)"
cat > "$WORKSPACE/.vscode/settings.json" <<J
{
  "python.defaultInterpreterPath": "$VENV/bin/python",
  "python.analysis.extraPaths": ["$SITE"]
}
J
echo "$WORKSPACE"
