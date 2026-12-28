#!/usr/bin/env bash
# Mede a fluidez do vídeo com o drone ligado no chão e SEM hélices.
# Uso: comparar.sh [rodadas=2] [gravações=3] [segundos=20]
# APPS="original v8" alterna com o Navi original.
set -euo pipefail

AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/../.." && pwd)
D="${TX10A_SERIAL:-$(cat "$RAIZ/serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

declare -A PACOTE=([original]=com.fimi.app.x8p [v8]=com.fimi.navi.giro)
S="$RAIZ/medicoes/comparar"
mkdir -p "$S"
rm -f "$S"/{original,v8}-*.*

for r in $(seq "${1:-2}"); do
  for a in ${APPS:-v8}; do
    adb -s "$D" shell "am force-stop com.fimi.app.x8p; am force-stop com.fimi.navi.giro; monkey -p ${PACOTE[$a]} -c android.intent.category.LAUNCHER 1" >/dev/null 2>&1
    sleep 20
    adb -s "$D" shell dumpsys activity activities | grep -q "topResumedActivity.*${PACOTE[$a]}/.*X8sMainActivity" || {
      echo "$a: a imagem ao vivo não abriu" >&2
      exit 1
    }
    [ -n "${PAINEL:-}" ] || { adb -s "$D" shell input tap 960 1020; sleep 3; }
    adb -s "$D" exec-out screencap -p > "$S/$a-$r.png"
    for i in $(seq "${2:-3}"); do
      adb -s "$D" shell "head -1 /proc/stat; atrace -b 65536 -t ${3:-20} gfx view video 2>/dev/null > /data/local/tmp/t; echo ---; head -1 /proc/stat" > "$S/$a-$r-$i.cpu"
      adb -s "$D" shell "cat /data/local/tmp/t; rm /data/local/tmp/t" > "$S/$a-$r-$i.txt"
    done
  done
done
node "$AQUI/comparar.js" "$S"/*-*-*.txt
