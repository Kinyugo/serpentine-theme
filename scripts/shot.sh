#!/usr/bin/env bash
# Usage: [WAIT=s] [LINE=n] [EXTRA_ARGS=--disable-extensions] scripts/shot.sh <label> [file]  -> screenshots/<label>.png
# A label may name a subfolder: ports/python/check -> screenshots/ports/python/check.png.
# Launches real VS Code (isolated profile, theme as dev extension), captures the screen, closes it.
# SETTINGS: extra settings.json members, e.g. '"workbench.colorCustomizations": {...},' (variant sheets).
# Font: FONT_FAMILY (JSON string, default JetBrains Mono), FONT_SIZE, LINE_HEIGHT, ZOOM. RESIZE= (empty) keeps native pixels (crisp glyphs).
# SCALE=2 renders at two device pixels per CSS pixel (SCREEN stays in device pixels): with RESIZE= the sharpest capture.
# THEME: the colour theme to capture (default Serpentine Dark). SETTINGS wins over every setting below but the last.
# Parallelism: DISPLAY_NUM (default 9) selects the Xvfb display; profile dir is unique per run.
# Early exit: when SERPENTINE_DARK_OWNERSHIP_STATS is set (and WAIT_EXACT!=1), stops waiting as soon as FILE is painted (+1.5 s settle).
# Session driver: when DONE_FILE is set (used by capture-ports.sh), waits for DONE_FILE and lets the helper take the screenshots.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="${1:?label}"; FILE="${2:-$ROOT/samples/python/src/linkcheck/check.py}"
ABS_FILE="$(realpath "$FILE")"
DISPLAY_NUM="${DISPLAY_NUM:-9}"
DISP=":$DISPLAY_NUM"
UD="$(mktemp -d /tmp/serpentine-vscode-profile.XXXXXX)"
XPID=""

cleanup() {
  pkill -f "$UD" 2>/dev/null || true
  for _ in $(seq 1 60); do
    pgrep -f "$UD" >/dev/null 2>&1 || break
    sleep 0.05
  done
  [ -n "$XPID" ] && kill "$XPID" 2>/dev/null || true
  rm -rf "$UD"
}
trap cleanup EXIT

if [ -z "${SKIP_BUILD:-}" ]; then
  node "$ROOT/scripts/build.js" >/dev/null
fi

# Private headless X server (no window on the desktop): only this display is ever captured, never the real desktop.
Xvfb "$DISP" -screen 0 "${SCREEN:-1800x1100}x24" >/dev/null 2>&1 &
XPID=$!
for _ in $(seq 1 100); do
  [ -S "/tmp/.X11-unix/X$DISPLAY_NUM" ] && break
  sleep 0.05
done

mkdir -p "$UD/User/globalStorage"
W="${SCREEN:-1800x1100}"; SW="${W%x*}"; SH="${W#*x}"; SCALE="${SCALE:-1}"
cat > "$UD/User/globalStorage/storage.json" <<S
{"windowsState":{"lastActiveWindow":{"folder":null,"uiState":{"mode":1,"x":0,"y":0,"width":$((SW / SCALE)),"height":$((SH / SCALE)),"zoomLevel":0}},"openedWindows":[]}}
S
FONT_FAMILY="${FONT_FAMILY:-\"'JetBrains Mono', monospace\"}"
FONT_LINE="\"editor.fontFamily\": $FONT_FAMILY, \"editor.fontLigatures\": true,"
cat > "$UD/User/settings.json" <<S
{
  "workbench.colorTheme": "${THEME:-Serpentine Dark}",
  "window.newWindowDimensions": "inherit",
  "window.zoomLevel": ${ZOOM:-1},
  $FONT_LINE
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
  ${SETTINGS:-}
  "java.configuration.updateBuildConfiguration": "automatic"
}
S

DISPLAY="$DISP" code --user-data-dir "$UD" --extensionDevelopmentPath="$ROOT" --disable-workspace-trust --force-device-scale-factor="$SCALE" ${EXTRA_ARGS:-} -n ${FOLDER:+"$FOLDER"} -g "$FILE:${LINE:-1}" >/dev/null 2>&1 &

WAIT_S="${WAIT:-25}"
if [ -n "${DONE_FILE:-}" ]; then
  deadline=$(( $(date +%s) + WAIT_S ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    [ -f "$DONE_FILE" ] && break
    sleep 0.2
  done
  [ -f "$DONE_FILE" ] || { echo "shot.sh: timed out waiting for $DONE_FILE after ${WAIT_S}s" >&2; exit 1; }
else
  if [ -n "${SERPENTINE_DARK_OWNERSHIP_STATS:-}" ] && [ "${WAIT_EXACT:-0}" != "1" ] && [[ "${EXTRA_ARGS:-}" != *semdump* ]]; then
    deadline=$(( $(date +%s) + WAIT_S ))
    while [ "$(date +%s)" -lt "$deadline" ]; do
      if [ -f "$SERPENTINE_DARK_OWNERSHIP_STATS" ] && grep -qF "\"$ABS_FILE\"" "$SERPENTINE_DARK_OWNERSHIP_STATS" 2>/dev/null; then
        sleep 1.5
        break
      fi
      sleep 0.2
    done
  else
    sleep "$WAIT_S"
  fi
  RESIZE="${RESIZE-2000x}"
  mkdir -p "$(dirname "$ROOT/screenshots/$LABEL.png")"
  import -display "$DISP" -window root ${RESIZE:+-resize "$RESIZE"} "$ROOT/screenshots/$LABEL.png"
  echo "saved screenshots/$LABEL.png"
fi
