#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "========================================"
echo "   AT Video - Wizard de Instalação"
echo "========================================"
echo

if ! command -v python3 >/dev/null 2>&1; then
  echo "Erro: python3 é necessário para gerar o config.json com segurança."
  exit 1
fi

MISSING_MEDIA_TOOLS=()
if ! command -v ffmpeg >/dev/null 2>&1; then
  MISSING_MEDIA_TOOLS+=("ffmpeg")
fi
if ! command -v ffprobe >/dev/null 2>&1; then
  MISSING_MEDIA_TOOLS+=("ffprobe")
fi
if [ "${#MISSING_MEDIA_TOOLS[@]}" -gt 0 ]; then
  echo "Aviso: ferramentas de mídia não encontradas no PATH: ${MISSING_MEDIA_TOOLS[*]}"
  echo "  Sem ffmpeg/ffprobe, a seleção de faixas de áudio e legendas embutidas não funcionará."
  echo "  Para instalar (Debian/Ubuntu): sudo apt update && sudo apt install -y ffmpeg"
  echo
else
  echo "OK: ffmpeg e ffprobe encontrados ($(ffmpeg -version 2>/dev/null | head -n 1))."
  echo
fi

read -r -p "Diretório de instalação [${SCRIPT_DIR}]: " INSTALL_DIR
INSTALL_DIR="${INSTALL_DIR:-$SCRIPT_DIR}"
INSTALL_DIR="${INSTALL_DIR/#\~/$HOME}"

if [ "$INSTALL_DIR" != "$SCRIPT_DIR" ]; then
  echo "Copiando arquivos para ${INSTALL_DIR}..."
  mkdir -p "$INSTALL_DIR"
  cp -r "${SCRIPT_DIR}/backend" "${SCRIPT_DIR}/frontend" "${SCRIPT_DIR}/nginx" "$INSTALL_DIR/"
fi

BACKEND_DIR="${INSTALL_DIR}/backend"
mkdir -p "$BACKEND_DIR"

if [ -f "${BACKEND_DIR}/streaming-server" ]; then
  chmod +x "${BACKEND_DIR}/streaming-server"
else
  echo "Aviso: binário ${BACKEND_DIR}/streaming-server não encontrado."
fi

echo
read -r -p "Porta HTTP do servidor [8096]: " PORT
PORT="${PORT:-8096}"

echo
echo "--- Primeiro usuário ---"
read -r -p "Nome de usuário [admin]: " USERNAME
USERNAME="${USERNAME:-admin}"

while true; do
  read -r -s -p "Senha: " PASSWORD
  echo
  if [ -z "$PASSWORD" ]; then
    echo "A senha não pode ficar vazia."
    continue
  fi
  read -r -s -p "Confirme a senha: " PASSWORD_CONFIRM
  echo
  if [ "$PASSWORD" != "$PASSWORD_CONFIRM" ]; then
    echo "As senhas não coincidem. Tente novamente."
    continue
  fi
  break
done

echo
echo "--- Coleções de mídia ---"
echo "Adicione pelo menos uma coleção (ex.: filmes -> /mnt/hd/filmes)."
echo "Deixe o nome em branco para finalizar."

COLLECTIONS_FILE="$(mktemp)"
trap 'rm -f "$COLLECTIONS_FILE"' EXIT
COL_COUNT=0

while true; do
  echo
  read -r -p "Nome da coleção (Enter para finalizar): " COL_NAME
  if [ -z "$COL_NAME" ]; then
    if [ "$COL_COUNT" -eq 0 ]; then
      echo "Adicione pelo menos uma coleção."
      continue
    fi
    break
  fi

  case "$COL_NAME" in
    */*|*\\*|.|..)
      echo "Nome inválido (não use barras ou '.'/'..')."
      continue
      ;;
  esac

  read -r -p "Caminho da pasta para '${COL_NAME}': " COL_PATH
  COL_PATH="${COL_PATH/#\~/$HOME}"
  if [ -z "$COL_PATH" ]; then
    echo "O caminho não pode ficar vazio."
    continue
  fi

  if [ ! -d "$COL_PATH" ]; then
    read -r -p "Aviso: '${COL_PATH}' não existe agora. Adicionar mesmo assim? [s/N]: " ADD_ANYWAY
    if [[ ! "$ADD_ANYWAY" =~ ^[sSyY]$ ]]; then
      continue
    fi
  fi

  printf '%s\t%s\n' "$COL_NAME" "$COL_PATH" >> "$COLLECTIONS_FILE"
  COL_COUNT=$((COL_COUNT + 1))
  echo "  -> Coleção '${COL_NAME}' adicionada."
done

echo
echo "--- TMDB (opcional) ---"
read -r -s -p "TMDB API Read Access Token ou API Key (Enter para pular): " TMDB_TOKEN
echo

if [ -n "$TMDB_TOKEN" ]; then
  if [[ "$TMDB_TOKEN" == *.* ]]; then
    printf '%s\n' "$TMDB_TOKEN" > "${BACKEND_DIR}/tmdb-access-token"
    chmod 600 "${BACKEND_DIR}/tmdb-access-token"
    echo "Token salvo em ${BACKEND_DIR}/tmdb-access-token (permissão 600)."
  else
    printf '%s\n' "$TMDB_TOKEN" > "${BACKEND_DIR}/tmdb-apikey"
    chmod 600 "${BACKEND_DIR}/tmdb-apikey"
    echo "API key salva em ${BACKEND_DIR}/tmdb-apikey (permissão 600)."
  fi
fi

CONFIG_PATH="${BACKEND_DIR}/config.json"
if [ -f "$CONFIG_PATH" ]; then
  BACKUP_PATH="${CONFIG_PATH}.bak.$(date +%Y%m%d%H%M%S)"
  cp "$CONFIG_PATH" "$BACKUP_PATH"
  echo "Backup do config.json anterior salvo em ${BACKUP_PATH}"
fi

python3 - "$CONFIG_PATH" "$PORT" "$USERNAME" "$PASSWORD" "$COLLECTIONS_FILE" <<'PY'
import json
import sys

config_path, port, username, password, collections_file = sys.argv[1:6]

collections = []
user_collections = []
with open(collections_file, "r", encoding="utf-8") as f:
    for line in f:
        line = line.rstrip("\n")
        if not line:
            continue
        name, path = line.split("\t", 1)
        collections.append({"name": name, "path": path})
        user_collections.append(name)

cfg = {
    "frontend_root": "../frontend",
    "catalog_cache": "catalog-cache.json",
    "metadata_dir": "metadata",
    "tmdb_token": "",
    "port": str(port),
    "secure_cookie": False,
    "disable_video_transcode": False,
    "collections": collections,
    "users": [
        {
            "username": username,
            "password": password,
            "role": "admin",
            "collections": user_collections,
        }
    ],
}

with open(config_path, "w", encoding="utf-8") as f:
    json.dump(cfg, f, indent=2, ensure_ascii=False)
    f.write("\n")
PY
chmod 600 "$CONFIG_PATH"

echo
echo "========================================"
echo "   Instalação concluída!"
echo "========================================"
echo "Configuração: ${CONFIG_PATH}"
echo "Para iniciar agora:"
echo "  cd \"${BACKEND_DIR}\" && ./streaming-server"
echo
echo "Opcional (systemd - /etc/systemd/system/at-video.service):"
cat <<EOF
[Unit]
Description=AT Video Streaming Server
After=network.target

[Service]
Type=simple
WorkingDirectory=${BACKEND_DIR}
ExecStart=${BACKEND_DIR}/streaming-server
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF
