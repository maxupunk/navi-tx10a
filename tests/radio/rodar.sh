#!/usr/bin/env bash
# Testa LigacaoRadio.java na JVM com rádio e Android simulados (21 casos)
# e valida compilação limpa (--release 8 -Xlint:all,-options) para os perfis v1127 e v1231.
# Uso: rodar.sh [pasta_de_trabalho]
# Funciona em Linux (CI) e Windows (Git Bash).
set -euo pipefail

A=$(cd "$(dirname "$0")" && pwd)
AJUSTE="$A/../../src/navi/ajuste"
SRC="$AJUSTE/LigacaoRadio.java"
if [ ! -f "$SRC" ]; then
  echo "Erro: não encontrado $SRC" >&2
  exit 1
fi

for perfil in v1127 v1231; do
  if [ ! -f "$AJUSTE/perfis/$perfil/PonteRadio.java" ]; then
    echo "Erro: não encontrado $AJUSTE/perfis/$perfil/PonteRadio.java" >&2
    exit 1
  fi
done

if [ -n "${1:-}" ]; then
  T="$1"
  mkdir -p "$T"
else
  T=$(mktemp -d)
  trap 'rm -rf "$T"' EXIT
fi

w() {
  cygpath -m "$1" 2>/dev/null || echo "$1"
}

# 1) 21 casos funcionais com LigacaoRadio + PonteRadio (v1127) contra falsos/.
F=()
while IFS= read -r c; do
  F+=("$(w "$c")")
done < <(find "$A/falsos" -name '*.java' | sort)
F+=(
  "$(w "$A/Prova.java")"
  "$(w "$SRC")"
  "$(w "$AJUSTE/perfis/v1127/PonteRadio.java")"
)

OUT_PROVA="$T/prova"
rm -rf "$OUT_PROVA"
mkdir -p "$OUT_PROVA"

javac --release 8 -Xlint:all,-options -Werror -encoding UTF-8 -d "$(w "$OUT_PROVA")" "${F[@]}"
timeout 60 java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$(w "$OUT_PROVA")" Prova

# 2) Smoke check de compilação dos dois perfis (v1127 e v1231) contra os respectivos contratos.
ANDROID_STUBS=()
while IFS= read -r c; do
  ANDROID_STUBS+=("$(w "$c")")
done < <(find "$A/falsos/android" -name '*.java' | sort)

COMUM=()
while IFS= read -r c; do
  COMUM+=("$(w "$c")")
done < <(find "$A/contrato/comum" -name '*.java' | sort)

for perfil in v1127 v1231; do
  CONTRATO=()
  while IFS= read -r c; do
    CONTRATO+=("$(w "$c")")
  done < <(find "$A/contrato/$perfil" -name '*.java' | sort)

  OUT_PERFIL="$T/smoke-$perfil"
  rm -rf "$OUT_PERFIL"
  mkdir -p "$OUT_PERFIL"

  javac --release 8 -Xlint:all,-options -Werror -encoding UTF-8 -d "$(w "$OUT_PERFIL")" \
    "${ANDROID_STUBS[@]}" \
    "${COMUM[@]}" \
    "${CONTRATO[@]}" \
    "$(w "$SRC")" \
    "$(w "$AJUSTE/perfis/$perfil/PonteRadio.java")"

  echo "ok  compilação contrato $perfil (zero warnings)"
done
