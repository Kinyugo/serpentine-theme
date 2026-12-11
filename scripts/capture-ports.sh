#!/usr/bin/env bash
# Usage: [JOBS=4] scripts/sandbox/run.sh scripts/capture-ports.sh <port>...
# Captures each showcase port's files into screenshots/ports/<port>/ in ONE warm VS Code session per port (instead
# of cold-starting VS Code and the language server per file), dumping semantic tokens (tokens-<port>.json) and
# extension.js verdicts (stats-<port>.json) into $OUTDIR (default .cache/captures). Multiple ports run in parallel
# up to JOBS (default 1 when given 1 port, 4 when given multiple).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUTDIR="${OUTDIR:-$ROOT/.cache/captures}"
mkdir -p "$OUTDIR"
cd "$ROOT"

node "$ROOT/scripts/build.js" >/dev/null

declare -A FILES=(
  [python]="src/linkcheck/check.py src/linkcheck/fetch.py src/linkcheck/parse.py"
  [typescript]="src/check.ts src/fetch.ts src/parse.ts"
  [javascript]="src/check.js src/fetch.js src/parse.js"
  [web]="src/App.tsx src/LinkRow.tsx src/fetch.ts index.html src/index.css src/App.module.scss"
  [rust]="src/main.rs src/fetch.rs src/parse.rs"
  [go]="main.go fetch/fetch.go parse/parse.go"
  [java]="src/main/java/com/example/linkcheck/Check.java src/main/java/com/example/linkcheck/Fetcher.java src/main/java/com/example/linkcheck/Parse.java src/main/java/com/example/linkcheck/LinkStatus.java"
  [csharp]="Program.cs Fetch.cs Parse.cs"
  [c]="src/check.c src/fetch.c src/parse.c src/fetch.h"
  [cpp]="src/check.cpp src/fetch.cpp src/fetch.hpp src/parse.hpp"
  [php]="src/Check.php src/Fetcher.php src/Parse.php src/Response.php"
  [ruby]="lib/linkcheck/check.rb lib/linkcheck/fetch.rb lib/linkcheck/parse.rb"
  [elixir]="lib/linkcheck.ex lib/linkcheck/fetcher.ex lib/linkcheck/parse.ex lib/linkcheck/response.ex"
)
# Max seconds to wait for a port's first file to paint in a fresh profile (subsequent files paint in seconds once warm).
declare -A WAITS=([python]=60 [typescript]=60 [javascript]=60 [web]=60 [rust]=180 [go]=90 [java]=150 [csharp]=150
  [c]=300 [cpp]=300 [php]=90 [ruby]=90 [elixir]=60)

capture_port() {
  local port="$1"
  local disp_num="$2"
  local dir="$ROOT/samples/$port"
  local -a files
  read -r -a files <<<"${FILES[$port]}"

  local dump="$OUTDIR/semdump-$port"
  local done_file="$OUTDIR/done-$port"
  local stats_file="$OUTDIR/stats-$port.json"
  rm -rf "$dump" "$done_file" "$stats_file" "$stats_file.requests"
  cp -r scripts/audit/semdump "$dump"

  local delay=0
  [ "$port" = "rust" ] && delay=120
  local wait_first="${WAITS[$port]}"

  python3 -I - "$dir" "$port" "$OUTDIR" "$ROOT/screenshots/ports/$port" "$disp_num" "$delay" "$wait_first" "$done_file" "${files[@]}" <<'PY' >"$dump/config.json"
import json, os, sys
dir_, port, outdir, shotdir, disp_num, delay, wait_first, done_file, *files = sys.argv[1:]
stems = [os.path.splitext(os.path.basename(f))[0] for f in files]
token_files = []
shots = []
no_tokens = {".css", ".scss", ".md", ".php", ".ex", ".exs"}
no_paint = {".css", ".scss", ".md"}
for i, f in enumerate(files):
    full = os.path.join(dir_, f)
    ext = os.path.splitext(f)[1]
    base = os.path.basename(f)
    stem = os.path.splitext(base)[0]
    label = f"{stem}-{ext.lstrip('.')}" if stems.count(stem) > 1 else stem
    if ext not in no_tokens:
        token_files.append(full)
    shots.append({
        "file": full,
        "out": os.path.join(shotdir, f"{label}.png"),
        "resize": "",
        "waitForPaint": ext not in no_paint,
        "wait": int(wait_first) if i == 0 else 45,
    })
print(json.dumps({
    "files": token_files,
    "out": os.path.join(outdir, f"tokens-{port}.json"),
    "delay": int(delay),
    "display": f":{disp_num}",
    "done": done_file,
    "shots": shots,
}, indent=2))
PY

  local total_timeout=$(( delay + wait_first + ${#files[@]} * 45 + 60 ))
  FOLDER="$dir" SCREEN=1800x2700 RESIZE= DISPLAY_NUM="$disp_num" SKIP_BUILD=1 \
    SERPENTINE_DARK_OWNERSHIP_STATS="$stats_file" DONE_FILE="$done_file" \
    EXTRA_ARGS="--extensionDevelopmentPath=$dump" WAIT="$total_timeout" \
    scripts/shot.sh "ports/$port/session" "$dir/${files[0]}"
  echo "captured $port (${#files[@]} files)"
}

JOBS="${JOBS:-4}"
if [ "$#" -le 1 ] || [ "$JOBS" -le 1 ]; then
  idx=0
  for port in "$@"; do
    capture_port "$port" $(( 10 + idx ))
    idx=$(( idx + 1 ))
  done
else
  pids=()
  idx=0
  status=0
  for port in "$@"; do
    capture_port "$port" $(( 10 + idx )) &
    pids+=("$!")
    idx=$(( idx + 1 ))
    while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do
      sleep 0.2
    done
  done
  for pid in "${pids[@]}"; do
    wait "$pid" || status=1
  done
  exit "$status"
fi
