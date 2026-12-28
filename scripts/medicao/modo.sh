#!/usr/bin/env bash
# Alterna configurações reversíveis de resolução/desempenho do TX10A.
# Uso: modo.sh fluido | original
set -euo pipefail

AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/../.." && pwd)
D="${TX10A_SERIAL:-$(cat "$RAIZ/serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

case "${1:-}" in
  fluido) adb -s "$D" shell 'wm size 1280x720; wm density 320; cmd power set-fixed-performance-mode-enabled true' ;;
  original) adb -s "$D" shell 'wm size reset; wm density reset; cmd power set-fixed-performance-mode-enabled false' ;;
  *) echo "Uso: modo.sh fluido|original" >&2; exit 1 ;;
esac
adb -s "$D" shell 'wm size; wm density'
