#!/usr/bin/env bash
set -euo pipefail

# Symlinks node_modules from the primary repo into a git worktree so checks
# (`npm run check`, `npm run build`) work immediately without reinstalling.
WORKTREE_DIR="${1:-$(pwd)}"
MAIN_REPO="$(git -C "$WORKTREE_DIR" worktree list --porcelain | awk '/^worktree / { print substr($0, 10); exit }')"

if [ -z "$MAIN_REPO" ] || [ "$MAIN_REPO" = "$WORKTREE_DIR" ]; then
  echo "Usage: $0 <worktree-path> (run inside or pass a secondary git worktree)" >&2
  exit 1
fi

for rel in node_modules server/node_modules client/node_modules; do
  if [ -d "$MAIN_REPO/$rel" ]; then
    ln -sfn "$MAIN_REPO/$rel" "$WORKTREE_DIR/$rel"
  fi
done

echo "Linked node_modules from $MAIN_REPO into $WORKTREE_DIR"
