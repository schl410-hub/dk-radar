#!/bin/sh
# 로컬 dev 서버를 띄우고(shoot 인자 그대로) 캡처까지 한 번에 — 셸 호출이 끝나면 서버도 정리합니다.
#   tools/with_dev.sh 8790 python3 tools/shoot_v346_local.py 8790
set -e
PORT="$1"; shift
export PATH=/workspace/.cache/node/node-v20.18.0-linux-x64/bin:$PATH
cd "$(dirname "$0")/.."
DK_ALLOW_MEMORY_STORE=1 DK_E2E_TRANSLATE=1 DK_FIXTURE=next DK_SEED=1 PORT="$PORT" \
  node tools/dev_server.js > /tmp/dev"$PORT".log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT INT TERM
for i in $(seq 1 60); do
  if curl -sS -o /dev/null "http://127.0.0.1:$PORT/api/config" 2>/dev/null; then break; fi
  sleep 0.4
done
"$@"
