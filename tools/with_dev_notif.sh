#!/bin/sh
# 지난 알림 숨김 e2e 용 — DK_NOTIF_FIXTURE=many 로 dev 서버를 띄우고 인자 명령을 실행합니다.
set -e
PORT="$1"; shift
export PATH=/workspace/.cache/node/node-v20.18.0-linux-x64/bin:$PATH
cd "$(dirname "$0")/.."
DK_ALLOW_MEMORY_STORE=1 DK_E2E_TRANSLATE=1 DK_FIXTURE=next DK_SEED=1 DK_NOTIF_FIXTURE=many PORT="$PORT" \
  node tools/dev_server.js > /tmp/dev"$PORT".log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT INT TERM
for i in $(seq 1 60); do
  if curl -sS -o /dev/null "http://127.0.0.1:$PORT/api/config" 2>/dev/null; then break; fi
  sleep 0.4
done
"$@"
