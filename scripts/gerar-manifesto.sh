#!/usr/bin/env bash
# Gera o manifesto atualizacao.json a partir de um APK já assinado.
# Uso:
#   gerar-manifesto.sh --apk <arquivo.apk> --version-name <nome> --version-code <num> \
#     --repo <owner/repo> --out <atualizacao.json> [--tag <tag>] [--asset-name <nome>] \
#     [--notes <texto> | --notes-file <arquivo>] [--min-supported-code <num>] [--download-url <url>]
set -euo pipefail

APK=""
VERSION_NAME=""
VERSION_CODE=""
REPO="maxupunk/navi-tx10a"
TAG=""
ASSET_NAME=""
DOWNLOAD_URL=""
NOTES=""
NOTES_FILE=""
MIN_SUPPORTED_CODE=""
OUT=""

while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --version-name) VERSION_NAME="$2"; shift 2 ;;
    --version-code) VERSION_CODE="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --asset-name) ASSET_NAME="$2"; shift 2 ;;
    --download-url) DOWNLOAD_URL="$2"; shift 2 ;;
    --notes) NOTES="$2"; shift 2 ;;
    --notes-file) NOTES_FILE="$2"; shift 2 ;;
    --min-supported-code) MIN_SUPPORTED_CODE="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
  esac
done

: "${APK:?informe --apk}"
: "${VERSION_NAME:?informe --version-name}"
: "${VERSION_CODE:?informe --version-code}"
: "${OUT:?informe --out}"

if [ ! -f "$APK" ]; then
  echo "Erro: APK não encontrado: $APK" >&2
  exit 1
fi

if ! [[ "$VERSION_CODE" =~ ^[0-9]+$ ]] || [ "$VERSION_CODE" -le 0 ]; then
  echo "Erro: --version-code deve ser inteiro positivo (recebido: $VERSION_CODE)" >&2
  exit 1
fi

if [ -n "$MIN_SUPPORTED_CODE" ] && ! [[ "$MIN_SUPPORTED_CODE" =~ ^[0-9]+$ ]]; then
  echo "Erro: --min-supported-code deve ser inteiro >= 0 (recebido: $MIN_SUPPORTED_CODE)" >&2
  exit 1
fi

if [ -n "$NOTES_FILE" ]; then
  if [ ! -f "$NOTES_FILE" ]; then
    echo "Erro: arquivo de notas não encontrado: $NOTES_FILE" >&2
    exit 1
  fi
  NOTES=$(cat "$NOTES_FILE")
fi

ASSET_NAME="${ASSET_NAME:-$(basename "$APK")}"
TAG="${TAG:-v${VERSION_NAME}}"
DOWNLOAD_URL="${DOWNLOAD_URL:-https://github.com/${REPO}/releases/download/${TAG}/${ASSET_NAME}}"

# Calcula SHA-256 e tamanho de forma portável (Linux + Git Bash)
if command -v sha256sum >/dev/null 2>&1; then
  SHA256=$(sha256sum < "$APK" | awk '{print tolower($1)}')
else
  SHA256=$(shasum -a 256 < "$APK" | awk '{print tolower($1)}')
fi
SIZE_BYTES=$(wc -c < "$APK" | tr -d '[:space:]')

mkdir -p "$(dirname "$OUT")"

# Gera JSON escapado com segurança via Node.js (evita injeção/quebra com aspas ou quebras de linha).
MAN_VERSION_NAME="$VERSION_NAME" \
MAN_VERSION_CODE="$VERSION_CODE" \
MAN_TAG="$TAG" \
MAN_ASSET_NAME="$ASSET_NAME" \
MAN_DOWNLOAD_URL="$DOWNLOAD_URL" \
MAN_SHA256="$SHA256" \
MAN_SIZE_BYTES="$SIZE_BYTES" \
MAN_NOTES="$NOTES" \
MAN_MIN_SUPPORTED_CODE="$MIN_SUPPORTED_CODE" \
MAN_OUT="$OUT" \
node -e '
  const fs = require("fs");
  const url = process.env.MAN_DOWNLOAD_URL;
  if (!url.startsWith("https://")) {
    throw new Error("downloadUrl deve usar HTTPS: " + url);
  }
  const sha = process.env.MAN_SHA256;
  if (!/^[0-9a-f]{64}$/.test(sha)) {
    throw new Error("sha256 inválido: " + sha);
  }
  const obj = {
    versionName: process.env.MAN_VERSION_NAME,
    versionCode: Number(process.env.MAN_VERSION_CODE),
    tagName: process.env.MAN_TAG,
    assetName: process.env.MAN_ASSET_NAME,
    downloadUrl: url,
    sha256: sha,
    sizeBytes: Number(process.env.MAN_SIZE_BYTES),
    releaseNotes: process.env.MAN_NOTES || "",
  };
  if (process.env.MAN_MIN_SUPPORTED_CODE) {
    obj.minSupportedCode = Number(process.env.MAN_MIN_SUPPORTED_CODE);
  }
  fs.writeFileSync(process.env.MAN_OUT, JSON.stringify(obj, null, 2) + "\n", "utf8");
'

echo "manifesto: $OUT (sha256=$SHA256 sizeBytes=$SIZE_BYTES)"
