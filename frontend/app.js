const loginView = document.getElementById("login-view");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const currentUserEl = document.getElementById("current-user");
const enrichBtn = document.getElementById("enrich-btn");
const rescanBtn = document.getElementById("rescan-btn");
const adminBtn = document.getElementById("admin-btn");
const logoutBtn = document.getElementById("logout-btn");
const collectionTabsEl = document.getElementById("collection-tabs");
const catalogEl = document.getElementById("catalog");

const adminView = document.getElementById("admin-view");
const adminBackBtn = document.getElementById("admin-back-btn");
const adminFeedback = document.getElementById("admin-feedback");
const profileForm = document.getElementById("profile-form");
const profileUsernameInput = document.getElementById("profile-username");
const profilePasswordInput = document.getElementById("profile-password");
const adminNewUserBtn = document.getElementById("admin-new-user-btn");
const adminUsersList = document.getElementById("admin-users-list");
const userForm = document.getElementById("user-form");
const userFormTitle = document.getElementById("user-form-title");
const userFormUsername = document.getElementById("user-form-username");
const userFormPassword = document.getElementById("user-form-password");
const userFormRole = document.getElementById("user-form-role");
const userFormCollections = document.getElementById("user-form-collections");
const userFormCancelBtn = document.getElementById("user-form-cancel-btn");
const adminNewCollectionBtn = document.getElementById("admin-new-collection-btn");
const adminCollectionsList = document.getElementById("admin-collections-list");
const collectionForm = document.getElementById("collection-form");
const collectionFormTitle = document.getElementById("collection-form-title");
const collectionFormName = document.getElementById("collection-form-name");
const collectionFormPath = document.getElementById("collection-form-path");
const collectionFormCancelBtn = document.getElementById("collection-form-cancel-btn");

let currentUsername = "";
let currentRole = "viewer";
let currentCollections = [];
let activeCollectionName = "";
let selectedItem = null;
let selectedCollectionName = "";
let tmdbEnabled = false;
let adminCollections = [];
let adminCollectionDetails = [];
let adminUsers = [];
let editingUsername = null;
let editingCollectionName = null;

function isAdminUser() {
  return currentRole === "admin";
}

const detailView = document.getElementById("detail-view");
const detailBackdrop = document.getElementById("detail-backdrop");
const detailPoster = document.getElementById("detail-poster");
const detailCollection = document.getElementById("detail-collection");
const detailYear = document.getElementById("detail-year");
const detailRating = document.getElementById("detail-rating");
const detailTitle = document.getElementById("detail-title");
const detailOverview = document.getElementById("detail-overview");
const backBtn = document.getElementById("back-btn");
const playBtn = document.getElementById("play-btn");
const searchMetaBtn = document.getElementById("search-meta-btn");
const tmdbPanel = document.getElementById("tmdb-search-panel");
const tmdbSearchForm = document.getElementById("tmdb-search-form");
const tmdbQueryInput = document.getElementById("tmdb-query-input");
const tmdbYearInput = document.getElementById("tmdb-year-input");
const tmdbCloseBtn = document.getElementById("tmdb-close-btn");
const tmdbStatus = document.getElementById("tmdb-status");
const tmdbResults = document.getElementById("tmdb-results");

const playerModal = document.getElementById("player-modal");
const playerTitle = document.getElementById("player-title");
const videoPlayer = document.getElementById("video-player");
const playerError = document.getElementById("player-error");
const closePlayerBtn = document.getElementById("close-player");

function showLogin() {
  adminView.classList.add("hidden");
  detailView.classList.add("hidden");
  appView.classList.add("hidden");
  loginView.classList.remove("hidden");
  loginError.classList.add("hidden");
  collectionTabsEl.innerHTML = "";
  catalogEl.innerHTML = "";
  currentUsername = "";
  currentRole = "viewer";
  currentCollections = [];
  activeCollectionName = "";
  selectedItem = null;
  enrichBtn.classList.add("hidden");
  rescanBtn.classList.add("hidden");
  adminBtn.classList.add("hidden");
}

function showApp(username, role) {
  currentUsername = username || "";
  currentRole = role === "admin" ? "admin" : "viewer";
  currentUserEl.textContent = currentUsername;
  const admin = isAdminUser();
  rescanBtn.classList.toggle("hidden", !admin);
  adminBtn.classList.toggle("hidden", !admin);
  enrichBtn.classList.toggle("hidden", !(admin && tmdbEnabled));
  loginView.classList.add("hidden");
  detailView.classList.add("hidden");
  adminView.classList.add("hidden");
  appView.classList.remove("hidden");
}

function renderDetailContent(item, collectionName) {
  selectedItem = item;
  selectedCollectionName = collectionName || "";
  detailCollection.textContent = selectedCollectionName;
  detailTitle.textContent = item.title;
  detailPoster.innerHTML = "";

  if (item.year) {
    detailYear.textContent = item.year;
    detailYear.classList.remove("hidden");
  } else {
    detailYear.classList.add("hidden");
  }

  if (item.rating && item.rating > 0) {
    detailRating.textContent = `★ ${item.rating.toFixed(1)}`;
    detailRating.classList.remove("hidden");
  } else {
    detailRating.classList.add("hidden");
  }

  if (item.overview) {
    detailOverview.textContent = item.overview;
    detailOverview.classList.remove("hidden");
  } else {
    detailOverview.classList.add("hidden");
  }

  searchMetaBtn.classList.toggle("hidden", !(tmdbEnabled && isAdminUser()));

  const bgImage = item.backdrop || item.cover || "";
  if (bgImage) {
    detailBackdrop.classList.remove("no-cover");
    detailBackdrop.style.backgroundImage = `url("${bgImage}")`;
  } else {
    detailBackdrop.style.backgroundImage = "";
    detailBackdrop.classList.add("no-cover");
  }

  if (item.cover) {
    const img = document.createElement("img");
    img.src = item.cover;
    img.alt = item.title;
    img.addEventListener("error", () => {
      img.remove();
      const fallback = document.createElement("span");
      fallback.className = "detail-poster-fallback";
      fallback.textContent = item.title;
      detailPoster.appendChild(fallback);
    });
    detailPoster.appendChild(img);
  } else {
    const fallback = document.createElement("span");
    fallback.className = "detail-poster-fallback";
    fallback.textContent = item.title;
    detailPoster.appendChild(fallback);
  }
}

function openDetail(item, collectionName) {
  tmdbPanel.classList.add("hidden");
  tmdbResults.innerHTML = "";
  tmdbStatus.classList.add("hidden");
  renderDetailContent(item, collectionName);
  appView.classList.add("hidden");
  detailView.classList.remove("hidden");
  window.scrollTo({ top: 0 });
}

function closeDetail() {
  selectedItem = null;
  detailView.classList.add("hidden");
  appView.classList.remove("hidden");
}

function requestVideoFullscreen() {
  const el = videoPlayer;
  if (el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  } else if (el.webkitRequestFullscreen) {
    el.webkitRequestFullscreen();
  } else if (el.webkitEnterFullscreen) {
    el.webkitEnterFullscreen();
  }
}

function openPlayer(item) {
  playerTitle.textContent = item.title;
  playerError.classList.add("hidden");
  videoPlayer.src = item.path;
  playerModal.classList.remove("hidden");
  videoPlayer.play().catch(() => {
    // Autoplay pode ser bloqueado pelo navegador até interação adicional.
  });
  requestVideoFullscreen();
}

function closePlayer() {
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
  }
  playerModal.classList.add("hidden");
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  playerError.classList.add("hidden");
}

videoPlayer.addEventListener("error", () => {
  if (videoPlayer.getAttribute("src")) {
    playerError.classList.remove("hidden");
  }
});

async function runTMDBSearch(query, year, clean) {
  tmdbStatus.textContent = "Pesquisando no TMDB...";
  tmdbStatus.classList.remove("hidden");
  tmdbResults.innerHTML = "";

  const params = new URLSearchParams({ q: query });
  if (year) {
    params.set("year", year);
  }
  if (clean) {
    params.set("clean", "true");
  }

  try {
    const response = await fetch(`/api/metadata/search?${params.toString()}`, {
      credentials: "same-origin",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      tmdbStatus.textContent = data.error || "Erro ao buscar no TMDB.";
      return;
    }

    if (clean) {
      tmdbQueryInput.value = data.query || query;
      tmdbYearInput.value = data.year || "";
    }

    const list = Array.isArray(data.results) ? data.results : [];
    if (list.length === 0) {
      tmdbStatus.textContent = "Nenhum resultado encontrado.";
      return;
    }

    tmdbStatus.classList.add("hidden");
    for (const res of list) {
      const row = document.createElement("div");
      row.className = "tmdb-result-item";

      const info = document.createElement("div");
      info.className = "tmdb-result-info";

      const title = document.createElement("div");
      title.className = "tmdb-result-title";
      title.textContent = res.year ? `${res.title} (${res.year})` : res.title;
      info.appendChild(title);

      const subParts = [];
      if (res.original_title && res.original_title !== res.title) {
        subParts.push(res.original_title);
      }
      if (res.rating && res.rating > 0) {
        subParts.push(`★ ${res.rating.toFixed(1)}`);
      }
      if (subParts.length > 0) {
        const sub = document.createElement("div");
        sub.className = "tmdb-result-sub";
        sub.textContent = subParts.join(" • ");
        info.appendChild(sub);
      }

      if (res.overview) {
        const ov = document.createElement("div");
        ov.className = "tmdb-result-overview";
        ov.textContent = res.overview;
        info.appendChild(ov);
      }

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "btn-secondary";
      selectBtn.textContent = "Usar";
      selectBtn.addEventListener("click", async () => {
        if (!selectedItem) return;
        selectBtn.disabled = true;
        selectBtn.textContent = "Salvando...";
        try {
          const selResp = await fetch("/api/metadata/select", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              collection: selectedCollectionName,
              path: selectedItem.path,
              tmdb_id: res.id,
              title: res.title,
              year: res.year || "",
              overview: res.overview || "",
              rating: res.rating || 0,
              poster_path: res.poster_path || "",
              backdrop_path: res.backdrop_path || "",
            }),
          });
          if (selResp.ok) {
            const updated = await selResp.json();
            const col = currentCollections.find((c) => c.name === selectedCollectionName);
            if (col && Array.isArray(col.items)) {
              const idx = col.items.findIndex((it) => it.path === updated.path);
              if (idx >= 0) {
                col.items[idx] = updated;
              }
            }
            renderDetailContent(updated, selectedCollectionName);
            renderActiveCollection();
            tmdbPanel.classList.add("hidden");
          } else {
            const errData = await selResp.json().catch(() => ({}));
            tmdbStatus.textContent = errData.error || "Erro ao salvar metadados.";
            tmdbStatus.classList.remove("hidden");
          }
        } finally {
          selectBtn.disabled = false;
          selectBtn.textContent = "Usar";
        }
      });

      row.appendChild(info);
      row.appendChild(selectBtn);
      tmdbResults.appendChild(row);
    }
  } catch {
    tmdbStatus.textContent = "Erro de conexão ao consultar o TMDB.";
  }
}

searchMetaBtn.addEventListener("click", () => {
  if (!selectedItem) return;
  const opening = tmdbPanel.classList.contains("hidden");
  tmdbPanel.classList.toggle("hidden");
  if (opening) {
    tmdbQueryInput.value = selectedItem.title;
    tmdbYearInput.value = selectedItem.year || "";
    runTMDBSearch(selectedItem.title, "", true);
  }
});

tmdbCloseBtn.addEventListener("click", () => {
  tmdbPanel.classList.add("hidden");
});

tmdbSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const q = tmdbQueryInput.value.trim();
  const y = tmdbYearInput.value.trim();
  if (q) {
    runTMDBSearch(q, y, false);
  }
});

backBtn.addEventListener("click", closeDetail);
playBtn.addEventListener("click", () => {
  if (selectedItem) {
    openPlayer(selectedItem);
  }
});
closePlayerBtn.addEventListener("click", closePlayer);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!playerModal.classList.contains("hidden")) {
      closePlayer();
    } else if (!detailView.classList.contains("hidden")) {
      closeDetail();
    } else if (!adminView.classList.contains("hidden")) {
      closeAdmin();
    }
  }
});

function createCard(item, collectionName) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card";
  card.addEventListener("click", () => openDetail(item, collectionName));

  const poster = document.createElement("div");
  poster.className = "card-poster";

  if (item.cover) {
    const img = document.createElement("img");
    img.src = item.cover;
    img.alt = item.title;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.remove();
      const fallback = document.createElement("span");
      fallback.className = "card-fallback";
      fallback.textContent = item.title;
      poster.appendChild(fallback);
    });
    poster.appendChild(img);
  } else {
    const fallback = document.createElement("span");
    fallback.className = "card-fallback";
    fallback.textContent = item.title;
    poster.appendChild(fallback);
  }

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = item.title;

  card.appendChild(poster);
  card.appendChild(title);
  return card;
}

function renderActiveCollection() {
  catalogEl.innerHTML = "";
  const active = currentCollections.find((col) => col.name === activeCollectionName);
  if (!active) {
    return;
  }

  const items = Array.isArray(active.items) ? active.items : [];
  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Nenhum vídeo encontrado nesta coleção.";
    catalogEl.appendChild(empty);
    return;
  }

  const grid = document.createElement("div");
  grid.className = "movies-grid";
  for (const item of items) {
    grid.appendChild(createCard(item, active.name));
  }
  catalogEl.appendChild(grid);
}

function renderTabs() {
  collectionTabsEl.innerHTML = "";
  for (const col of currentCollections) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab-btn";
    if (col.name === activeCollectionName) {
      btn.classList.add("active");
    }

    const nameSpan = document.createElement("span");
    nameSpan.textContent = col.name;

    const countSpan = document.createElement("span");
    countSpan.className = "tab-count";
    const count = Array.isArray(col.items) ? col.items.length : 0;
    countSpan.textContent = `(${count})`;

    btn.appendChild(nameSpan);
    btn.appendChild(countSpan);

    btn.addEventListener("click", () => {
      activeCollectionName = col.name;
      renderTabs();
      renderActiveCollection();
    });

    collectionTabsEl.appendChild(btn);
  }
}

function renderCatalog(data) {
  tmdbEnabled = Boolean(data.tmdb_enabled);
  enrichBtn.classList.toggle("hidden", !(tmdbEnabled && isAdminUser()));
  currentCollections = Array.isArray(data.collections) ? data.collections : [];
  collectionTabsEl.innerHTML = "";
  catalogEl.innerHTML = "";

  if (currentCollections.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Nenhuma coleção disponível para este usuário.";
    catalogEl.appendChild(empty);
    return;
  }

  const stillExists = currentCollections.some((col) => col.name === activeCollectionName);
  if (!stillExists) {
    activeCollectionName = currentCollections[0].name;
  }

  renderTabs();
  renderActiveCollection();
}

async function loadCatalog() {
  try {
    const response = await fetch("/api/catalog", { credentials: "same-origin" });
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (!response.ok) {
      throw new Error("Falha ao carregar catálogo");
    }
    const data = await response.json();
    showApp(data.username, data.role);
    renderCatalog(data);
  } catch (err) {
    showLogin();
    loginError.textContent = err.message || "Erro ao conectar ao servidor.";
    loginError.classList.remove("hidden");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.classList.add("hidden");

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      loginError.textContent = errData.error || "Usuário ou senha inválidos.";
      loginError.classList.remove("hidden");
      return;
    }

    loginForm.reset();
    await loadCatalog();
  } catch {
    loginError.textContent = "Não foi possível conectar ao servidor.";
    loginError.classList.remove("hidden");
  }
});

enrichBtn.addEventListener("click", async () => {
  enrichBtn.disabled = true;
  const originalText = enrichBtn.textContent;
  enrichBtn.textContent = "Buscando...";
  try {
    const response = await fetch("/api/metadata/enrich", {
      method: "POST",
      credentials: "same-origin",
    });
    if (response.status === 401) {
      showLogin();
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      enrichBtn.textContent = `Ok (${data.matched || 0}/${data.checked || 0})`;
      await loadCatalog();
      setTimeout(() => {
        enrichBtn.textContent = originalText;
      }, 2500);
      return;
    }
    alert(data.error || "Erro ao buscar metadados no TMDB.");
  } finally {
    if (enrichBtn.textContent === "Buscando...") {
      enrichBtn.textContent = originalText;
    }
    enrichBtn.disabled = false;
  }
});

rescanBtn.addEventListener("click", async () => {
  rescanBtn.disabled = true;
  const originalText = rescanBtn.textContent;
  rescanBtn.textContent = "Atualizando...";
  try {
    const response = await fetch("/api/rescan", {
      method: "POST",
      credentials: "same-origin",
    });
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (response.ok) {
      await loadCatalog();
    }
  } finally {
    rescanBtn.textContent = originalText;
    rescanBtn.disabled = false;
  }
});

function setAdminFeedback(message, isError = false) {
  if (!message) {
    adminFeedback.textContent = "";
    adminFeedback.classList.add("hidden");
    return;
  }
  adminFeedback.textContent = message;
  adminFeedback.classList.toggle("is-error", isError);
  adminFeedback.classList.remove("hidden");
}

function renderCollectionCheckboxes(selectedCols) {
  userFormCollections.innerHTML = "";
  const selectedSet = new Set(Array.isArray(selectedCols) ? selectedCols : []);
  if (adminCollections.length === 0) {
    const empty = document.createElement("span");
    empty.className = "admin-hint";
    empty.textContent = "Nenhuma coleção cadastrada no config.json.";
    userFormCollections.appendChild(empty);
    return;
  }
  for (const colName of adminCollections) {
    const label = document.createElement("label");
    label.className = "admin-checkbox";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = colName;
    input.checked = selectedSet.has(colName);
    const span = document.createElement("span");
    span.textContent = colName;
    label.appendChild(input);
    label.appendChild(span);
    userFormCollections.appendChild(label);
  }
}

function openUserForm(user) {
  if (user) {
    editingUsername = user.username;
    userFormTitle.textContent = `Editar usuário: ${user.username}`;
    userFormUsername.value = user.username;
    userFormPassword.value = "";
    userFormPassword.required = false;
    userFormPassword.placeholder = "Deixe em branco para manter";
    userFormRole.value = user.role === "admin" ? "admin" : "viewer";
    renderCollectionCheckboxes(user.collections);
  } else {
    editingUsername = null;
    userFormTitle.textContent = "Novo usuário";
    userFormUsername.value = "";
    userFormPassword.value = "";
    userFormPassword.required = true;
    userFormPassword.placeholder = "Senha";
    userFormRole.value = "viewer";
    renderCollectionCheckboxes([]);
  }
  userForm.classList.remove("hidden");
}

function closeUserForm() {
  editingUsername = null;
  userForm.reset();
  userForm.classList.add("hidden");
}

function renderAdminUsers() {
  adminUsersList.innerHTML = "";
  for (const u of adminUsers) {
    const row = document.createElement("div");
    row.className = "admin-user-row";

    const info = document.createElement("div");
    info.className = "admin-user-info";

    const top = document.createElement("div");
    top.className = "admin-user-top";

    const name = document.createElement("strong");
    name.textContent = u.username + (u.username === currentUsername ? " (você)" : "");
    top.appendChild(name);

    const roleBadge = document.createElement("span");
    roleBadge.className = `role-badge role-${u.role === "admin" ? "admin" : "viewer"}`;
    roleBadge.textContent = u.role === "admin" ? "admin" : "viewer";
    top.appendChild(roleBadge);
    info.appendChild(top);

    const cols = document.createElement("div");
    cols.className = "admin-user-cols";
    const list = Array.isArray(u.collections) && u.collections.length > 0
      ? u.collections.join(", ")
      : "nenhuma coleção";
    cols.textContent = `Coleções: ${list}`;
    info.appendChild(cols);

    const actions = document.createElement("div");
    actions.className = "admin-user-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-secondary";
    editBtn.textContent = "Editar";
    editBtn.addEventListener("click", () => openUserForm(u));
    actions.appendChild(editBtn);

    if (u.username !== currentUsername) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-secondary btn-danger";
      delBtn.textContent = "Remover";
      delBtn.addEventListener("click", async () => {
        if (!confirm(`Remover o usuário "${u.username}"?`)) return;
        const resp = await fetch(`/api/admin/users/${encodeURIComponent(u.username)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          setAdminFeedback(data.error || "Erro ao remover usuário.", true);
          return;
        }
        setAdminFeedback(`Usuário "${u.username}" removido.`);
        await loadAdminUsers();
      });
      actions.appendChild(delBtn);
    }

    row.appendChild(info);
    row.appendChild(actions);
    adminUsersList.appendChild(row);
  }
}

async function loadAdminUsers() {
  const response = await fetch("/api/admin/users", { credentials: "same-origin" });
  if (response.status === 401) {
    showLogin();
    return false;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    setAdminFeedback(data.error || "Erro ao carregar usuários.", true);
    return false;
  }
  currentUsername = data.current_username || currentUsername;
  currentUserEl.textContent = currentUsername;
  profileUsernameInput.value = currentUsername;
  profilePasswordInput.value = "";
  adminCollections = Array.isArray(data.collections) ? data.collections : [];
  adminUsers = Array.isArray(data.users) ? data.users : [];
  renderAdminUsers();
  return true;
}

function openCollectionForm(col) {
  if (col) {
    editingCollectionName = col.name;
    collectionFormTitle.textContent = `Editar coleção: ${col.name}`;
    collectionFormName.value = col.name;
    collectionFormPath.value = col.path;
  } else {
    editingCollectionName = null;
    collectionFormTitle.textContent = "Nova coleção";
    collectionFormName.value = "";
    collectionFormPath.value = "";
  }
  collectionForm.classList.remove("hidden");
}

function closeCollectionForm() {
  editingCollectionName = null;
  collectionForm.reset();
  collectionForm.classList.add("hidden");
}

function renderAdminCollections() {
  adminCollectionsList.innerHTML = "";
  if (adminCollectionDetails.length === 0) {
    const empty = document.createElement("p");
    empty.className = "admin-hint";
    empty.textContent = "Nenhuma coleção cadastrada.";
    adminCollectionsList.appendChild(empty);
    return;
  }
  for (const c of adminCollectionDetails) {
    const row = document.createElement("div");
    row.className = "admin-user-row";

    const info = document.createElement("div");
    info.className = "admin-user-info";

    const top = document.createElement("div");
    top.className = "admin-user-top";

    const name = document.createElement("strong");
    name.textContent = c.name;
    top.appendChild(name);

    const countBadge = document.createElement("span");
    countBadge.className = "role-badge role-viewer";
    countBadge.textContent = `${c.items || 0} vídeo${c.items === 1 ? "" : "s"}`;
    top.appendChild(countBadge);

    if (!c.exists) {
      const warn = document.createElement("span");
      warn.className = "role-badge role-warn";
      warn.textContent = "pasta não encontrada";
      top.appendChild(warn);
    }

    info.appendChild(top);

    const pathEl = document.createElement("div");
    pathEl.className = "admin-user-cols";
    pathEl.textContent = c.path;
    info.appendChild(pathEl);

    const actions = document.createElement("div");
    actions.className = "admin-user-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-secondary";
    editBtn.textContent = "Editar";
    editBtn.addEventListener("click", () => openCollectionForm(c));
    actions.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-secondary btn-danger";
    delBtn.textContent = "Remover";
    delBtn.addEventListener("click", async () => {
      if (!confirm(`Remover a coleção "${c.name}" da configuração? (Os arquivos no disco não serão apagados.)`)) return;
      const resp = await fetch(`/api/admin/collections/${encodeURIComponent(c.name)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAdminFeedback(data.error || "Erro ao remover coleção.", true);
        return;
      }
      setAdminFeedback(`Coleção "${c.name}" removida.`);
      await Promise.all([loadAdminCollections(), loadAdminUsers()]);
    });
    actions.appendChild(delBtn);

    row.appendChild(info);
    row.appendChild(actions);
    adminCollectionsList.appendChild(row);
  }
}

async function loadAdminCollections() {
  const response = await fetch("/api/admin/collections", { credentials: "same-origin" });
  if (response.status === 401) {
    showLogin();
    return false;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    setAdminFeedback(data.error || "Erro ao carregar coleções.", true);
    return false;
  }
  adminCollectionDetails = Array.isArray(data.collections) ? data.collections : [];
  renderAdminCollections();
  return true;
}

async function openAdmin() {
  if (!isAdminUser()) return;
  setAdminFeedback("");
  closeUserForm();
  closeCollectionForm();
  appView.classList.add("hidden");
  detailView.classList.add("hidden");
  adminView.classList.remove("hidden");
  await Promise.all([loadAdminUsers(), loadAdminCollections()]);
}

async function closeAdmin() {
  closeUserForm();
  closeCollectionForm();
  adminView.classList.add("hidden");
  await loadCatalog();
}

adminBtn.addEventListener("click", openAdmin);
adminBackBtn.addEventListener("click", closeAdmin);
adminNewUserBtn.addEventListener("click", () => openUserForm(null));
userFormCancelBtn.addEventListener("click", closeUserForm);
adminNewCollectionBtn.addEventListener("click", () => openCollectionForm(null));
collectionFormCancelBtn.addEventListener("click", closeCollectionForm);

collectionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = collectionFormName.value.trim();
  const path = collectionFormPath.value.trim();
  if (!name || !path) {
    setAdminFeedback("Informe o nome e o caminho da coleção.", true);
    return;
  }

  const isEdit = editingCollectionName !== null;
  const url = isEdit
    ? `/api/admin/collections/${encodeURIComponent(editingCollectionName)}`
    : "/api/admin/collections";
  const method = isEdit ? "PUT" : "POST";

  const resp = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ name, path }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao salvar coleção.", true);
    return;
  }
  closeCollectionForm();
  const extra = data.exists === false ? " (aviso: pasta ainda não existe no disco)" : "";
  setAdminFeedback((isEdit ? "Coleção atualizada" : "Coleção criada") + extra + ".");
  await Promise.all([loadAdminCollections(), loadAdminUsers()]);
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const newUsername = profileUsernameInput.value.trim();
  const newPassword = profilePasswordInput.value;
  if (!newUsername) {
    setAdminFeedback("O nome de usuário não pode ficar vazio.", true);
    return;
  }
  const resp = await fetch(`/api/admin/users/${encodeURIComponent(currentUsername)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      username: newUsername,
      password: newPassword,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao atualizar perfil.", true);
    return;
  }
  currentUsername = data.username || newUsername;
  currentUserEl.textContent = currentUsername;
  profilePasswordInput.value = "";
  setAdminFeedback("Perfil atualizado com sucesso.");
  await loadAdminUsers();
});

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = userFormUsername.value.trim();
  const password = userFormPassword.value;
  const role = userFormRole.value;
  const collections = Array.from(
    userFormCollections.querySelectorAll("input[type=checkbox]:checked")
  ).map((el) => el.value);

  const isEdit = editingUsername !== null;
  const url = isEdit
    ? `/api/admin/users/${encodeURIComponent(editingUsername)}`
    : "/api/admin/users";
  const method = isEdit ? "PUT" : "POST";

  const resp = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ username, password, role, collections }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao salvar usuário.", true);
    return;
  }
  closeUserForm();
  setAdminFeedback(isEdit ? "Usuário atualizado." : "Usuário criado.");
  await loadAdminUsers();
});

logoutBtn.addEventListener("click", async () => {
  closePlayer();
  try {
    await fetch("/api/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } finally {
    showLogin();
  }
});

loadCatalog();
