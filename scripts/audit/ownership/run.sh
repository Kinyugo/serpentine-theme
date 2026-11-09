#!/usr/bin/env bash
# Headless VS Code session that measures the ownership script (extension.js) on real files: Xvfb :9 and an isolated
# profile, never the desktop. A helper extension drives the session and writes OUT.done when finished.
#
#   FOLDER=<workspace> FILES="<file> ..." OUT=<stats.json> scripts/audit/ownership/run.sh
#
#   FILES      relative to FOLDER (or absolute); the walker opens each in turn, the scenario uses the first two
#   EXTENSION  another extension.js to measure (e.g. git show v19.1:extension.js > /tmp/old.js); default the repo's
#   HELPER     walker (default) | scenario
#   TIMEOUT    seconds before giving up (default 600)
#
# Writes OUT (the stats hook: verdicts and paint times per file), OUT.requests (language-server requests by command)
# and OUT.done (the helper's report). Compare two runs with compare.py.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
: "${FOLDER:?workspace folder}" "${FILES:?files to open}" "${OUT:?stats file}"
UD=/tmp/serpentine-vscode-profile
EXT_ROOT="$ROOT"
if [ -n "${EXTENSION:-}" ]; then
  EXT_ROOT="$(mktemp -d)"
  cp -r "$ROOT/package.json" "$ROOT/themes" "$EXT_ROOT/"
  cp "$EXTENSION" "$EXT_ROOT/extension.js"
fi
mkdir -p "$(dirname "$OUT")"
rm -f "$OUT" "$OUT.requests" "$OUT.done"
node "$ROOT/scripts/build.js" >/dev/null

Xvfb :9 -screen 0 1600x1000x24 >/dev/null 2>&1 &
XPID=$!
sleep 2
rm -rf "$UD/User/globalStorage" "$UD/Backups" "$UD/User/workspaceStorage"
mkdir -p "$UD/User/globalStorage"
echo '{"windowsState":{"lastActiveWindow":{"folder":null,"uiState":{"mode":1,"x":0,"y":0,"width":1600,"height":1000,"zoomLevel":0}},"openedWindows":[]}}' \
  > "$UD/User/globalStorage/storage.json"
cat > "$UD/User/settings.json" <<J
{
  "workbench.colorTheme": "Serpentine Dark",
  "window.newWindowDimensions": "inherit",
  "editor.semanticHighlighting.enabled": true,
  "workbench.startupEditor": "none",
  "workbench.tips.enabled": false,
  "update.mode": "none",
  "telemetry.telemetryLevel": "off",
  "security.workspace.trust.enabled": false,
  "python.analysis.typeCheckingMode": "off",
  "chat.disableAIFeatures": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden"
}
J
FILES_JSON="$(python3 -I -c 'import json, os, sys; print(json.dumps([os.path.join(sys.argv[1], f) for f in sys.argv[2:]]))' "$FOLDER" $FILES)"
OWNERSHIP_FILES="$FILES_JSON" OWNERSHIP_DONE="$OUT.done" SERPENTINE_OWNERSHIP_STATS="$OUT" DISPLAY=:9 \
  code --user-data-dir "$UD" --extensionDevelopmentPath="$EXT_ROOT" --extensionDevelopmentPath="$HERE/${HELPER:-walker}" \
  --disable-workspace-trust -n "$FOLDER" >/dev/null 2>&1 &
for ((i = 0; i < ${TIMEOUT:-600}; i++)); do
  [ -f "$OUT.done" ] && break
  sleep 1
done
pkill -f "[s]erpentine-vscode-profile" || true
sleep 2
kill $XPID 2>/dev/null || true
[ -n "${EXTENSION:-}" ] && rm -rf "$EXT_ROOT"
[ -f "$OUT.done" ] || { echo "run.sh: timed out after ${TIMEOUT:-600} s" >&2; exit 1; }
