#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST_DIR="${ROOT_DIR}/dist"
STAGE_DIR="$(mktemp -d)"
PKG_NAME="at-video-$(date +%Y%m%d)"
ZIP_PATH="${DIST_DIR}/${PKG_NAME}.zip"
DISPLAY_NAME="${AT_VIDEO_DISPLAY_NAME:-AT Video}"

escape_html() {
  printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' -e "s/'/\&#39;/g"
}

escape_sed_replacement() {
  printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'
}

cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

LDFLAGS_NAME="${DISPLAY_NAME//\\/\\\\}"
LDFLAGS_NAME="${LDFLAGS_NAME//\'/\\\'}"

echo "Nome de exibição: ${DISPLAY_NAME}"
echo "1/3 Compilando backend (GOAMD64=v1)..."
GOOS=linux GOARCH=amd64 GOAMD64=v1 go -C "${ROOT_DIR}/backend" build -ldflags="-s -w -X 'main.appDisplayName=${LDFLAGS_NAME}'" -o streaming-server .

echo "2/3 Preparando arquivos do pacote..."
mkdir -p "${STAGE_DIR}/${PKG_NAME}/backend" \
         "${STAGE_DIR}/${PKG_NAME}/frontend" \
         "${STAGE_DIR}/${PKG_NAME}/nginx"

cp "${ROOT_DIR}/backend/streaming-server" "${STAGE_DIR}/${PKG_NAME}/backend/"
chmod +x "${STAGE_DIR}/${PKG_NAME}/backend/streaming-server"

cp "${ROOT_DIR}/frontend/index.html" \
   "${ROOT_DIR}/frontend/style.css" \
   "${ROOT_DIR}/frontend/app.js" \
   "${STAGE_DIR}/${PKG_NAME}/frontend/"

ASSET_VER="$(date +%Y%m%d%H%M%S)"
HTML_DISPLAY_NAME="$(escape_sed_replacement "$(escape_html "$DISPLAY_NAME")")"
sed -i -E "s|href=\"style\.css(\?v=[^\"]*)?\"|href=\"style.css?v=${ASSET_VER}\"|g; s|src=\"app\.js(\?v=[^\"]*)?\"|src=\"app.js?v=${ASSET_VER}\"|g; s|AT Video|${HTML_DISPLAY_NAME}|g" "${STAGE_DIR}/${PKG_NAME}/frontend/index.html"

cp "${ROOT_DIR}/nginx/streaming.conf" "${STAGE_DIR}/${PKG_NAME}/nginx/"
cp "${ROOT_DIR}/install.sh" "${STAGE_DIR}/${PKG_NAME}/install.sh"
cp "${ROOT_DIR}/update.sh" "${STAGE_DIR}/${PKG_NAME}/update.sh"
chmod +x "${STAGE_DIR}/${PKG_NAME}/install.sh" "${STAGE_DIR}/${PKG_NAME}/update.sh"

cat > "${STAGE_DIR}/${PKG_NAME}/README.txt" <<EOF
${DISPLAY_NAME} - Pacote de Instalação / Atualização
=============================================

Instalação nova:
1. Extraia o arquivo zip no servidor.
2. Execute o wizard de instalação:
   ./install.sh
3. Inicie o servidor:
   cd backend && ./streaming-server

Atualização de instalação existente:
1. Extraia o arquivo zip no servidor.
2. Execute:
   ./update.sh [diretorio_instalado]
   (use --rescan para forçar reescan das coleções)

Obs.: Este pacote não inclui config.json, cache, capas nem chaves do TMDB.
EOF

echo "3/3 Gerando zip..."
mkdir -p "$DIST_DIR"
rm -f "$ZIP_PATH"
(cd "$STAGE_DIR" && zip -r -q "$ZIP_PATH" "$PKG_NAME")

echo "Pacote gerado com sucesso: ${ZIP_PATH}"
ls -lh "$ZIP_PATH"
