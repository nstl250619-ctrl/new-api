#!/bin/bash
# 将 GP 补丁按序打到当前 worktree（默认从当前 HEAD 开始）
# 用法： ./gp-patches/apply-all.sh [--check]
set -euo pipefail
cd "$(dirname "$0")/.."
CHECK=0
[ "${1:-}" = "--check" ] && CHECK=1
for p in gp-patches/0*.patch; do
  if [ "$CHECK" = "1" ]; then
    printf '%-58s ' "$(basename "$p")"
    git apply --check "$p" && echo OK
  else
    echo "apply $(basename "$p")"
    git apply "$p"
  fi
done
[ "$CHECK" = "1" ] && echo "== all patches apply cleanly =="
