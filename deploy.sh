#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

RESCAN_FLAG=""
REMOTE_INSTALL_DIR="${REMOTE_INSTALL_DIR:-${AT_VIDEO_LOCATION:-}}"
SERVER_USER="${SERVER_USER:-}"
DO_BUILD=1

for arg in "$@"; do
  case "$arg" in
    --rescan)
      RESCAN_FLAG="--rescan"
      ;;
    --no-build)
      DO_BUILD=0
      ;;
    --help|-h)
      cat <<'EOF'
Uso: ./deploy.sh [--rescan] [--no-build] [diretorio_remoto]

Variáveis de ambiente:
  IP_TAILSCALE_LOCAL_SERVER  (obrigatória) IP ou hostname do servidor via Tailscale
  SERVER_USER                (opcional) usuário SSH (padrão: usuário atual ou SSH config)
  REMOTE_INSTALL_DIR         (opcional) diretório da instalação no servidor
  AT_VIDEO_LOCATION          (opcional) alternativa para o diretório da instalação no servidor
  AT_VIDEO_DISPLAY_NAME      (opcional) nome exibido na interface, título da aba e log (padrão: AT Video)
EOF
      exit 0
      ;;
    *)
      if [ -z "$REMOTE_INSTALL_DIR" ]; then
        REMOTE_INSTALL_DIR="$arg"
      fi
      ;;
  esac
done

if [ -z "${IP_TAILSCALE_LOCAL_SERVER:-}" ]; then
  echo "Erro: a variável de ambiente IP_TAILSCALE_LOCAL_SERVER não está definida."
  exit 1
fi

SSH_TARGET="$IP_TAILSCALE_LOCAL_SERVER"
if [ -n "$SERVER_USER" ] && [[ "$SSH_TARGET" != *@* ]]; then
  SSH_TARGET="${SERVER_USER}@${SSH_TARGET}"
fi

PKG_NAME="at-video-$(date +%Y%m%d)"
ZIP_PATH="${ROOT_DIR}/dist/${PKG_NAME}.zip"

if [ "$DO_BUILD" -eq 1 ]; then
  echo "1/3 Gerando pacote..."
  "${ROOT_DIR}/package.sh"
fi

if [ ! -f "$ZIP_PATH" ]; then
  echo "Erro: pacote não encontrado em ${ZIP_PATH}."
  exit 1
fi

REMOTE_ZIP="/tmp/${PKG_NAME}.zip"
REMOTE_WORK="/tmp/${PKG_NAME}-deploy"

echo
echo "2/3 Enviando pacote para ${SSH_TARGET}..."
scp "$ZIP_PATH" "${SSH_TARGET}:${REMOTE_ZIP}"

UPDATE_ARGS=""
if [ -n "$RESCAN_FLAG" ]; then
  UPDATE_ARGS="${RESCAN_FLAG}"
fi
if [ -n "$REMOTE_INSTALL_DIR" ]; then
  if [ -n "$UPDATE_ARGS" ]; then
    UPDATE_ARGS="${UPDATE_ARGS} '${REMOTE_INSTALL_DIR}'"
  else
    UPDATE_ARGS="'${REMOTE_INSTALL_DIR}'"
  fi
fi

echo
echo "3/3 Executando update.sh no servidor (terminal interativo)..."
ssh -t "${SSH_TARGET}" "set -e; rm -rf '${REMOTE_WORK}' && mkdir -p '${REMOTE_WORK}' && unzip -q '${REMOTE_ZIP}' -d '${REMOTE_WORK}' && '${REMOTE_WORK}/${PKG_NAME}/update.sh' ${UPDATE_ARGS}; STATUS=\$?; rm -rf '${REMOTE_WORK}' '${REMOTE_ZIP}'; exit \$STATUS"
