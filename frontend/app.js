const loginView = document.getElementById("login-view");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const currentUserEl = document.getElementById("current-user");
const enrichBtn = document.getElementById("enrich-btn");
const rescanBtn = document.getElementById("rescan-btn");
const logoutBtn = document.getElementById("logout-btn");
const collectionTabsEl = document.getElementById("collection-tabs");
const catalogEl = document.getElementById("catalog");

let currentCollections = [];
let activeCollectionName = "";
let selectedItem = null;
let selectedCollectionName = "";
let tmdbEnabled = false;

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
  detailView.classList.add("hidden");
  appView.classList.add("hidden");
  loginView.classList.remove("hidden");
  loginError.classList.add("hidden");
  collectionTabsEl.innerHTML = "";
  catalogEl.innerHTML = "";
  currentCollections = [];
  activeCollectionName = "";
  selectedItem = null;
}

function showApp(username) {
  currentUserEl.textContent = username || "";
  loginView.classList.add("hidden");
  detailView.classList.add("hidden");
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

  searchMetaBtn.classList.toggle("hidden", !tmdbEnabled);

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
  enrichBtn.classList.toggle("hidden", !tmdbEnabled);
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
    showApp(data.username);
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
