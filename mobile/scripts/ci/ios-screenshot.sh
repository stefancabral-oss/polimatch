#!/usr/bin/env bash
# Instala e abre o app de iPhone num simulador já ligado, espera a página
# carregar e guarda a captura da tela (ICM 92, #386).
# Uso: ios-screenshot.sh <UDID> <App.app> <pasta de saída>
set -euo pipefail

UDID="$1"
APP_PATH="$2"
OUT="$3"
BUNDLE_ID="br.com.polimatch.app"
mkdir -p "$OUT"
LOG="$OUT/ios-app-console.log"

# macOS não traz `timeout`; o perl faz o mesmo papel.
with_timeout() { local seconds="$1"; shift; perl -e 'alarm shift; exec @ARGV' "$seconds" "$@"; }

for attempt in 1 2 3; do
  if with_timeout 600 xcrun simctl bootstatus "$UDID" -b; then break; fi
  echo "::warning::o simulador não terminou de ligar (tentativa $attempt); desligando e tentando de novo"
  xcrun simctl shutdown "$UDID" || true
  sleep 15
  if [ "$attempt" = 3 ]; then echo "::error::o simulador não ligou"; exit 1; fi
done
xcrun simctl ui "$UDID" appearance light || true
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100 || true

for attempt in 1 2 3; do
  if with_timeout 300 xcrun simctl install "$UDID" "$APP_PATH"; then break; fi
  if [ "$attempt" = 3 ]; then echo "::error::o app não foi instalado no simulador"; exit 1; fi
  sleep 10
done

# --console-pty liga a saída do app a um terminal: o Capacitor escreve
# "WebView loaded" quando a página termina de carregar.
xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE_ID" > "$LOG" 2>&1 &
CONSOLE_PID=$!
trap 'kill "$CONSOLE_PID" 2>/dev/null || true' EXIT

loaded=""
for _ in $(seq 1 90); do
  if grep -q "WebView loaded" "$LOG"; then loaded=1; break; fi
  sleep 2
done
# Tempo para as leituras da API responderem (o app desiste de cada uma em 8 s).
sleep 20
with_timeout 120 xcrun simctl io "$UDID" screenshot --type=png "$OUT/ios.png"

echo "----- saída do app -----"
cat "$LOG" || true
echo "------------------------"
if [ -z "$loaded" ]; then
  echo "::error::a página do app não terminou de carregar em 3 minutos"
  exit 1
fi
node "$(dirname "$0")/../check-screenshot.mjs" "$OUT/ios.png"
