const loginView = document.getElementById("login-view");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const currentUserEl = document.getElementById("current-user");
const rescanBtn = document.getElementById("rescan-btn");
const logoutBtn = document.getElementById("logout-btn");
const collectionTabsEl = document.getElementById("collection-tabs");
const catalogEl = document.getElementById("catalog");

let currentCollections = [];
let activeCollectionName = "";
let selectedItem = null;

const detailView = document.getElementById("detail-view");
const detailBackdrop = document.getElementById("detail-backdrop");
const detailPoster = document.getElementById("detail-poster");
const detailCollection = document.getElementById("detail-collection");
const detailTitle = document.getElementById("detail-title");
const backBtn = document.getElementById("back-btn");
const playBtn = document.getElementById("play-btn");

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

function openDetail(item, collectionName) {
  selectedItem = item;
  detailCollection.textContent = collectionName || "";
  detailTitle.textContent = item.title;
  detailPoster.innerHTML = "";

  if (item.cover) {
    detailBackdrop.classList.remove("no-cover");
    detailBackdrop.style.backgroundImage = `url("${item.cover}")`;

    const img = document.createElement("img");
    img.src = item.cover;
    img.alt = item.title;
    img.addEventListener("error", () => {
      img.remove();
      detailBackdrop.style.backgroundImage = "";
      detailBackdrop.classList.add("no-cover");
      const fallback = document.createElement("span");
      fallback.className = "detail-poster-fallback";
      fallback.textContent = item.title;
      detailPoster.appendChild(fallback);
    });
    detailPoster.appendChild(img);
  } else {
    detailBackdrop.style.backgroundImage = "";
    detailBackdrop.classList.add("no-cover");
    const fallback = document.createElement("span");
    fallback.className = "detail-poster-fallback";
    fallback.textContent = item.title;
    detailPoster.appendChild(fallback);
  }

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
