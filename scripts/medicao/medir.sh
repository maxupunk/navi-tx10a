#!/usr/bin/env bash
# Mede a fluidez do TX10A (somente leitura).
# Uso: medir.sh <nome> [segundos=45] [pacote=com.fimi.navi.giro]
set -u

NOME=${1:?informe um nome para a medição}
T=${2:-45}
P=${3:-com.fimi.navi.giro}
AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/../.." && pwd)
D="${TX10A_SERIAL:-$(cat "$RAIZ/serial.local" 2>/dev/null || true)}"
: "${D:?defina TX10A_SERIAL com o serial ADB do TX10A}"
export MSYS_NO_PATHCONV=1

DIR="$RAIZ/medicoes/$NOME"
mkdir -p "$DIR" && cd "$DIR" || exit 1

[ "$(adb -s "$D" get-state 2>/dev/null | tr -d '\r')" = device ] || { echo "TX10A não conectado"; exit 1; }
snap() { adb -s "$D" shell 'echo "#UDP"; cat /proc/net/udp /proc/net/udp6; echo "#SNMP"; grep Udp: /proc/net/snmp; echo "#DEV"; cat /proc/net/dev; echo "#RMEM"; cat /proc/sys/net/core/rmem_default /proc/sys/net/core/rmem_max' > "$1" 2>&1; }
adb -s "$D" shell dumpsys package "$P" | grep -m1 versionName
START=$(adb -s "$D" shell "date '+%m-%d %H:%M:%S.000'" | tr -d '\r')
snap antes.txt
adb -s "$D" shell dumpsys gfxinfo "$P" reset >/dev/null
echo "Medindo ${T}s ($P)..."
adb -s "$D" shell "top -H -b -d 5 -n $((T/5)) -m 25 -o PID,TID,USER,%CPU,CMD,NAME" > threads.txt 2>&1 &
adb -s "$D" shell "i=0; while [ \$i -lt $T ]; do echo \$(cat /sys/devices/system/cpu/cpufreq/policy0/scaling_cur_freq) \$(cat /sys/class/devfreq/*gpu/cur_freq 2>/dev/null); sleep 1; i=\$((i+1)); done" > freq.txt 2>&1 &
wait
adb -s "$D" shell dumpsys gfxinfo "$P" framestats > gfx.txt
snap depois.txt
adb -s "$D" shell dumpsys SurfaceFlinger > sf.txt
adb -s "$D" shell dumpsys media.metrics > codec.txt
adb -s "$D" shell "logcat -d -v threadtime -T '$START'" > logcat.txt
echo "== Quadros"; grep -E "Total frames|Janky frames:|percentile|Number|No process" gfx.txt
echo "== UDP antes/depois"; grep -h "^Udp:" antes.txt depois.txt
echo "== Frequência CPU/GPU (mais comuns)"; sort freq.txt | uniq -c | sort -rn | head -4
echo "== Vídeo no log"; grep -cE "lost Packet|Packet error" logcat.txt
grep -iE "lost Packet|Packet error|LIMTE|c2.rk|FPVDecoder" logcat.txt | tail -8
