#!/bin/zsh

set -e

cd "${0:A:h}"

echo "Vizij Online Study -- Report Builder"
echo ""
echo -n "Firebase project ID (leave blank to use .firebaserc or FIREBASE_PROJECT_ID): "
read -r PROJECT_ID

echo -n "Include participants completed on/after (e.g. 2026-09-17, or leave blank for all): "
read -r SINCE

PYTHON_BIN="python3"
if [ -x "$PWD/.venv/bin/python" ]; then
  PYTHON_BIN="$PWD/.venv/bin/python"
fi

ARGS=()
if [ -n "$PROJECT_ID" ]; then
  ARGS+=(--project "$PROJECT_ID")
fi

if [ -n "$SINCE" ]; then
  ARGS+=(--since "$SINCE")
else
  ARGS+=(--all)
fi

"$PYTHON_BIN" build_report.py "${ARGS[@]}"

echo ""
echo "Press Enter to close..."
read -r
