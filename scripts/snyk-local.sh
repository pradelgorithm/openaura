#!/usr/bin/env bash
# Run the same Snyk scans locally that CI runs in .github/workflows/snyk.yml.
#
# Usage:
#   scripts/snyk-local.sh            # Open Source (deps) + Code (SAST)
#   scripts/snyk-local.sh oss        # dependency vulnerabilities only
#   scripts/snyk-local.sh code       # static analysis only
#   scripts/snyk-local.sh monitor    # push a dashboard snapshot to Snyk
#
# Requires the Snyk CLI (`npm install -g snyk` or `brew install snyk`) and
# authentication, either `snyk auth` once or a SNYK_TOKEN env var. The generated
# requirements-snyk.txt is gitignored.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v snyk >/dev/null 2>&1; then
  echo "snyk CLI not found. Install with: npm install -g snyk   (or: brew install snyk)" >&2
  exit 1
fi

REQS="requirements-snyk.txt"
freeze() {
  # Resolve the dependency tree from the active environment, excluding the
  # editable openaura package itself, into a manifest Snyk's pip support reads.
  python -m pip freeze --exclude-editable > "$REQS"
}

cmd="${1:-all}"
case "$cmd" in
  oss)
    freeze
    snyk test --file="$REQS" --package-manager=pip
    ;;
  code)
    snyk code test
    ;;
  monitor)
    freeze
    snyk monitor --file="$REQS" --package-manager=pip \
      --target-reference="$(git branch --show-current)"
    ;;
  all)
    freeze
    snyk test --file="$REQS" --package-manager=pip || true
    snyk code test || true
    ;;
  *)
    echo "Unknown command: $cmd (expected: oss | code | monitor | all)" >&2
    exit 2
    ;;
esac
