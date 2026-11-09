#!/usr/bin/env bash
# Usage: [WAIT=s] [LINE=n] [EXTRA_ARGS=--disable-extensions] scripts/shot.sh <label> [file]  -> screenshots/<label>.png
# A label may name a subfolder: ports/python/check -> screenshots/ports/python/check.png.
# Launches real VS Code (isolated profile, theme as dev extension), captures the screen, closes it.
# SETTINGS: extra settings.json members, e.g. '"workbench.colorCustomizations": {...},' (variant sheets).
# Font: FONT_FAMILY (JSON string, default JetBrains Mono), FONT_SIZE, LINE_HEIGHT, ZOOM. RESIZE= (empty) keeps native pixels (crisp glyphs).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="${1:?label}"; FILE="${2:-$ROOT/samples/python/src/linkcheck/check.py}"
UD=/tmp/serpentine-vscode-profile
node "$ROOT/scripts/build.js" >/dev/null
# Private headless X server (no window on the desktop): only this display is ever captured, never the real desktop.
Xvfb :9 -screen 0 "${SCREEN:-1800x1100}x24" >/dev/null 2>&1 &
XPID=$!
sleep 2
rm -rf "$UD/User/globalStorage" "$UD/Backups"
mkdir -p "$UD/User/globalStorage"
W="${SCREEN:-1800x1100}"; SW="${W%x*}"; SH="${W#*x}"
cat > "$UD/User/globalStorage/storage.json" <<S
{"windowsState":{"lastActiveWindow":{"folder":null,"uiState":{"mode":1,"x":0,"y":0,"width":$SW,"height":$SH,"zoomLevel":0}},"openedWindows":[]}}
S
mkdir -p "$UD/User"
FONT_FAMILY="${FONT_FAMILY:-\"'JetBrains Mono', monospace\"}"
FONT_LINE="\"editor.fontFamily\": $FONT_FAMILY, \"editor.fontLigatures\": true,"
cat > "$UD/User/settings.json" <<S
{
  "workbench.colorTheme": "Serpentine Dark",
  "window.newWindowDimensions": "inherit",
  "window.zoomLevel": ${ZOOM:-1},
  $FONT_LINE
  ${SETTINGS:-}
  "editor.fontSize": ${FONT_SIZE:-15},
  "editor.lineHeight": ${LINE_HEIGHT:-24},
  "editor.minimap.enabled": true,
  "editor.semanticHighlighting.enabled": true,
  "editor.bracketPairColorization.enabled": true,
  "editor.occurrencesHighlight": "off",
  "workbench.startupEditor": "none",
  "workbench.tips.enabled": false,
  "update.mode": "none",
  "telemetry.telemetryLevel": "off",
  "security.workspace.trust.enabled": false,
  "python.analysis.typeCheckingMode": "basic",
  "chat.disableAIFeatures": true,
  "workbench.secondarySideBar.defaultVisibility": "hidden",
  "redhat.telemetry.enabled": false,
  "go.toolsManagement.checkForUpdates": "off",
  "go.toolsManagement.autoUpdate": false,
  "go.survey.prompt": false,
  "go.showWelcome": false,
  "gopls": {"ui.semanticTokens": true},
  "rust-analyzer.checkOnSave": false,
  "elixirLS.dialyzerEnabled": false,
  "elixirLS.fetchDeps": false,
  "C_Cpp.default.compileCommands": "\${workspaceFolder}/build/compile_commands.json",
  "dotnetAcquisitionExtension.existingDotnetPath": [{"extensionId": "ms-dotnettools.csharp", "path": "/usr/local/dotnet/dotnet"}],
  "dotnet.dotnetPath": "/usr/local/dotnet",
  "rubyLsp.rubyVersionManager": {"identifier": "none"},
  "java.import.maven.offline.enabled": true,
  "java.configuration.updateBuildConfiguration": "automatic"
}
S
DISPLAY=:9 code --user-data-dir "$UD" --extensionDevelopmentPath="$ROOT" --disable-workspace-trust ${EXTRA_ARGS:-} -n ${FOLDER:+"$FOLDER"} -g "$FILE:${LINE:-1}" >/dev/null 2>&1 &
sleep "${WAIT:-25}"
RESIZE="${RESIZE-2000x}"
mkdir -p "$(dirname "$ROOT/screenshots/$LABEL.png")"
import -display :9 -window root ${RESIZE:+-resize "$RESIZE"} "$ROOT/screenshots/$LABEL.png"
pkill -f "[s]erpentine-vscode-profile" || true
sleep 2
kill $XPID 2>/dev/null || true
echo "saved screenshots/$LABEL.png"
