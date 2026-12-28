#!/usr/bin/env bash
# Compila a biblioteca nativa libgirovideo.so (arm64-v8a).
# Uso: compilar-nativo.sh <saída .so>
# Funciona em Linux (CI) e Windows (Git Bash).
set -euo pipefail

SAIDA=${1:?informe o caminho de saída para libgirovideo.so}
AQUI=$(cd "$(dirname "$0")" && pwd)

w() {
  cygpath -m "$1" 2>/dev/null || echo "$1"
}

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${LOCALAPPDATA:-}/Android/Sdk}}"
NDK_DIR="${ANDROID_NDK_HOME:-${NDK:-}}"

if [ -z "$NDK_DIR" ] && [ -n "$SDK" ] && [ -d "$SDK/ndk" ]; then
  NDK_DIR=$(find "$SDK/ndk" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1 || true)
fi

if [ -z "$NDK_DIR" ] || [ ! -d "$NDK_DIR" ]; then
  echo "Erro: Android NDK não encontrado. Defina ANDROID_NDK_HOME ou instale o NDK em ANDROID_HOME/ndk/." >&2
  exit 1
fi

PREBUILT_BIN=$(find "$NDK_DIR/toolchains/llvm/prebuilt" -mindepth 2 -maxdepth 2 -type d -name bin 2>/dev/null | head -n 1 || true)
if [ -z "$PREBUILT_BIN" ]; then
  echo "Erro: toolchain LLVM não encontrado em $NDK_DIR" >&2
  exit 1
fi

CLANG="$PREBUILT_BIN/clang"
if [ ! -x "$CLANG" ] && [ -x "${CLANG}.exe" ]; then
  CLANG="${CLANG}.exe"
fi

if [ ! -x "$CLANG" ]; then
  echo "Erro: clang não encontrado em $PREBUILT_BIN" >&2
  exit 1
fi

mkdir -p "$(dirname "$SAIDA")"
"$CLANG" \
  --target=aarch64-linux-android26 \
  -shared -fPIC -O2 -Wall -Werror -s -Wno-unused-parameter \
  -Wl,-z,max-page-size=16384 \
  "$(w "$AQUI/giro.c")" \
  -o "$(w "$SAIDA")" \
  -lnativewindow -landroid

echo "nativo: $SAIDA"
