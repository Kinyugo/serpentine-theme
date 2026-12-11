#!/usr/bin/env bash
# Usage: scripts/sandbox/run.sh <command> [args...]     e.g. WAIT=30 scripts/sandbox/run.sh scripts/shot.sh label file
# Runs a command in the sandbox image (built on first use; REBUILD=1 rebuilds it). The repo is mounted at its own
# path, so outputs land where they would on the host; VS Code, its extensions and the toolchains are the image's.
#   NETWORK=1   allow network access (off by default: nothing updates or downloads mid-run)
#   MOUNT=<dir> also mount <dir> at its own path (e.g. an output folder outside the repo)
# The capture and audit variables (WAIT, LINE, SCREEN, FOLDER, FILES, OUT, ...) pass through.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
IMAGE=serpentine-sandbox

if [ -n "${REBUILD:-}" ] || ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  docker build -t "$IMAGE" --build-arg UID="$(id -u)" --build-arg GID="$(id -g)" "$HERE"
fi

# Package caches (crates, modules, Maven, NuGet, gems, hex) live in the repo's ignored .cache/sandbox, so a run
# without network resolves what a NETWORK=1 run downloaded
CACHE="$ROOT/.cache/sandbox"
mkdir -p "$CACHE"/{cargo,go,m2,nuget,composer,gems,mix,hex,mix-installs}

# Chromium needs more shared memory than the 64 MB a container gets by default
ARGS=(--rm --init --shm-size=2g -e LANG=C.UTF-8 -v "$ROOT:$ROOT" -w "$ROOT" -v "$CACHE/m2:/home/dev/.m2"
  -e CARGO_HOME="$CACHE/cargo" -e GOPATH="$CACHE/go" -e NUGET_PACKAGES="$CACHE/nuget"
  -e COMPOSER_HOME="$CACHE/composer" -e GEM_HOME="$CACHE/gems" -e GEM_PATH="$CACHE/gems:/var/lib/gems/3.2.0"
  -e MIX_HOME="$CACHE/mix" -e HEX_HOME="$CACHE/hex" -e MIX_INSTALL_DIR="$CACHE/mix-installs")
[ -n "${NETWORK:-}" ] || ARGS+=(--network none)
[ -n "${MOUNT:-}" ] && ARGS+=(-v "$MOUNT:$MOUNT")
[ -t 1 ] && ARGS+=(-t)
for name in WAIT WAIT_EXACT LINE SCREEN FOLDER EXTRA_ARGS FILES OUT HELPER TIMEOUT EXTENSION VENV \
  DISPLAY_NUM JOBS DONE_FILE SKIP_BUILD \
  FONT_FAMILY FONT_SIZE LINE_HEIGHT ZOOM RESIZE SCALE THEME SETTINGS SERPENTINE_DARK_OWNERSHIP_STATS; do
  [ -n "${!name+set}" ] && ARGS+=(-e "$name")
done
exec docker run "${ARGS[@]}" "$IMAGE" "$@"
