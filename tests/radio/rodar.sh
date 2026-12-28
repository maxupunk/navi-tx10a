#!/usr/bin/env bash
# Testa LigacaoRadio.java na JVM com rádio e Android simulados (21 casos).
# Uso: rodar.sh [pasta_de_trabalho]
# Funciona em Linux (CI) e Windows (Git Bash).
set -euo pipefail

A=$(cd "$(dirname "$0")" && pwd)
SRC="$A/../../src/navi/ajuste/LigacaoRadio.java"
if [ ! -f "$SRC" ]; then
  echo "Erro: não encontrado $SRC" >&2
  exit 1
fi

CRIADO=0
if [ -n "${1:-}" ]; then
  T="$1"
  mkdir -p "$T"
else
  T=$(mktemp -d)
  CRIADO=1
  trap 'rm -rf "$T"' EXIT
fi

w() {
  cygpath -m "$1" 2>/dev/null || echo "$1"
}

F=()
while IFS= read -r c; do
  F+=("$(w "$c")")
done < <(find "$A/falsos" -name '*.java' | sort)
F+=("$(w "$A/Prova.java")" "$(w "$SRC")")

javac -nowarn --release 8 -encoding UTF-8 -d "$(w "$T")" "${F[@]}"
timeout 60 java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$(w "$T")" Prova
