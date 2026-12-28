#!/usr/bin/env bash
# Conta quadros do vídeo perdidos (requer imagem ao vivo aberta no TX10A).
# Uso: medir-video.sh <nome>   (serial em TX10A_SERIAL ou serial.local)
set -euo pipefail

NOME=${1:?informe um nome para a medição}
AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/../.." && pwd)
D="${TX10A_SERIAL:-$(cat "$RAIZ/serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

adb -s "$D" shell dumpsys activity activities 2>/dev/null | grep -q "topResumedActivity.*X8sMainActivity" || {
  echo "Erro: imagem ao vivo não está aberta." >&2
  exit 1
}

SAIDA="$RAIZ/medicoes/video"
mkdir -p "$SAIDA"
for i in 1 2; do
  adb -s "$D" shell "atrace -b 65536 -t 8 sched gfx view video 2>/dev/null" > "$SAIDA/$NOME-$i.txt"
done
node "$AQUI/video.js" "$SAIDA/$NOME-1.txt" "$SAIDA/$NOME-2.txt"
