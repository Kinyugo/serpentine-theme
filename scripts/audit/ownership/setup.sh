#!/usr/bin/env bash
# Usage: scripts/audit/ownership/setup.sh [venv]
# Creates the venv corpus.sh needs (default scripts/audit/ownership/.venv): the packages it opens as projects, pinned
# so two runs of the corpus see the same code.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
VENV="${1:-$HERE/.venv}"
python3 -m venv "$VENV"
"$VENV/bin/pip" install --quiet click==8.2.1 requests==2.32.4 huggingface_hub==0.34.4
echo "$VENV"
