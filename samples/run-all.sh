#!/usr/bin/env bash
# Run every linkcheck port against docs/ and compare their summaries: each should find the same links.
# Usage: [JOBS=6] samples/run-all.sh [port...]   (default: every port whose toolchain is installed)
set -uo pipefail
cd "$(dirname "$0")"
DOCS="$PWD/docs"

declare -A RUN=(
  [python]="uv run linkcheck $DOCS"
  [typescript]="npm run -s build && node dist/check.js $DOCS"
  [javascript]="node src/check.js $DOCS"
  [rust]="cargo run -q -- $DOCS"
  [go]="go run . $DOCS"
  [java]="mvn -q package -DskipTests && java -cp target/classes com.example.linkcheck.Check $DOCS"
  [csharp]="dotnet run -- $DOCS"
  [c]="cmake -S . -B build >/dev/null && cmake --build build >/dev/null && ./build/linkcheck $DOCS"
  [cpp]="cmake -S . -B build >/dev/null && cmake --build build >/dev/null && ./build/linkcheck $DOCS"
  [php]="composer -q install && php bin/linkcheck $DOCS"
  [ruby]="bundle exec exe/linkcheck $DOCS"
  [elixir]="mix run -e 'Linkcheck.main(System.argv())' -- $DOCS"
)

ports=("$@")
[ ${#ports[@]} -gt 0 ] || ports=(python typescript javascript rust go java csharp c cpp php ruby elixir)
JOBS="${JOBS:-6}"

if [ "${#ports[@]}" -le 1 ] || [ "$JOBS" -le 1 ]; then
  status=0
  for port in "${ports[@]}"; do
    [ -d "$port" ] || { echo "== $port: no such port"; status=1; continue; }
    printf '== %s\n' "$port"
    # the summary goes to stdout, progress to stderr; exit 1 only means broken links were found
    (cd "$port" && bash -c "${RUN[$port]}" 2>/dev/null)
    code=$?
    [ "$code" -le 1 ] || { echo "   failed (exit $code)"; status=1; }
  done
  exit "$status"
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

pids=()
for port in "${ports[@]}"; do
  [ -d "$port" ] || continue
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.1; done
  (
    cd "$port" && bash -c "${RUN[$port]}" >"$TMP/$port.out" 2>/dev/null
    echo "$?" >"$TMP/$port.code"
  ) &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid" || true; done

status=0
for port in "${ports[@]}"; do
  [ -d "$port" ] || { echo "== $port: no such port"; status=1; continue; }
  printf '== %s\n' "$port"
  cat "$TMP/$port.out"
  code="$(cat "$TMP/$port.code")"
  [ "$code" -le 1 ] || { echo "   failed (exit $code)"; status=1; }
done
exit "$status"
