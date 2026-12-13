#!/usr/bin/env bash
# Local runner for the Vue vault CI. Usage: bash tools/ci/run.sh [vault-subdir]
set -euo pipefail
cd "$(dirname "$0")/../.."

VAULT="${1:-Frontend/05 Frameworks/Vue}"

echo "== frontmatter / links / structure =="
python3 tools/ci/check_vault.py "$VAULT"

if [ ! -d tools/ci/node_modules ]; then
  echo "== installing node deps (first run) =="
  npm install --prefix tools/ci --no-audit --no-fund
fi

echo "== mermaid =="
node tools/ci/check_mermaid.mjs "$VAULT"

echo "== markdown lint =="
npx --yes markdownlint-cli2 --config tools/ci/.markdownlint-cli2.jsonc

echo "== versions =="
python3 tools/ci/check_versions.py

echo "OK"
