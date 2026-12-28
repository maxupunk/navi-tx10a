#!/usr/bin/env bash
# Valida sintaxe e testes unitários/dry-run da camada de perfis e patches v7-base.
# Uso: tests/perfis/rodar.sh
# Funciona em Linux (CI) e Windows (Git Bash).
set -euo pipefail

A=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$A/../.." && pwd)

w() {
  cygpath -m "$1" 2>/dev/null || echo "$1"
}

for js in \
  "$RAIZ/patches/perfis/carregar.js" \
  "$RAIZ/patches/v7-base/barra-inferior.js" \
  "$RAIZ/patches/v7-base/correcao.js" \
  "$RAIZ/patches/v7-base/enxugar.js" \
  "$RAIZ/patches/v7-base/mapa.js" \
  "$A/teste-perfis.js"; do
  node --check "$(w "$js")"
done

node "$(w "$A/teste-perfis.js")"
