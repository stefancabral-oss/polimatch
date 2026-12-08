#!/usr/bin/env bash
# Instala e abre o app de Android no emulador já ligado, espera a página
# carregar e guarda a captura da tela (ICM 92, #386).
# Uso: android-screenshot.sh <app-debug.apk> <pasta de saída>
set -euo pipefail

APK="$1"
OUT="$2"
PACKAGE="br.com.polimatch.app"
mkdir -p "$OUT"

adb wait-for-device
for attempt in 1 2 3; do
  if adb install -r -t "$APK"; then break; fi
  if [ "$attempt" = 3 ]; then echo "::error::o APK não foi instalado no emulador"; exit 1; fi
  sleep 15
done
adb logcat -c || true
adb shell am start -W -n "$PACKAGE/.MainActivity"

# O APK de teste deixa a WebView aberta à depuração: a lista de páginas diz o
# endereço e o título da página aberta no app.
loaded=""
for _ in $(seq 1 90); do
  pid="$(adb shell pidof "$PACKAGE" 2>/dev/null | tr -d '\r' || true)"
  if [ -n "$pid" ]; then
    adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid" > /dev/null 2>&1 || true
    if curl -fsS --max-time 5 http://127.0.0.1:9222/json/list -o "$OUT/android-webview-pages.json" 2> /dev/null \
      && jq -e '[.[] | select(.type == "page" and (.url | startswith("https://localhost/")) and (.title | startswith("PoliMatch")))] | length > 0' "$OUT/android-webview-pages.json" > /dev/null; then
      loaded=1
      break
    fi
  fi
  sleep 2
done
# Tempo para as leituras da API responderem (o app desiste de cada uma em 8 s).
sleep 20
adb exec-out screencap -p > "$OUT/android.png"
adb logcat -d -v time -s Capacitor:V Capacitor/Console:V chromium:V AndroidRuntime:E > "$OUT/android-logcat.txt" || true

echo "----- páginas da WebView -----"
cat "$OUT/android-webview-pages.json" 2> /dev/null || true
echo "----- logcat do app -----"
cat "$OUT/android-logcat.txt" || true
echo "-------------------------"
if [ -z "$loaded" ]; then
  echo "::error::a página do app não terminou de carregar em 3 minutos"
  exit 1
fi
node "$(dirname "$0")/../check-screenshot.mjs" "$OUT/android.png"
