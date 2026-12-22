#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Defina REQUIRE_RESCAN=1 nesta release caso a estrutura do cache/coleções tenha mudado.
REQUIRE_RESCAN="${REQUIRE_RESCAN:-1}"
FORCE_RESCAN=0
INSTALL_DIR=""

for arg in "$@"; do
  case "$arg" in
    --rescan)
      FORCE_RESCAN=1
      ;;
    --help|-h)
      echo "Uso: ./update.sh [--rescan] [diretorio_instalado]"
      exit 0
      ;;
    *)
      if [ -z "$INSTALL_DIR" ]; then
        INSTALL_DIR="$arg"
      fi
      ;;
  esac
done

echo "========================================"
echo "   AT Video - Atualização"
echo "========================================"
echo

if ! command -v python3 >/dev/null 2>&1; then
  echo "Erro: python3 é necessário para verificar e migrar o config.json."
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
  echo "  Sem ffmpeg/ffprobe, a seleção de faixas de áudio, conversão e legendas embutidas não funcionarão."
  read -r -p "Deseja instalar o pacote ffmpeg (inclui ffprobe) agora? [s/N]: " INSTALL_FFMPEG
  if [[ "$INSTALL_FFMPEG" =~ ^[sSyY]$ ]]; then
    SUDO=""
    if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
      SUDO="sudo"
    fi
    if command -v apt-get >/dev/null 2>&1; then
      $SUDO apt-get update && $SUDO apt-get install -y --no-install-recommends ffmpeg
    elif command -v dnf >/dev/null 2>&1; then
      $SUDO dnf install -y ffmpeg
    elif command -v yum >/dev/null 2>&1; then
      $SUDO yum install -y ffmpeg
    elif command -v pacman >/dev/null 2>&1; then
      $SUDO pacman -Sy --noconfirm ffmpeg
    elif command -v apk >/dev/null 2>&1; then
      $SUDO apk add --no-cache ffmpeg
    else
      echo "Erro: gerenciador de pacotes não reconhecido. Instale 'ffmpeg' manualmente."
    fi

    if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
      echo "OK: ffmpeg e ffprobe instalados ($(ffmpeg -version 2>/dev/null | head -n 1))."
    else
      echo "Aviso: ffmpeg/ffprobe ainda não encontrados após a tentativa de instalação."
    fi
  else
    echo "  Instalação ignorada. Para instalar depois (Debian/Ubuntu): sudo apt update && sudo apt install -y ffmpeg"
  fi
  echo
else
  echo "OK: ffmpeg e ffprobe encontrados ($(ffmpeg -version 2>/dev/null | head -n 1))."
  echo
fi

DEFAULT_DIR="$SCRIPT_DIR"
if [ -d "/opt/at-video/backend" ] && [ -f "/opt/at-video/backend/config.json" ]; then
  DEFAULT_DIR="/opt/at-video"
fi

if [ -z "$INSTALL_DIR" ] && [ -n "${AT_VIDEO_LOCATION:-}" ]; then
  INSTALL_DIR="$AT_VIDEO_LOCATION"
fi

if [ -z "$INSTALL_DIR" ]; then
  read -r -p "Diretório da instalação atual [${DEFAULT_DIR}]: " INSTALL_DIR
  INSTALL_DIR="${INSTALL_DIR:-$DEFAULT_DIR}"
fi
INSTALL_DIR="${INSTALL_DIR/#\~/$HOME}"

BACKEND_DIR="${INSTALL_DIR}/backend"
FRONTEND_DIR="${INSTALL_DIR}/frontend"
CONFIG_PATH="${BACKEND_DIR}/config.json"

if [ ! -f "$CONFIG_PATH" ]; then
  echo "Erro: ${CONFIG_PATH} não encontrado. Use ./install.sh para uma instalação nova."
  exit 1
fi

if [ ! -f "${SCRIPT_DIR}/backend/streaming-server" ]; then
  echo "Erro: binário ${SCRIPT_DIR}/backend/streaming-server não encontrado no pacote."
  exit 1
fi

CFG_SUDO=""
if [ ! -r "$CONFIG_PATH" ] || [ ! -w "$CONFIG_PATH" ]; then
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
    echo "Aviso: sem permissão direta em ${CONFIG_PATH}; usando sudo para backup e migração."
    CFG_SUDO="sudo"
  fi
fi

TIMESTAMP="$(date +%Y%m%d%H%M%S)"
BACKUP_CONFIG="${CONFIG_PATH}.bak.${TIMESTAMP}"
$CFG_SUDO cp -p "$CONFIG_PATH" "$BACKUP_CONFIG"
echo "Backup do config.json salvo em ${BACKUP_CONFIG}"

echo
echo "--- Verificando perfil admin e discrepâncias no config.json ---"
PY_SCRIPT="$(mktemp)"
trap 'rm -f "$PY_SCRIPT"' EXIT
cat > "$PY_SCRIPT" <<'PY'
import getpass
import json
import os
import sys

config_path = sys.argv[1]

with open(config_path, "r", encoding="utf-8") as f:
    cfg = json.load(f)

changed = False
if "disable_video_transcode" not in cfg or not isinstance(cfg.get("disable_video_transcode"), bool):
    cfg["disable_video_transcode"] = False
    changed = True

users = cfg.get("users")
if not isinstance(users, list):
    users = []
    cfg["users"] = users
    changed = True

collections = [
    c.get("name", "").strip()
    for c in cfg.get("collections", [])
    if isinstance(c, dict) and c.get("name", "").strip()
]

# Normaliza papéis ausentes como viewer (depois o admin ajusta pela UI).
missing_role_users = []
for u in users:
    role = str(u.get("role", "")).strip().lower()
    if role not in ("admin", "viewer"):
        missing_role_users.append(u.get("username", "(sem nome)"))
        u["role"] = "viewer"
        changed = True
    elif u.get("role") != role:
        u["role"] = role
        changed = True

admins = [u for u in users if u.get("role") == "admin"]

if not admins:
    print("Nenhum usuário 'admin' encontrado no config.json.")
    if users:
        print("Usuários existentes:")
        for idx, u in enumerate(users, start=1):
            print(f"  {idx}) {u.get('username', '')}")
        print(f"  {len(users) + 1}) Criar um novo usuário admin")
        while True:
            raw = input(f"Escolha quem será o admin [1-{len(users) + 1}]: ").strip()
            if not raw.isdigit():
                continue
            choice = int(raw)
            if 1 <= choice <= len(users):
                admin_user = users[choice - 1]
                admin_user["role"] = "admin"
                changed = True
                admins = [admin_user]
                print(f"-> '{admin_user.get('username')}' promovido a admin.")
                break
            if choice == len(users) + 1:
                break

    if not admins:
        while True:
            username = input("Nome do novo usuário admin [admin]: ").strip() or "admin"
            if any(u.get("username") == username for u in users):
                print("Já existe um usuário com esse nome.")
                continue
            break
        while True:
            password = getpass.getpass("Senha do admin: ")
            if not password:
                print("A senha não pode ficar vazia.")
                continue
            confirm = getpass.getpass("Confirme a senha: ")
            if password != confirm:
                print("As senhas não coincidem.")
                continue
            break
        admin_user = {
            "username": username,
            "password": password,
            "role": "admin",
            "collections": collections,
        }
        users.append(admin_user)
        admins = [admin_user]
        changed = True
        print(f"-> Admin '{username}' criado.")

# Verifica campos obrigatórios no(s) admin(s)
for admin_user in admins:
    uname = str(admin_user.get("username", "")).strip()
    if not uname:
        while not uname:
            uname = input("Um usuário admin está sem nome. Informe o nome: ").strip()
        admin_user["username"] = uname
        changed = True

    if not admin_user.get("password"):
        print(f"Aviso: o admin '{uname}' está sem senha.")
        while True:
            pw = getpass.getpass(f"Nova senha para '{uname}': ")
            if not pw:
                continue
            pw2 = getpass.getpass("Confirme a senha: ")
            if pw != pw2:
                print("As senhas não coincidem.")
                continue
            admin_user["password"] = pw
            changed = True
            break

    if not isinstance(admin_user.get("collections"), list):
        admin_user["collections"] = collections
        changed = True

if missing_role_users:
    other_viewers = [
        name for name in missing_role_users
        if not any(a.get("username") == name for a in admins)
    ]
    if other_viewers:
        print(
            "Os seguintes usuários foram definidos como 'viewer' (ajuste depois no painel Admin se necessário): "
            + ", ".join(other_viewers)
        )

if changed:
    orig_stat = os.stat(config_path)
    tmp_path = config_path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.chmod(tmp_path, orig_stat.st_mode & 0o777)
    try:
        os.chown(tmp_path, orig_stat.st_uid, orig_stat.st_gid)
    except PermissionError:
        pass
    os.replace(tmp_path, config_path)
    print("config.json atualizado com sucesso.")
else:
    print("Nenhuma discrepância encontrada no config.json.")
PY
$CFG_SUDO python3 "$PY_SCRIPT" "$CONFIG_PATH"
rm -f "$PY_SCRIPT"

if [ -n "$CFG_SUDO" ]; then
  DIR_OWNER="$(stat -c '%u:%g' "$BACKEND_DIR" 2>/dev/null || true)"
  if [ -n "$DIR_OWNER" ]; then
    $CFG_SUDO chown "$DIR_OWNER" "$CONFIG_PATH" "$BACKUP_CONFIG" 2>/dev/null || true
    echo "Permissão de dono de ${CONFIG_PATH} restaurada para o dono da pasta (${DIR_OWNER})."
  fi
fi

echo
echo "--- Atualizando arquivos da aplicação ---"
if [ -f "${BACKEND_DIR}/streaming-server" ]; then
  cp -p "${BACKEND_DIR}/streaming-server" "${BACKEND_DIR}/streaming-server.prev"
fi
cp "${SCRIPT_DIR}/backend/streaming-server" "${BACKEND_DIR}/streaming-server.new"
chmod +x "${BACKEND_DIR}/streaming-server.new"
mv -f "${BACKEND_DIR}/streaming-server.new" "${BACKEND_DIR}/streaming-server"
echo "Binário atualizado (anterior salvo em streaming-server.prev)."

if [ -d "$FRONTEND_DIR" ]; then
  rm -rf "${INSTALL_DIR}/frontend.prev"
  cp -r "$FRONTEND_DIR" "${INSTALL_DIR}/frontend.prev"
fi
rm -rf "$FRONTEND_DIR"
cp -r "${SCRIPT_DIR}/frontend" "$FRONTEND_DIR"
echo "Frontend atualizado (anterior salvo em frontend.prev)."

if [ -f "${SCRIPT_DIR}/nginx/streaming.conf" ]; then
  mkdir -p "${INSTALL_DIR}/nginx"
  cp "${SCRIPT_DIR}/nginx/streaming.conf" "${INSTALL_DIR}/nginx/streaming.conf"
fi

DO_RESCAN=0
if [ "$FORCE_RESCAN" -eq 1 ]; then
  DO_RESCAN=1
elif [ "$REQUIRE_RESCAN" -eq 1 ]; then
  echo
  echo "Esta atualização recomenda/exige reescanear as coleções para evitar conflito com o cache antigo."
  DO_RESCAN=1
else
  echo
  read -r -p "Deseja reescanear as coleções agora (preservando metadados do TMDB)? [s/N]: " ANS_RESCAN
  if [[ "$ANS_RESCAN" =~ ^[sSyY]$ ]]; then
    DO_RESCAN=1
  fi
fi

if [ "$DO_RESCAN" -eq 1 ]; then
  echo "Executando reescan das coleções..."
  "${BACKEND_DIR}/streaming-server" -config "$CONFIG_PATH" -rescan
fi

echo
if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files at-video.service >/dev/null 2>&1 && [ -n "$(systemctl list-unit-files at-video.service --no-legend 2>/dev/null || true)" ]; then
  echo "Reiniciando serviço systemd at-video..."
  if [ "$(id -u)" -eq 0 ]; then
    systemctl restart at-video
  else
    sudo systemctl restart at-video
  fi
  systemctl --no-pager --lines=5 status at-video || true
else
  echo "Serviço systemd 'at-video' não detectado automaticamente."
  echo "Reinicie manualmente com:"
  echo "  cd \"${BACKEND_DIR}\" && ./streaming-server"
fi

echo
echo "========================================"
echo "   Atualização concluída!"
echo "========================================"
echo "Faça login como admin para ajustar papéis e coleções dos demais usuários no painel Admin."
