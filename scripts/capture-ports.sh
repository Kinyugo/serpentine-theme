#!/usr/bin/env bash
# Usage: scripts/sandbox/run.sh scripts/capture-ports.sh <port>...
# Captures each showcase port's files into screenshots/ports/<port>/, with the port as the workspace. The first file
# is also opened with the semantic-token dump (tokens-<port>.json) and every capture records extension.js's verdicts
# (stats-<port>.json), both in $OUTDIR (default .cache/captures). Run it in the sandbox: it needs the ports' servers.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUTDIR="${OUTDIR:-$ROOT/.cache/captures}"
mkdir -p "$OUTDIR"
cd "$ROOT"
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
# Seconds each server needs in a fresh profile before its colours settle (cpptools is the slowest to first answer).
declare -A WAITS=([python]=45 [typescript]=40 [javascript]=40 [web]=40 [rust]=150 [go]=60 [java]=120 [csharp]=120
  [c]=250 [cpp]=250 [php]=60 [ruby]=70 [elixir]=150)
for port in "$@"; do
  dir="$ROOT/samples/$port"
  read -r -a files <<<"${FILES[$port]}"
  quoted=()
  for f in "${files[@]}"; do quoted+=("\"$dir/$f\""); done
  # the dump extension, with this port's config, in a copy of its own (ports may be captured in parallel)
  dump="$OUTDIR/semdump-$port"
  rm -rf "$dump" && cp -r scripts/audit/semdump "$dump"
  printf '{"files": [%s], "out": "%s/tokens-%s.json"}\n' "$(IFS=,; echo "${quoted[*]}")" "$OUTDIR" "$port" \
    >"$dump/config.json"
  export FOLDER="$dir" SCREEN=1800x2700 RESIZE= SERPENTINE_OWNERSHIP_STATS="$OUTDIR/stats-$port.json"
  EXTRA_ARGS="--extensionDevelopmentPath=$dump" WAIT="${WAITS[$port]}" scripts/shot.sh "probes/dump-$port" "$dir/${files[0]}"
  # a stem two files share (fetch.c and fetch.h, index.html and index.css) keeps its extension: fetch-c, fetch-h
  stems=$(printf '%s\n' "${files[@]##*/}" | sed 's/\.[^.]*$//')
  for f in "${files[@]}"; do
    name=$(basename "$f")
    label=${name%.*}
    [ "$(grep -cxF "$label" <<<"$stems")" -gt 1 ] && label="$label-${name##*.}"
    WAIT="${WAITS[$port]}" scripts/shot.sh "ports/$port/$label" "$dir/$f"
  done
done
