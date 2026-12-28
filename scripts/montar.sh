#!/usr/bin/env bash
# Pipeline único e reproduzível de build do Navi TX10A (bases V1.1.27 e V1.2.31).
#
# Uso:
#   scripts/montar.sh --base <original.apk> --out <saida.apk> \
#     --keystore <chave.jks> --alias <alias> \
#     [--profile <auto|v1.1.27|v1.2.31>] \
#     [--version-name <nome>] [--version-code <num>] \
#     [--package <pkg>] [--label <nome>] \
#     [--repo <owner/repo>] [--tag <tag>] [--update-url <url>] \
#     [--notes <texto> | --notes-file <arquivo>] \
#     [--min-supported-code <num>] [--fase-ms <0..16>] \
#     [--work <pasta>] [--apktool <apktool.jar>] \
#     [--skip-v7] [--skip-v8] [--skip-v9] [--skip-updater]
#
# Senha da keystore: lida de KEYSTORE_PASS ou NAVI_SENHA (nunca passada na linha de comando).
# Ferramentas necessárias: java, javac (JDK 8+), node, git, Android SDK + NDK, apktool.
set -euo pipefail

AQUI=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$AQUI/.." && pwd)

BASE=""
OUT=""
WORK=""
APKTOOL="${APKTOOL_JAR:-}"
KEYSTORE="${KEYSTORE_PATH:-}"
ALIAS="${KEYSTORE_ALIAS:-}"
VERSION_NAME=""
VERSION_CODE=""
PROFILE="${NAVI_BASE_PROFILE:-auto}"
PACKAGE="com.fimi.navi.giro"
LABEL="Navi TX10A"
REPO="maxupunk/navi-tx10a"
TAG=""
UPDATE_URL="${NAVI_UPDATE_URL:-}"
NOTES=""
NOTES_FILE=""
MIN_SUPPORTED_CODE=""
FASE_MS="4"
SKIP_V7=0
SKIP_V8=0
SKIP_V9=0
SKIP_UPDATER=0

while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --work) WORK="$2"; shift 2 ;;
    --apktool) APKTOOL="$2"; shift 2 ;;
    --keystore) KEYSTORE="$2"; shift 2 ;;
    --alias) ALIAS="$2"; shift 2 ;;
    --version-name) VERSION_NAME="$2"; shift 2 ;;
    --version-code) VERSION_CODE="$2"; shift 2 ;;
    --profile) PROFILE="$2"; shift 2 ;;
    --package) PACKAGE="$2"; shift 2 ;;
    --label) LABEL="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --update-url) UPDATE_URL="$2"; shift 2 ;;
    --notes) NOTES="$2"; shift 2 ;;
    --notes-file) NOTES_FILE="$2"; shift 2 ;;
    --min-supported-code) MIN_SUPPORTED_CODE="$2"; shift 2 ;;
    --fase-ms) FASE_MS="$2"; shift 2 ;;
    --skip-v7) SKIP_V7=1; shift ;;
    --skip-v8) SKIP_V8=1; shift ;;
    --skip-v9) SKIP_V9=1; shift ;;
    --skip-updater) SKIP_UPDATER=1; shift ;;
    -h|--help)
      sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
  esac
done

: "${BASE:?informe --base <apk_original>}"
: "${OUT:?informe --out <saida.apk>}"
: "${KEYSTORE:?informe --keystore <chave.jks> ou KEYSTORE_PATH}"
: "${ALIAS:?informe --alias <alias> ou KEYSTORE_ALIAS}"

[ -f "$BASE" ] || { echo "Erro: APK base não encontrado: $BASE" >&2; exit 1; }
[ -f "$KEYSTORE" ] || { echo "Erro: keystore não encontrada: $KEYSTORE" >&2; exit 1; }

case "$PROFILE" in
  auto|v1.1.27|v1.2.31) ;;
  *) echo "Erro: --profile inválido: '$PROFILE' (use auto, v1.1.27 ou v1.2.31)." >&2; exit 1 ;;
esac

PASS_VAR=""
if [ -n "${KEYSTORE_PASS:-}" ]; then
  PASS_VAR="KEYSTORE_PASS"
elif [ -n "${NAVI_SENHA:-}" ]; then
  PASS_VAR="NAVI_SENHA"
else
  echo "Erro: defina KEYSTORE_PASS ou NAVI_SENHA." >&2
  exit 1
fi

w() { cygpath -m "$1" 2>/dev/null || echo "$1"; }

# Localiza Android SDK, build-tools e android.jar
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${LOCALAPPDATA:-}/Android/Sdk}}"
[ -d "$SDK" ] || { echo "Erro: Android SDK não encontrado. Defina ANDROID_HOME." >&2; exit 1; }

if [ -d "$SDK/build-tools/35.0.1" ]; then
  BT="$SDK/build-tools/35.0.1"
else
  BT=$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1 || true)
fi
[ -d "$BT" ] || { echo "Erro: Android build-tools não encontrado em $SDK/build-tools" >&2; exit 1; }

if [ -f "$SDK/platforms/android-35/android.jar" ]; then
  ANDROID_JAR="$SDK/platforms/android-35/android.jar"
elif [ -f "$SDK/platforms/android-34/android.jar" ]; then
  ANDROID_JAR="$SDK/platforms/android-34/android.jar"
else
  ANDROID_JAR=$(find "$SDK/platforms" -name android.jar | sort -V | tail -n 1 || true)
fi
[ -f "$ANDROID_JAR" ] || { echo "Erro: android.jar não encontrado em $SDK/platforms" >&2; exit 1; }

# Define comando apktool
run_apktool() {
  if [ -n "$APKTOOL" ]; then
    java -Xmx4g -jar "$(w "$APKTOOL")" "$@"
  elif command -v apktool >/dev/null 2>&1; then
    apktool "$@"
  else
    echo "Erro: apktool não encontrado. Passe --apktool <apktool.jar> ou instale apktool no PATH." >&2
    exit 1
  fi
}

# Pasta de trabalho (temporária e limpa ao sair se --work não for informado)
LIMPAR_WORK=0
if [ -z "$WORK" ]; then
  WORK=$(mktemp -d)
  LIMPAR_WORK=1
  trap 'rm -rf "$WORK"' EXIT
else
  mkdir -p "$WORK"
fi

SRC_DIR="$WORK/src"
echo "=== [1/5] Descompilando APK base ==="
if [ ! -d "$SRC_DIR" ]; then
  run_apktool d -j 8 -o "$(w "$SRC_DIR")" "$(w "$BASE")"
fi

# Detecta/valida o perfil de versão base (v1.1.27 ou v1.2.31)
PROFILE_ID=$(node "$(w "$RAIZ/patches/perfis/carregar.js")" "$(w "$SRC_DIR")" "$PROFILE" | tr -d '\r')
JAVA_DIR=$(node "$(w "$RAIZ/patches/perfis/carregar.js")" "$(w "$SRC_DIR")" "$PROFILE_ID" --java-dir | tr -d '\r')
export NAVI_BASE_PROFILE="$PROFILE_ID"

# Lê versão original do APK base ANTES de sobrescrever versionName/versionCode no apktool.yml
YML_FILE="$SRC_DIR/apktool.yml"
BASE_VER_NAME=$(sed -nE 's/^[[:space:]]*versionName:[[:space:]]*([^[:space:]]+).*/\1/p' "$YML_FILE" | head -n 1 || true)
BASE_VER_CODE=$(sed -nE 's/^[[:space:]]*versionCode:[[:space:]]*([0-9]+).*/\1/p' "$YML_FILE" | head -n 1 || true)
if [ "$SKIP_V7" -eq 0 ] && [[ "$BASE_VER_NAME" != V1.1.27* ]] && [[ "$BASE_VER_NAME" != V1.2.31* ]]; then
  echo "AVISO: versionName do APK base é '$BASE_VER_NAME' (code=$BASE_VER_CODE); perfis oficiais são V1.1.27 e V1.2.31 (usando perfil $PROFILE_ID)." >&2
fi
if [ -z "$VERSION_NAME" ]; then
  VERSION_NAME="$BASE_VER_NAME"
fi
if [ -z "$VERSION_CODE" ]; then
  VERSION_CODE="$BASE_VER_CODE"
fi

# Ajusta apktool.yml (versionCode / versionName / renameManifestPackage)
echo "=== [2/5] Aplicando patches ($PROFILE_ID: v7-base -> v8-video -> v9-radio -> v10-atualizador) ==="
YML_PATH="$YML_FILE" \
IN_VER_NAME="$VERSION_NAME" \
IN_VER_CODE="$VERSION_CODE" \
IN_PKG="$PACKAGE" \
node -e '
  const fs = require("fs");
  const p = process.env.YML_PATH;
  let s = fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  if (process.env.IN_VER_CODE) {
    if (!/^\d+$/.test(process.env.IN_VER_CODE)) throw new Error("versionCode inválido");
    s = s.replace(/versionCode:\s*\S+/, `versionCode: ${process.env.IN_VER_CODE}`);
  }
  if (process.env.IN_VER_NAME) {
    s = s.replace(/versionName:\s*\S+/, `versionName: ${process.env.IN_VER_NAME}`);
  }
  if (/renameManifestPackage:\s*\S+/.test(s)) {
    s = s.replace(/renameManifestPackage:\s*\S+/, `renameManifestPackage: ${process.env.IN_PKG}`);
  } else if (/^packageInfo:\n/m.test(s)) {
    s = s.replace(/^packageInfo:\n/m, `packageInfo:\n  renameManifestPackage: ${process.env.IN_PKG}\n`);
  } else {
    throw new Error("apktool.yml: seção packageInfo não encontrada");
  }
  fs.writeFileSync(p, s, "utf8");
'

echo "Perfil base: $PROFILE_ID (java=$JAVA_DIR) | Base original: $BASE_VER_NAME (code=$BASE_VER_CODE) | Alvo: $VERSION_NAME (code=$VERSION_CODE) | pacote=$PACKAGE | label=\"$LABEL\""

# Aplica patches unificados (.patch) apenas uma vez em $SRC_DIR
aplicar_patch_unificado() {
  local arquivo="$1"
  local marca="$SRC_DIR/.patch-$(basename "$arquivo")"
  if [ -f "$marca" ]; then
    return 0
  fi
  if command -v git >/dev/null 2>&1; then
    (cd "$SRC_DIR" && git apply --ignore-space-change --whitespace=nowarn "$(w "$arquivo")")
  else
    (cd "$SRC_DIR" && patch -p1 < "$arquivo")
  fi
  touch "$marca"
}

if [ "$SKIP_V7" -eq 0 ] && [ ! -f "$SRC_DIR/.patches-v7" ]; then
  aplicar_patch_unificado "$RAIZ/patches/v7-base/StrokeTextView.patch"
  node "$(w "$RAIZ/patches/v7-base/barra-inferior.js")" "$(w "$SRC_DIR")"
  NAVI_PACKAGE="$PACKAGE" NAVI_LABEL="$LABEL" node "$(w "$RAIZ/patches/v7-base/correcao.js")" "$(w "$SRC_DIR")"
  node "$(w "$RAIZ/patches/v7-base/enxugar.js")" "$(w "$SRC_DIR")"
  node "$(w "$RAIZ/patches/v7-base/mapa.js")" "$(w "$SRC_DIR")"
  node "$(w "$RAIZ/patches/v7-base/ritmo.js")" "$(w "$SRC_DIR")"
  touch "$SRC_DIR/.patches-v7"
elif [ "$SKIP_V7" -eq 1 ]; then
  echo "v7-base: ignorado (--skip-v7)"
fi

if [ "$SKIP_V8" -eq 0 ] && [ ! -f "$SRC_DIR/.patches-v8" ]; then
  NAVI_PACKAGE="$PACKAGE" NAVI_LABEL="$LABEL" node "$(w "$RAIZ/patches/v8-video/camada.js")" "$(w "$SRC_DIR")"
  node "$(w "$RAIZ/patches/v8-video/ajuste-telacheia.js")" "$(w "$SRC_DIR")"
  touch "$SRC_DIR/.patches-v8"
elif [ "$SKIP_V8" -eq 1 ]; then
  echo "v8-video: ignorado (--skip-v8)"
fi

if [ "$SKIP_V9" -eq 0 ] && [ ! -f "$SRC_DIR/.patches-v9" ]; then
  NAVI_LABEL="$LABEL" node "$(w "$RAIZ/patches/v9-radio/radio.js")" "$(w "$SRC_DIR")"
  touch "$SRC_DIR/.patches-v9"
elif [ "$SKIP_V9" -eq 1 ]; then
  echo "v9-radio: ignorado (--skip-v9)"
fi

UPDATER_PATCH="$RAIZ/patches/v10-atualizador/atualizador.js"
if [ "$SKIP_UPDATER" -eq 0 ] && [ -f "$UPDATER_PATCH" ]; then
  if [ ! -f "$SRC_DIR/.patches-v10" ]; then
    DEFAULT_UPD_URL="https://github.com/${REPO}/releases/latest/download/atualizacao.json"
    NAVI_UPDATE_URL="${UPDATE_URL:-$DEFAULT_UPD_URL}" \
      node "$(w "$UPDATER_PATCH")" "$(w "$SRC_DIR")"
    touch "$SRC_DIR/.patches-v10"
  fi
elif [ "$SKIP_UPDATER" -eq 1 ]; then
  echo "v10-atualizador: ignorado (--skip-updater)"
else
  echo "v10-atualizador: patch ausente ($UPDATER_PATCH) — seguindo sem auto-update"
fi

echo "=== [3/5] Compilando libgirovideo.so (arm64-v8a) ==="
if [ "$SKIP_V8" -eq 0 ] || [ ! -f "$SRC_DIR/lib/arm64-v8a/libgirovideo.so" ]; then
  bash "$RAIZ/native/compilar-nativo.sh" "$SRC_DIR/lib/arm64-v8a/libgirovideo.so"
else
  echo "libgirovideo.so: mantida do APK base (--skip-v8)"
fi

echo "=== [4/5] Compilando classes Java -> DEX (perfil $JAVA_DIR) ==="
JAVA_STAGE="$WORK/java-src"
CLASSES_DIR="$WORK/classes"
DEX_DIR="$WORK/dex"
rm -rf "$JAVA_STAGE" "$CLASSES_DIR" "$DEX_DIR"
mkdir -p "$JAVA_STAGE/navi/ajuste" "$CLASSES_DIR" "$DEX_DIR"

# Copia somente as classes comuns + o perfil ativo ($JAVA_DIR) + atualizador (se habilitado).
cp "$RAIZ"/src/navi/ajuste/*.java "$JAVA_STAGE/navi/ajuste/"
PERFIL_JAVA_DIR="$RAIZ/src/navi/ajuste/perfis/$JAVA_DIR"
[ -d "$PERFIL_JAVA_DIR" ] || { echo "Erro: pasta de perfil Java não encontrada: $PERFIL_JAVA_DIR" >&2; exit 1; }
cp "$PERFIL_JAVA_DIR"/*.java "$JAVA_STAGE/navi/ajuste/"

if [ "$SKIP_UPDATER" -eq 0 ] && [ -d "$RAIZ/src/navi/ajuste/atualizador" ]; then
  cp -R "$RAIZ/src/navi/ajuste/atualizador" "$JAVA_STAGE/navi/ajuste/"
fi

if [ "$SKIP_V7" -eq 1 ]; then
  rm -f "$JAVA_STAGE/navi/ajuste/NaviAjuste.java" "$JAVA_STAGE/navi/ajuste/Ritmo.java"
fi
if [ "$SKIP_V8" -eq 1 ]; then
  rm -f "$JAVA_STAGE/navi/ajuste/CamadaVideo.java" \
        "$JAVA_STAGE/navi/ajuste/GiroVideo.java" \
        "$JAVA_STAGE/navi/ajuste/MapaNaInterface.java" \
        "$JAVA_STAGE/navi/ajuste/PonteFoto.java"
fi
if [ "$SKIP_V9" -eq 1 ]; then
  rm -f "$JAVA_STAGE/navi/ajuste/LigacaoRadio.java" \
        "$JAVA_STAGE/navi/ajuste/PonteRadio.java"
fi

# Permite customizar FASE_MS em cópia temporária sem sujar o repositório.
if [ "$FASE_MS" != "4" ] && [ -f "$JAVA_STAGE/navi/ajuste/Ritmo.java" ]; then
  FASE="$FASE_MS" node "$(w "$RAIZ/patches/v8-video/ajuste-fase.js")" "$(w "$JAVA_STAGE/navi/ajuste/Ritmo.java")"
fi

CONTRATO_COMUM="$RAIZ/tests/radio/contrato/comum"
CONTRATO_PERFIL="$RAIZ/tests/radio/contrato/$JAVA_DIR"
[ -d "$CONTRATO_COMUM" ] || { echo "Erro: contratos comuns não encontrados: $CONTRATO_COMUM" >&2; exit 1; }
[ -d "$CONTRATO_PERFIL" ] || { echo "Erro: contratos do perfil não encontrados: $CONTRATO_PERFIL" >&2; exit 1; }

JAVA_NAVI=()
while IFS= read -r c; do JAVA_NAVI+=("$(w "$c")"); done < <(find "$JAVA_STAGE" -name '*.java' | sort)

if [ "${#JAVA_NAVI[@]}" -gt 0 ]; then
  # Contratos usados apenas para compilação (NÃO entram no DEX final).
  FONTES=()
  while IFS= read -r c; do FONTES+=("$(w "$c")"); done < <(find "$CONTRATO_COMUM" -name '*.java' | sort)
  while IFS= read -r c; do FONTES+=("$(w "$c")"); done < <(find "$CONTRATO_PERFIL" -name '*.java' | sort)
  FONTES+=("${JAVA_NAVI[@]}")

  javac -nowarn --release 8 -encoding UTF-8 -cp "$(w "$ANDROID_JAR")" -d "$(w "$CLASSES_DIR")" "${FONTES[@]}"

  NAVI_CLASSES=()
  while IFS= read -r c; do
    NAVI_CLASSES+=("$(w "$c")")
  done < <(find "$CLASSES_DIR/navi" -name '*.class' | sort)

  java -cp "$(w "$BT/lib/d8.jar")" com.android.tools.r8.D8 \
    --min-api 26 \
    --lib "$(w "$ANDROID_JAR")" \
    --classpath "$(w "$CLASSES_DIR")" \
    --output "$(w "$DEX_DIR")" \
    "${NAVI_CLASSES[@]}"

  # Descobre o próximo classesN.dex livre para não colidir com o APK base.
  MAX_IDX=1
  for d in "$SRC_DIR"/classes*.dex "$SRC_DIR"/smali_classes*; do
    [ -e "$d" ] || continue
    base=$(basename "$d")
    if [[ "$base" =~ ^classes([0-9]+)\.dex$ ]]; then
      idx="${BASH_REMATCH[1]}"
    elif [[ "$base" =~ ^smali_classes([0-9]+)$ ]]; then
      idx="${BASH_REMATCH[1]}"
    else
      continue
    fi
    if [ "$idx" -gt "$MAX_IDX" ]; then
      MAX_IDX="$idx"
    fi
  done
  NEXT_IDX=$((MAX_IDX + 1))
  echo "Empacotando classes Java em classes${NEXT_IDX}.dex"
  cp "$DEX_DIR/classes.dex" "$SRC_DIR/classes${NEXT_IDX}.dex"
else
  echo "Nenhuma classe Java selecionada para compilar."
fi

echo "=== [5/5] Remontando, alinhando, assinando e gerando manifesto ==="
UNSIGNED_APK="$WORK/unsigned.apk"
ALIGNED_APK="$WORK/aligned.apk"
mkdir -p "$(dirname "$OUT")"

run_apktool b -j 8 -o "$(w "$UNSIGNED_APK")" "$(w "$SRC_DIR")"
"$BT/zipalign" -f -p 4 "$(w "$UNSIGNED_APK")" "$(w "$ALIGNED_APK")"
java -jar "$(w "$BT/lib/apksigner.jar")" sign \
  --ks "$(w "$KEYSTORE")" \
  --ks-key-alias "$ALIAS" \
  --ks-pass "env:$PASS_VAR" \
  --out "$(w "$OUT")" \
  "$(w "$ALIGNED_APK")"

rm -f "${OUT}.idsig"
java -jar "$(w "$BT/lib/apksigner.jar")" verify "$(w "$OUT")"

# Gera <saida>.sha256
OUT_DIR=$(dirname "$OUT")
OUT_BASE=$(basename "$OUT")
if command -v sha256sum >/dev/null 2>&1; then
  APK_SHA=$(sha256sum < "$OUT" | awk '{print tolower($1)}')
else
  APK_SHA=$(shasum -a 256 < "$OUT" | awk '{print tolower($1)}')
fi
printf '%s  %s\n' "$APK_SHA" "$OUT_BASE" > "${OUT}.sha256"

# Gera atualizacao.json na mesma pasta do APK de saída
MAN_ARGS=(
  --apk "$OUT"
  --version-name "$VERSION_NAME"
  --version-code "$VERSION_CODE"
  --repo "$REPO"
  --asset-name "$OUT_BASE"
  --out "$OUT_DIR/atualizacao.json"
)
[ -n "$TAG" ] && MAN_ARGS+=(--tag "$TAG")
[ -n "$NOTES" ] && MAN_ARGS+=(--notes "$NOTES")
[ -n "$NOTES_FILE" ] && MAN_ARGS+=(--notes-file "$NOTES_FILE")
[ -n "$MIN_SUPPORTED_CODE" ] && MAN_ARGS+=(--min-supported-code "$MIN_SUPPORTED_CODE")

bash "$AQUI/gerar-manifesto.sh" "${MAN_ARGS[@]}"

echo "Concluído: $OUT"
echo "SHA-256:   ${OUT}.sha256"
echo "Manifesto: $OUT_DIR/atualizacao.json"
