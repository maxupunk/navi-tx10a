#!/usr/bin/env bash
# Instala um APK no TX10A via ADB com conferência SHA-256 antes de instalar.
# Uso: instalar.sh <caminho.apk>   (serial em TX10A_SERIAL ou serial.local)
set -euo pipefail

APK="${1:-}"
if [ -z "$APK" ] || [ ! -f "$APK" ]; then
  echo "Uso: instalar.sh <caminho.apk>" >&2
  exit 1
fi

AQUI=$(cd "$(dirname "$0")" && pwd)
D="${TX10A_SERIAL:-$(cat "$AQUI/../serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

w() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
APK_PATH=$(w "$APK")
REMOTO="/data/local/tmp/navi.apk"

[ "$(adb -s "$D" get-state 2>/dev/null | tr -d '\r')" = "device" ] || {
  echo "Erro: TX10A não conectado ($D)." >&2
  exit 1
}

if command -v sha256sum >/dev/null 2>&1; then
  LOCAL_SHA=$(sha256sum < "$APK" | awk '{print tolower($1)}')
else
  LOCAL_SHA=$(shasum -a 256 < "$APK" | awk '{print tolower($1)}')
fi

adb -s "$D" push "$APK_PATH" "$REMOTO" >/dev/null
REMOTO_SHA=$(adb -s "$D" shell sha256sum "$REMOTO" | awk '{print tolower($1)}' | tr -d '\r')

if [ "$LOCAL_SHA" != "$REMOTO_SHA" ]; then
  adb -s "$D" shell "rm -f $REMOTO" >/dev/null 2>&1 || true
  echo "Erro: cópia corrompida (local=$LOCAL_SHA remoto=$REMOTO_SHA). Tente novamente." >&2
  exit 1
fi

echo "SHA-256 conferido ($LOCAL_SHA). Instalando..."
adb -s "$D" shell "pm install -r $REMOTO; rm -f $REMOTO"
