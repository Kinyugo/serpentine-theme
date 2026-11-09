#!/usr/bin/env bash
# Usage: scripts/compare.sh -> screenshots/compare-dark-modern.png
# Side-by-side of samples/python/src/linkcheck/check.py under Default Dark Modern and Serpentine Dark (headless
# Xvfb :9, isolated profile). The project is opened as a folder so ownership works (stdlib only: no venv needed).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UD=/tmp/serpentine-vscode-profile; TMP="$(mktemp -d)"; W=1700; H=1750
FONT=/usr/share/fonts/opentype/inter/Inter-SemiBold.otf
node "$ROOT/scripts/build.js" >/dev/null

capture() {  # <theme> <out.png>
  Xvfb :9 -screen 0 "${W}x${H}x24" >/dev/null 2>&1 & local xpid=$!
  sleep 2
  rm -rf "$UD/User/globalStorage" "$UD/Backups" "$UD/User/workspaceStorage"
  mkdir -p "$UD/User/globalStorage"
  cat > "$UD/User/globalStorage/storage.json" <<J
{"windowsState":{"lastActiveWindow":{"folder":null,"uiState":{"mode":1,"x":0,"y":0,"width":$W,"height":$H,"zoomLevel":0}},"openedWindows":[]}}
J
  cat > "$UD/User/settings.json" <<J
{
  "workbench.colorTheme": "$1",
  "window.newWindowDimensions": "inherit",
  "editor.fontFamily": "'JetBrains Mono', monospace",
  "editor.fontLigatures": true,
  "editor.fontSize": 22,
  "editor.lineHeight": 1.6,
  "editor.minimap.enabled": false,
  "editor.stickyScroll.enabled": false,
  "editor.renderLineHighlight": "none",
  "editor.cursorBlinking": "solid",
  "workbench.colorCustomizations": {"editorCursor.foreground": "#00000000"},
  "editor.semanticHighlighting.enabled": true,
  "editor.bracketPairColorization.enabled": true,
  "editor.occurrencesHighlight": "off",
  "editor.selectionHighlight": false,
  "editor.inlayHints.enabled": "off",
  "editor.codeLens": false,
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
  DISPLAY=:9 code --user-data-dir "$UD" --extensionDevelopmentPath="$ROOT" --disable-workspace-trust -n \
    "$ROOT/samples/python" -g "$ROOT/samples/python/src/linkcheck/check.py:1:1" >/dev/null 2>&1 &
  sleep "${WAIT:-35}"  # Pylance tokens settle within ~10 s (probed for v17.5)
  import -display :9 -window root "$2"
  pkill -f "[s]erpentine-vscode-profile" || true
  sleep 2
  kill $xpid 2>/dev/null || true
}

pane() {  # <capture.png> <label> <label colour> <out.png>: crop to code lines 1-41, label above
  convert "$1" -crop 1180x1440+352+84 +repage -bordercolor '#2B2B2B' -border 1 \
    \( -background '#141414' -fill "$3" -font "$FONT" -pointsize 44 label:"$2" -gravity west -extent 1182x90 \) \
    +swap -background '#141414' -append +repage "$4"
}

capture "Default Dark Modern" "$TMP/modern.png"
capture "Serpentine Dark" "$TMP/serpentine.png"
pane "$TMP/modern.png" "Default Dark Modern" '#9D9D9D' "$TMP/modern-pane.png"
pane "$TMP/serpentine.png" "Serpentine Dark" '#E6E6E6' "$TMP/serpentine-pane.png"
convert "$TMP/modern-pane.png" \( -size 60x10 xc:'#141414' \) "$TMP/serpentine-pane.png" -background '#141414' \
  -gravity north +append +repage -bordercolor '#141414' -border 60 -depth 8 +repage "$ROOT/screenshots/compare-dark-modern.png"
rm -rf "$TMP"
echo "saved screenshots/compare-dark-modern.png"
