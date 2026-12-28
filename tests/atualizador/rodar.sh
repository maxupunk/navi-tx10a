#!/usr/bin/env bash
# Testa as classes puras do auto-update no computador (JVM pura, sem dependencias externas).
# Uso: rodar.sh [pasta_de_trabalho]
set -euo pipefail

A=$(cd "$(dirname "$0")" && pwd)
SRC_DIR="$A/../../src/navi/ajuste/atualizador"
T="${1:-$A/.build}"
LIMPAR=0
if [ $# -eq 0 ]; then
    LIMPAR=1
fi

w() { cygpath -m "$1" 2>/dev/null || echo "$1"; }

rm -rf "$T"
mkdir -p "$T"

F=()
for nome in ConfigAtualizador VerificadorSha256 VersaoInfo PoliticaAtualizacao ClienteAtualizacao; do
    F+=("$(w "$SRC_DIR/$nome.java")")
done
F+=("$(w "$A/TesteAtualizador.java")")

javac --release 8 -Xlint:all,-options -encoding UTF-8 -d "$(w "$T")" "${F[@]}"
timeout 60 java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$(w "$T")" navi.ajuste.atualizador.TesteAtualizador

if [ "$LIMPAR" -eq 1 ]; then
    rm -rf "$T"
fi
