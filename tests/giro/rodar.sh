#!/usr/bin/env bash
# Instala a prova do giro via ADB, mostra como a tela foi montada e guarda a foto.
# Uso: rodar.sh <pasta_com_prova.apk>
set -euo pipefail

T=${1:?informe a pasta contendo prova.apk}
AQUI=$(cd "$(dirname "$0")" && pwd)
D="${TX10A_SERIAL:-$(cat "$AQUI/../../serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

w() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
W=$(w "$T")

adb -s "$D" install -r "$W/prova.apk" | tail -n 1
adb -s "$D" shell "input keyevent KEYCODE_WAKEUP; logcat -c; am force-stop prova.giro; am start -n prova.giro/.Prova" >/dev/null
sleep 7
adb -s "$D" exec-out screencap -p > "$W/p.png"
adb -s "$D" pull /sdcard/Android/data/prova.giro/files/foto.png "$W/foto.png" >/dev/null
adb -s "$D" shell "dumpsys SurfaceFlinger | grep -E '^ *rel ' | cut -c1-110; dumpsys SurfaceFlinger | grep -i 'DrmHwc.*Fourcc' | cut -c1-230; logcat -d | grep -E 'GiroVideo|FATAL EXC|CamadaVideo' | tail"
