#!/usr/bin/env bash
# Monta o APK de prova do giro (não usa o Navi nem o drone).
# Uso: montar.sh <pasta_de_trabalho> --keystore <jks> --alias <alias>
# Ou via env: KEYSTORE_PATH, KEYSTORE_ALIAS, KEYSTORE_PASS (ou NAVI_SENHA).
set -euo pipefail

T=${1:?informe a pasta de trabalho}
shift || true

KS="${KEYSTORE_PATH:-}"
ALIAS="${KEYSTORE_ALIAS:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --keystore) KS="$2"; shift 2 ;;
    --alias) ALIAS="$2"; shift 2 ;;
    *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
  esac
done

PASS_VAR=""
if [ -n "${KEYSTORE_PASS:-}" ]; then
  PASS_VAR="KEYSTORE_PASS"
elif [ -n "${NAVI_SENHA:-}" ]; then
  PASS_VAR="NAVI_SENHA"
else
  echo "Erro: defina KEYSTORE_PASS ou NAVI_SENHA." >&2
  exit 1
fi
: "${KS:?informe --keystore ou KEYSTORE_PATH}"
: "${ALIAS:?informe --alias ou KEYSTORE_ALIAS}"

AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/../.." && pwd)
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${LOCALAPPDATA:-}/Android/Sdk}}"
F="${BUILD_TOOLS_DIR:-$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)}"
J="${ANDROID_JAR:-$SDK/platforms/android-35/android.jar}"
[ -f "$J" ] || J="$SDK/platforms/android-34/android.jar"
[ -f "$J" ] || J=$(find "$SDK/platforms" -name android.jar | sort -V | tail -n 1)

w() { cygpath -m "$1" 2>/dev/null || echo "$1"; }

rm -rf "$T/p"
mkdir -p "$T/p/c" "$T/p/apk/lib/arm64-v8a"

bash "$RAIZ/native/compilar-nativo.sh" "$T/p/apk/lib/arm64-v8a/libgirovideo.so"

javac -nowarn --release 8 -encoding UTF-8 -cp "$(w "$J")" -d "$(w "$T/p/c")" \
  "$(w "$RAIZ/tests/radio/contrato/v1231/l7/g.java")" \
  "$(w "$RAIZ/src/navi/ajuste/perfis/v1231/PonteFoto.java")" \
  "$(w "$RAIZ/src/navi/ajuste/GiroVideo.java")" \
  "$(w "$RAIZ/src/navi/ajuste/CamadaVideo.java")" \
  "$(w "$AQUI/src/prova/giro/Prova.java")"

CLASSES=()
while IFS= read -r c; do
  CLASSES+=("$(w "$c")")
done < <(find "$T/p/c" -name '*.class' | sort)

java -cp "$(w "$F/lib/d8.jar")" com.android.tools.r8.D8 \
  --min-api 26 --lib "$(w "$J")" --output "$(w "$T/p/apk")" "${CLASSES[@]}"

"$F/aapt2" link -I "$(w "$J")" --manifest "$(w "$AQUI/AndroidManifest.xml")" -o "$(w "$T/p/u.apk")"
(cd "$T/p/apk" && jar uf ../u.apk classes.dex lib)
"$F/zipalign" -f -p 4 "$(w "$T/p/u.apk")" "$(w "$T/p/a.apk")"
java -jar "$(w "$F/lib/apksigner.jar")" sign \
  --ks "$(w "$KS")" --ks-key-alias "$ALIAS" --ks-pass "env:$PASS_VAR" \
  --out "$(w "$T/prova.apk")" "$(w "$T/p/a.apk")"
rm -f "$T/prova.apk.idsig"
echo "pronto: $T/prova.apk"
