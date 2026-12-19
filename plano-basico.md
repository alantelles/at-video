# Plano de Implementação: Mini-Streaming Local (Go + Nginx + UI Netflix)

## Objetivo
Criar uma plataforma de streaming web local leve (estilo Netflix) com coleções planas de vídeos e controle de acesso por coleção/usuário, projetada para rodar em hardware legado (`x86_64` sem instruções AVX/SSE4.2) sem depender de transcodificação ou bancos de dados pesados.

---

## 1. Estrutura de Diretórios

```text
at-video/
├── backend/
│   ├── main.go              # Servidor API, autenticação, validação /_auth e fallback dev
│   ├── config.json          # Usuários, senhas, porta e coleções
│   └── go.mod
├── frontend/
│   ├── index.html           # Tela de login + Catálogo + Player modal
│   ├── style.css            # Tema escuro (#141414), carrosséis horizontais e cards
│   └── app.js               # Consumo da API, catálogo plano e tag <video>
├── media-teste/             # Diretório simulando o disco de mídia para testes locais
│   ├── filmes/
│   │   └── Filme Teste/
│   │       ├── video.mp4
│   │       └── cover.jpg
│   └── infantil/
│       └── Desenho Teste/
│           └── episodio.mp4
└── nginx/
    └── streaming.conf       # Configuração Nginx para produção (auth_request + sendfile)
```

---

## 2. Configuração de Usuários e Coleções (`backend/config.json`)

```json
{
  "media_root": "../media-teste",
  "frontend_root": "../frontend",
  "port": "8096",
  "secure_cookie": false,
  "users": [
    {
      "username": "admin",
      "password": "123",
      "collections": ["filmes", "series", "infantil"]
    },
    {
      "username": "kids",
      "password": "123",
      "collections": ["infantil"]
    }
  ]
}
```

> **Nota sobre senhas e cookies:** senhas em texto simples para começar (comparadas com `crypto/subtle.ConstantTimeCompare`). Como a entrada externa é HTTPS via Tailscale e o proxy encaminha HTTP para a porta `8096`, o cookie `session_token` usa `HttpOnly`, `Path=/`, `SameSite=Lax`, e `Secure` pode ser ativado via `secure_cookie` ou detectando `X-Forwarded-Proto: https` (sem quebrar testes em `http://localhost:8096`).

---

## 3. Especificação do Back-end (`backend/main.go`)

Utilizar **apenas a biblioteca padrão do Go** (`net/http`, `encoding/json`, `os`, `path`, `path/filepath`, `net/url`, `crypto/rand`, `crypto/subtle`, `encoding/hex`, `sync`, `strings`) para zero dependências externas.

### Formatos Suportados
- **Vídeos:** `.mp4`, `.m4v`, `.webm`, `.mkv`, `.mov`, `.avi`, `.ogv` (sem transcodificação; reprodução no navegador depende do suporte do browser ao codec do arquivo).
- **Imagens de capa:** `.jpg`, `.jpeg`, `.png`, `.webp` (priorizando `cover.*` e `poster.*` na mesma pasta do vídeo; se não houver, usa a primeira imagem encontrada na mesma pasta).

### Regras de Coleção Plana
- Cada coleção corresponde a uma pasta de primeiro nível dentro de `media_root` (ex: `filmes`, `series`, `infantil`).
- A varredura é recursiva dentro da pasta da coleção, mas **o retorno é plano**: subpastas **não** aparecem para o usuário; todo arquivo de vídeo encontrado vira um item diretamente na coleção.
- Nome de exibição (`title`): nome do arquivo sem extensão; caso o nome seja genérico (ex: `video`, `filme`, `movie`, `episodio`, `episode`, `main`), utiliza o nome da pasta pai.

### Endpoints Obrigatórios
1. **`POST /api/login`**
   - Recebe `{"username": "...", "password": "..."}`.
   - Valida contra `config.json` usando `subtle.ConstantTimeCompare`.
   - Gera token aleatório (32 bytes hex) em memória protegido por `sync.RWMutex` (`map[string]User`).
   - Define cookie `session_token` (`HttpOnly`, `Path=/`, `SameSite=Lax`, `Secure` quando `secure_cookie=true` ou `X-Forwarded-Proto: https`).
   - Retorna `{"username": "..."}`.
2. **`POST /api/logout`**
   - Remove o token da memória (com lock) e expira o cookie.
3. **`GET /api/catalog`**
   - Valida a sessão (retorna `401` se não autenticado).
   - Varre recursivamente **apenas** as pastas listadas em `user.Collections` dentro de `media_root`.
   - Retorna objeto JSON contendo:
     ```json
     {
       "username": "admin",
       "collections": [
         {
           "name": "filmes",
           "items": [
             {
               "title": "Filme Teste",
               "path": "/media/filmes/Filme%20Teste/video.mp4",
               "cover": "/media/filmes/Filme%20Teste/cover.jpg"
             }
           ]
         }
       ]
     }
     ```
   - `path` e `cover` são montados aplicando `url.PathEscape` **por segmento** (preservando as barras `/`).
4. **`GET /_auth` (Integração Nginx `auth_request`)**
   - Lê cookie `session_token` e cabeçalho `X-Original-URI`.
   - Remove eventual query string (`?`), faz `url.PathUnescape`, valida com `path.Clean` e bloqueia path traversal (`..`, barras duplicadas, prefixo fora de `/media/`).
   - Extrai o nome da coleção (primeiro segmento após `/media/`).
   - Verifica permissão:
     - Sem sessão -> `401 Unauthorized`
     - Sem permissão na coleção -> `403 Forbidden`
     - Autorizado -> `200 OK`
5. **Rotas de Desenvolvimento Local / Proxy Direto (Sem Nginx)**
   - `GET /`: serve os arquivos estáticos de `frontend_root`.
   - `GET /media/`: aplica a mesma validação de coleção de `/_auth`, garante via `filepath.Abs` que o arquivo resolvido está dentro de `media_root` e serve com `http.ServeFile` (suporte nativo a *HTTP Range Requests* para seek em vídeos).

---

## 4. Especificação do Front-end (`frontend/`)

- **Visual (`style.css`)**:
  - Fundo `#141414`, texto `#FFFFFF`, destaque `#E50914`.
  - Cabeçalho fixo com título do sistema, nome do usuário logado e botão "Sair".
  - Linhas horizontais (`display: flex; overflow-x: auto; gap: 16px;`) separadas por coleção.
  - Cards com proporção `2:3` (usando `cover` se disponível ou fallback com título estilizado).
- **Lógica (`app.js`)**:
  - Ao abrir, faz `GET /api/catalog`. Se retornar `401`, exibe o formulário de login.
  - Exibe cada coleção como um carrossel horizontal com todos os seus vídeos diretamente (sem navegação em subpastas).
  - Ao clicar em qualquer card, abre imediatamente o modal overlay centralizado com `<video controls autoplay preload="metadata">`.

---

## 5. Configuração Nginx para Produção (`nginx/streaming.conf`)

> Se o proxy Tailscale já encaminha direto para a porta `8096` do Go, este Nginx é opcional. Caso queira usar o Nginx para servir mídia com `sendfile`, suba o Go em outra porta (ex: `8080`) e aponte o Nginx para `listen 8096;` (abaixo).

```nginx
server {
    listen 8096;
    server_name _;

    root /var/www/streaming/frontend;
    index index.html;

    location = /_auth {
        internal;
        proxy_pass http://127.0.0.1:8080;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Original-URI $request_uri;
        proxy_set_header Cookie $http_cookie;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        proxy_set_header Cookie $http_cookie;
    }

    location /media/ {
        auth_request /_auth;
        alias /media/streaming/;

        sendfile on;
        tcp_nopush on;
        # Habilite apenas se o Nginx foi compilado com --with-threads:
        # aio threads;
    }
}
```

---

## 6. Checklist de Execução e Deploy

- [ ] **1. Setup inicial:** Criar estrutura de pastas na raiz de `at-video/` e inicializar módulo Go (`cd backend && go mod init streaming`).
- [ ] **2. Implementar Back-end:** Criar `config.json` e `main.go` com varredura recursiva plana, `sync.RWMutex`, proteção contra path traversal e suporte a múltiplos formatos de vídeo/imagem.
- [ ] **3. Implementar Front-end:** Criar `index.html`, `style.css` e `app.js` abrindo o player direto ao clicar no card.
- [ ] **4. Testar localmente:**
  - Colocar arquivos de vídeo de teste em `media-teste/filmes` e `media-teste/infantil`.
  - Rodar `go run main.go` e acessar `http://localhost:8096`.
  - Logar como `kids` e validar que `filmes` não aparece na UI e retorna `403` se acessado via URL direta.
- [ ] **5. Build Compatível com CPU Legada (Sem AVX/SSE4):**
  ```bash
  GOOS=linux GOARCH=amd64 GOAMD64=v1 go build -ldflags="-s -w" -o streaming-server main.go
  ```
