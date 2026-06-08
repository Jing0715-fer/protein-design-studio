#!/bin/bash
cd /home/z/my-project
while true; do
  NODE_OPTIONS="--max-old-space-size=4096" node node_modules/next/dist/bin/next start -p 3000 2>&1
  # Try to lower OOM score for the next-server process
  for pid in $(pgrep -f "next-server"); do
    echo -1000 > /proc/$pid/oom_score_adj 2>/dev/null || true
  done
  sleep 3
done
