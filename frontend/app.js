const loginView = document.getElementById("login-view");
const profilesPicker = document.getElementById("profiles-picker");
const profilesGrid = document.getElementById("profiles-grid");
const profilesError = document.getElementById("profiles-error");
const showLoginFormBtn = document.getElementById("show-login-form-btn");
const loginCard = document.getElementById("login-card");
const loginSubtitle = document.getElementById("login-subtitle");
const backToProfilesBtn = document.getElementById("back-to-profiles-btn");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginUsernameInput = document.getElementById("username");
const loginPasswordInput = document.getElementById("password");
const loginError = document.getElementById("login-error");
const currentUserEl = document.getElementById("current-user");
const switchProfileBtn = document.getElementById("switch-profile-btn");
const enrichBtn = document.getElementById("enrich-btn");
const rescanBtn = document.getElementById("rescan-btn");
const adminBtn = document.getElementById("admin-btn");
const logoutBtn = document.getElementById("logout-btn");
const collectionTabsEl = document.getElementById("collection-tabs");
const catalogSearchInput = document.getElementById("catalog-search-input");
const catalogSearchClear = document.getElementById("catalog-search-clear");
const letterIndexEl = document.getElementById("letter-index");
const catalogEl = document.getElementById("catalog");

const adminView = document.getElementById("admin-view");
const adminBackBtn = document.getElementById("admin-back-btn");
const adminFeedback = document.getElementById("admin-feedback");
const profileForm = document.getElementById("profile-form");
const profileUsernameInput = document.getElementById("profile-username");
const profilePasswordInput = document.getElementById("profile-password");
const profileThemeSelect = document.getElementById("profile-theme");
const themeSelect = document.getElementById("theme-select");
const adminNewUserBtn = document.getElementById("admin-new-user-btn");
const adminUsersList = document.getElementById("admin-users-list");
const userForm = document.getElementById("user-form");
const userFormTitle = document.getElementById("user-form-title");
const userFormUsername = document.getElementById("user-form-username");
const userFormPassword = document.getElementById("user-form-password");
const userFormRole = document.getElementById("user-form-role");
const userFormTheme = document.getElementById("user-form-theme");
const userFormShowInProfiles = document.getElementById("user-form-show-in-profiles");
const userFormProfileHint = document.getElementById("user-form-profile-hint");
const userFormCollections = document.getElementById("user-form-collections");
const userFormCancelBtn = document.getElementById("user-form-cancel-btn");
const adminNewCollectionBtn = document.getElementById("admin-new-collection-btn");
const adminCollectionsList = document.getElementById("admin-collections-list");
const collectionForm = document.getElementById("collection-form");
const collectionFormTitle = document.getElementById("collection-form-title");
const collectionFormName = document.getElementById("collection-form-name");
const collectionFormPath = document.getElementById("collection-form-path");
const collectionFormCancelBtn = document.getElementById("collection-form-cancel-btn");
const settingsForm = document.getElementById("settings-form");
const disableVideoTranscodeCheckbox = document.getElementById("disable-video-transcode-checkbox");

let currentUsername = "";
let currentRole = "viewer";
let currentTheme = "dark";

const THEME_LABELS = {
  dark: "Preto",
  light: "Claro",
  blue: "Azul",
  green: "Verde",
  "dark-blue": "Azul-escuro",
  "light-blue": "Azul-claro",
  "gold-copper": "Dourado-cobre",
};

function normalizeTheme(theme) {
  const key = String(theme || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(THEME_LABELS, key) ? key : "dark";
}

function applyTheme(theme) {
  const normalized = normalizeTheme(theme);
  currentTheme = normalized;
  document.documentElement.setAttribute("data-theme", normalized);
  if (themeSelect && themeSelect.value !== normalized) {
    themeSelect.value = normalized;
  }
  if (profileThemeSelect && profileThemeSelect.value !== normalized) {
    profileThemeSelect.value = normalized;
  }
}
let currentCollections = [];
let activeCollectionName = "";
let activeLetter = "A";
let catalogSearchQuery = "";
let selectedItem = null;
let selectedCollectionName = "";
let tmdbEnabled = false;
let adminCollections = [];
let adminCollectionDetails = [];
let adminUsers = [];
let availableProfiles = [];
let userStates = {};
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
const restartBtn = document.getElementById("restart-btn");
const likeBtn = document.getElementById("like-btn");
const watchedBtn = document.getElementById("watched-btn");
const copyDetailLinkBtn = document.getElementById("copy-detail-link-btn");
const convertMediaBtn = document.getElementById("convert-media-btn");
const deleteBackupBtn = document.getElementById("delete-backup-btn");
const detailConvertStatus = document.getElementById("detail-convert-status");
const detailConvertProgress = document.getElementById("detail-convert-progress");
const detailConvertProgressBar = document.getElementById("detail-convert-progress-bar");
const detailConvertProgressText = document.getElementById("detail-convert-progress-text");
const searchMetaBtn = document.getElementById("search-meta-btn");

let conversionPollTimer = null;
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
const playerErrorMsg = document.getElementById("player-error-msg");
const playerAdminHint = document.getElementById("player-admin-hint");
const playerFfmpegCmd = document.getElementById("player-ffmpeg-cmd");
const copyFfmpegBtn = document.getElementById("copy-ffmpeg-btn");
const playerBackBtn = document.getElementById("player-back-btn");
const closePlayerBtn = document.getElementById("close-player");
const audioTrackWrap = document.getElementById("audio-track-wrap");
const audioTrackSelect = document.getElementById("audio-track-select");
const subtitleTrackWrap = document.getElementById("subtitle-track-wrap");
const subtitleTrackSelect = document.getElementById("subtitle-track-select");
const subtitleOffsetWrap = document.getElementById("subtitle-offset-wrap");
const subtitleOffsetMinus = document.getElementById("subtitle-offset-minus");
const subtitleOffsetPlus = document.getElementById("subtitle-offset-plus");
const subtitleOffsetValue = document.getElementById("subtitle-offset-value");
const subtitleStatus = document.getElementById("subtitle-status");
const copyPlayerLinkBtn = document.getElementById("copy-player-link-btn");
const streamSeekBar = document.getElementById("stream-seek-bar");
const streamSeekRange = document.getElementById("stream-seek-range");
const streamTimeCurrent = document.getElementById("stream-time-current");
const streamTimeDuration = document.getElementById("stream-time-duration");
const playerPlayToggle = document.getElementById("player-play-toggle");
const playerBack10 = document.getElementById("player-back-10");
const playerFwd10 = document.getElementById("player-fwd-10");
const playerMuteToggle = document.getElementById("player-mute-toggle");
const playerVolumeRange = document.getElementById("player-volume-range");
const playerFullscreenBtn = document.getElementById("player-fullscreen-btn");

let currentPlayerItem = null;
let currentAudioTracks = [];
let currentSubtitleTracks = [];
let currentVideoCodec = "";
let currentMediaDuration = 0;
let disableVideoTranscode = false;
let currentAudioValue = "default"; // "default" ou string do índice ("0", "1", ...)
let currentSubtitleId = "";
let currentSubtitleDelay = 0; // segundos (+ atrasa legenda, - adianta legenda)
let currentSubtitleRawVtt = "";
let currentStreamOffset = 0;
let isSeekingStream = false;
let currentTrackObjectUrl = null;
let currentVideoMode = "direct"; // "direct" | "stream"
let tracksRequestSeq = 0;
let playerIdleTimer = null;
let isHoveringPlayerControls = false;

function clearPlayerIdleTimer() {
  if (playerIdleTimer) {
    clearTimeout(playerIdleTimer);
    playerIdleTimer = null;
  }
}

function hidePlayerControlsNow() {
  clearPlayerIdleTimer();
  isHoveringPlayerControls = false;
  playerModal.classList.add("controls-idle");
}

function showPlayerControls() {
  playerModal.classList.remove("controls-idle");
  clearPlayerIdleTimer();
  if (playerModal.classList.contains("hidden")) return;
  if (videoPlayer.paused || isHoveringPlayerControls) return;
  playerIdleTimer = setTimeout(() => {
    if (!videoPlayer.paused && !isHoveringPlayerControls && !playerModal.classList.contains("hidden")) {
      playerModal.classList.add("controls-idle");
    }
  }, 3000);
}

playerModal.addEventListener("pointermove", (event) => {
  if (event.pointerType === "mouse") {
    showPlayerControls();
  }
});
playerModal.addEventListener("pointerdown", showPlayerControls, { passive: true });
playerModal.addEventListener("keydown", showPlayerControls);

const playerTopbarEl = playerModal.querySelector(".player-topbar");
[playerTopbarEl, streamSeekBar].forEach((el) => {
  if (!el) return;
  el.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    isHoveringPlayerControls = true;
    showPlayerControls();
  });
  el.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    isHoveringPlayerControls = false;
    showPlayerControls();
  });
});

async function fetchProfiles() {
  try {
    const resp = await fetch("/api/profiles", { credentials: "same-origin" });
    if (!resp.ok) {
      availableProfiles = [];
      return [];
    }
    const data = await resp.json().catch(() => ({}));
    availableProfiles = Array.isArray(data.profiles) ? data.profiles : [];
    return availableProfiles;
  } catch {
    availableProfiles = [];
    return [];
  }
}

function showLoginFormPanel(prefillUsername = "") {
  profilesPicker.classList.add("hidden");
  loginCard.classList.remove("hidden");
  loginError.classList.add("hidden");
  profilesError.classList.add("hidden");
  backToProfilesBtn.classList.toggle("hidden", availableProfiles.length === 0);

  if (prefillUsername) {
    loginUsernameInput.value = prefillUsername;
    loginPasswordInput.value = "";
    loginSubtitle.textContent = `Digite a senha para entrar como "${prefillUsername}".`;
    loginSubtitle.classList.remove("hidden");
    setTimeout(() => loginPasswordInput.focus(), 0);
  } else {
    loginSubtitle.textContent = "";
    loginSubtitle.classList.add("hidden");
    loginForm.reset();
    setTimeout(() => loginUsernameInput.focus(), 0);
  }
}

function renderProfilesPicker(profiles) {
  profilesGrid.innerHTML = "";
  profilesError.classList.add("hidden");

  profiles.forEach((profile, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "profile-card";

    const avatar = document.createElement("div");
    avatar.className = `profile-avatar profile-color-${index % 6}`;
    avatar.textContent = (profile.username || "?").charAt(0).toUpperCase();

    const name = document.createElement("span");
    name.className = "profile-name";
    name.textContent = profile.username;

    btn.appendChild(avatar);
    btn.appendChild(name);

    if (profile.has_session) {
      const badge = document.createElement("span");
      badge.className = "profile-session-badge";
      badge.textContent = "Sessão ativa";
      btn.appendChild(badge);
    }

    btn.addEventListener("click", async () => {
      profilesError.classList.add("hidden");
      if (!profile.has_session) {
        showLoginFormPanel(profile.username);
        return;
      }
      btn.disabled = true;
      try {
        const resp = await fetch("/api/profiles/select", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ username: profile.username }),
        });
        if (resp.ok) {
          await loadCatalog({ applyRoute: true });
          return;
        }
        if (resp.status === 401) {
          profile.has_session = false;
          showLoginFormPanel(profile.username);
          return;
        }
        const errData = await resp.json().catch(() => ({}));
        profilesError.textContent = errData.error || "Não foi possível entrar neste perfil.";
        profilesError.classList.remove("hidden");
      } catch {
        profilesError.textContent = "Não foi possível conectar ao servidor.";
        profilesError.classList.remove("hidden");
      } finally {
        btn.disabled = false;
      }
    });

    profilesGrid.appendChild(btn);
  });

  loginCard.classList.add("hidden");
  profilesPicker.classList.remove("hidden");
}

function updateSwitchProfileVisibility() {
  const show = !isAdminUser() && availableProfiles.length > 0;
  switchProfileBtn.classList.toggle("hidden", !show);
}

async function showLogin(forceProfiles = false) {
  stopConversionPolling();
  adminView.classList.add("hidden");
  detailView.classList.add("hidden");
  appView.classList.add("hidden");
  loginView.classList.remove("hidden");
  loginError.classList.add("hidden");
  profilesError.classList.add("hidden");
  collectionTabsEl.innerHTML = "";
  letterIndexEl.innerHTML = "";
  catalogEl.innerHTML = "";
  catalogSearchInput.value = "";
  catalogSearchClear.classList.add("hidden");
  currentUsername = "";
  currentRole = "viewer";
  applyTheme("dark");
  currentCollections = [];
  userStates = {};
  activeCollectionName = "";
  activeLetter = "A";
  catalogSearchQuery = "";
  selectedItem = null;
  switchProfileBtn.classList.add("hidden");
  enrichBtn.classList.add("hidden");
  rescanBtn.classList.add("hidden");
  adminBtn.classList.add("hidden");

  const profiles = await fetchProfiles();
  if (profiles.length > 0 || forceProfiles) {
    renderProfilesPicker(profiles);
  } else {
    showLoginFormPanel("");
  }
}

function showApp(username, role, theme) {
  currentUsername = username || "";
  currentRole = role === "admin" ? "admin" : "viewer";
  applyTheme(theme);
  currentUserEl.textContent = currentUsername;
  const admin = isAdminUser();
  rescanBtn.classList.toggle("hidden", !admin);
  adminBtn.classList.toggle("hidden", !admin);
  enrichBtn.classList.toggle("hidden", !(admin && tmdbEnabled));
  updateSwitchProfileVisibility();
  loginView.classList.add("hidden");
  detailView.classList.add("hidden");
  adminView.classList.add("hidden");
  appView.classList.remove("hidden");
}

function formatETA(seconds) {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (!s) return "";
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `~${h}h ${m}m restantes`;
  }
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `~${m}m ${sec}s restantes`;
  }
  return `~${s}s restantes`;
}

function formatProgressBadgeText(item) {
  const p = item.conversion_progress;
  if (!p) return "Convertendo...";
  if (p.phase === "queued") return "Na fila";
  if (p.phase === "subtitles") return "Legendas...";
  if (p.phase === "validating") return "Validando...";
  if (typeof p.percent === "number" && p.percent > 0) {
    return `Conv. ${Math.round(p.percent)}%`;
  }
  return "Convertendo...";
}

function formatProgressDetailText(p) {
  if (!p) return "Iniciando conversão...";
  if (p.phase === "queued") return "Na fila (aguardando conversão anterior terminar)";
  if (p.phase === "subtitles") return "Extraindo legendas embutidas...";
  if (p.phase === "validating") return "Validando arquivo convertido...";
  const parts = [];
  if (typeof p.percent === "number") {
    parts.push(`${p.percent.toFixed(1)}%`);
  }
  if (p.speed) {
    parts.push(p.speed);
  }
  const eta = formatETA(p.eta_seconds);
  if (eta) {
    parts.push(eta);
  }
  return parts.join(" • ") || "Convertendo...";
}

function hasRunningConversions() {
  for (const col of currentCollections) {
    if (!Array.isArray(col.items)) continue;
    if (col.items.some((it) => it.conversion_status === "running")) {
      return true;
    }
  }
  return false;
}

function stopConversionPolling() {
  if (conversionPollTimer) {
    clearInterval(conversionPollTimer);
    conversionPollTimer = null;
  }
}

async function pollConversionProgress() {
  if (!isAdminUser() || !hasRunningConversions()) {
    stopConversionPolling();
    return;
  }
  try {
    const resp = await fetch("/api/admin/media/progress", { credentials: "same-origin" });
    if (resp.status === 401) {
      stopConversionPolling();
      showLogin();
      return;
    }
    if (!resp.ok) return;
    const data = await resp.json().catch(() => ({}));
    const progMap = data.progress || {};

    let finishedAny = false;
    for (const col of currentCollections) {
      if (!Array.isArray(col.items)) continue;
      for (const it of col.items) {
        if (it.conversion_status === "running") {
          if (progMap[it.path]) {
            it.conversion_progress = progMap[it.path];
          } else {
            finishedAny = true;
          }
        }
      }
    }

    if (finishedAny) {
      await loadCatalog();
      if (selectedItem) {
        const col = currentCollections.find((c) => c.name === selectedCollectionName);
        if (col && Array.isArray(col.items)) {
          const updated = col.items.find((it) => it.title === selectedItem.title || it.path === selectedItem.path);
          if (updated) {
            renderDetailContent(updated, selectedCollectionName);
          }
        }
      }
      return;
    }

    renderActiveCollection();
    if (selectedItem && selectedItem.conversion_status === "running") {
      updateDetailConversionUI(selectedItem);
    }
  } catch {
    // Tenta novamente no próximo ciclo.
  }
}

function ensureConversionPolling() {
  if (!isAdminUser() || !hasRunningConversions()) {
    stopConversionPolling();
    return;
  }
  if (!conversionPollTimer) {
    conversionPollTimer = setInterval(pollConversionProgress, 3000);
  }
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n || n <= 0) return "";
  if (n >= 1024 * 1024 * 1024) {
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (n >= 1024 * 1024) {
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.ceil(n / 1024)} KB`;
}

function updateDetailConversionUI(item) {
  const admin = isAdminUser();
  detailConvertStatus.classList.add("hidden");
  detailConvertStatus.classList.remove("is-error", "is-ok");
  detailConvertProgress.classList.add("hidden");
  detailConvertProgressBar.style.width = "0%";
  detailConvertProgressText.textContent = "";
  convertMediaBtn.classList.add("hidden");
  deleteBackupBtn.classList.add("hidden");
  convertMediaBtn.disabled = false;
  convertMediaBtn.textContent = "Converter para MP4";

  if (!admin || !item) {
    return;
  }

  if (item.conversion_status === "running") {
    const p = item.conversion_progress;
    convertMediaBtn.classList.remove("hidden");
    convertMediaBtn.disabled = true;
    convertMediaBtn.textContent = p && p.phase === "queued" ? "Na fila..." : "Convertendo...";
    detailConvertStatus.textContent =
      "Conversão em andamento em segundo plano. Você pode sair e voltar mais tarde para conferir.";
    detailConvertStatus.classList.remove("hidden");
    const pct = p && typeof p.percent === "number" ? Math.max(0, Math.min(100, p.percent)) : 0;
    detailConvertProgressBar.style.width = `${pct}%`;
    detailConvertProgressText.textContent = formatProgressDetailText(p);
    detailConvertProgress.classList.remove("hidden");
    return;
  }

  if (item.backup_path) {
    const sizeText = formatBytes(item.backup_size);
    deleteBackupBtn.textContent = sizeText ? `Apagar original (${sizeText})` : "Apagar original";
    deleteBackupBtn.classList.remove("hidden");
    detailConvertStatus.textContent =
      "Vídeo convertido para MP4 (H.264/AAC). O arquivo original está salvo em backup.";
    detailConvertStatus.classList.add("is-ok");
    detailConvertStatus.classList.remove("hidden");
    return;
  }

  if (item.conversion_status === "failed") {
    convertMediaBtn.classList.remove("hidden");
    convertMediaBtn.textContent = "Tentar converter novamente";
    detailConvertStatus.textContent = `Falha na conversão anterior: ${item.conversion_error || "erro desconhecido"}`;
    detailConvertStatus.classList.add("is-error");
    detailConvertStatus.classList.remove("hidden");
    return;
  }

  if (item.incompatible) {
    convertMediaBtn.classList.remove("hidden");
    const codecInfo = item.video_codec ? ` (${item.video_codec.toUpperCase()})` : "";
    detailConvertStatus.textContent = `Este vídeo pode não reproduzir diretamente no navegador${codecInfo}.`;
    detailConvertStatus.classList.remove("hidden");
  }
}

const RESUME_END_THRESHOLD_SECONDS = 180; // 3 minutos
let progressSaveTimer = null;
let lastProgressSaveAt = 0;

function getUserState(path) {
  if (!path) return null;
  return userStates[path] || null;
}

function canResumeState(state) {
  if (!state) return false;
  const pos = Number(state.position || 0);
  const dur = Number(state.duration || 0);
  return pos > 0 && dur > 0 && (dur - pos) > RESUME_END_THRESHOLD_SECONDS;
}

function formatResumeClock(totalSec) {
  return formatClockTime(totalSec);
}

async function updateUserState(payload, { keepalive = false } = {}) {
  if (!payload || !payload.path) return null;
  try {
    const resp = await fetch("/api/user/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive,
      body: JSON.stringify(payload),
    });
    if (!resp.ok) return null;
    const st = await resp.json().catch(() => null);
    if (st) {
      if (Number(st.position || 0) === 0 && !st.watched && !st.liked) {
        delete userStates[payload.path];
      } else {
        userStates[payload.path] = st;
      }
      return st;
    }
  } catch {
    // Falha silenciosa ao persistir estado.
  }
  return null;
}

function updateDetailUserStateUI(item) {
  if (!item) return;
  const st = getUserState(item.path);
  const resumable = canResumeState(st);

  if (resumable) {
    playBtn.textContent = `▶ Continuar de ${formatResumeClock(st.position)}`;
    restartBtn.classList.remove("hidden");
  } else {
    playBtn.textContent = "▶ Assistir";
    restartBtn.classList.add("hidden");
  }

  const liked = Boolean(st && st.liked);
  likeBtn.setAttribute("aria-pressed", liked ? "true" : "false");
  likeBtn.textContent = liked ? "♥ Gostei" : "♡ Gostei";
  likeBtn.classList.toggle("is-active", liked);
  likeBtn.classList.toggle("is-liked", liked);

  const watched = Boolean(st && st.watched);
  watchedBtn.setAttribute("aria-pressed", watched ? "true" : "false");
  watchedBtn.textContent = watched ? "✓ Assistido" : "Marcar assistido";
  watchedBtn.classList.toggle("is-active", watched);
  watchedBtn.classList.toggle("is-watched", watched);
}

function saveCurrentPlaybackProgress({ force = false, keepalive = false, finished = false } = {}) {
  if (!currentPlayerItem) return;
  const dur = getEffectiveDuration();
  if (!dur || !Number.isFinite(dur) || dur <= 0) return;
  const cur = finished ? dur : Math.min(dur, getEffectiveCurrentTime());
  const nearEnd = (dur - cur) <= RESUME_END_THRESHOLD_SECONDS;

  if (!finished && !nearEnd && cur < 5) {
    return;
  }

  const now = Date.now();
  if (!force && now - lastProgressSaveAt < 10000) {
    return;
  }
  lastProgressSaveAt = now;

  // Atualiza cache local imediatamente para refletir ao fechar o player
  const existing = userStates[currentPlayerItem.path] || {};
  if (finished || nearEnd) {
    userStates[currentPlayerItem.path] = {
      ...existing,
      position: 0,
      duration: dur,
      watched: true,
    };
  } else {
    userStates[currentPlayerItem.path] = {
      ...existing,
      position: cur,
      duration: dur,
    };
  }

  updateUserState(
    {
      path: currentPlayerItem.path,
      position: cur,
      duration: dur,
    },
    { keepalive }
  );
  if (!finished && !keepalive) {
    replacePlayerTimeInUrl(cur);
  }
}

function stopProgressSaveTimer() {
  if (progressSaveTimer) {
    clearInterval(progressSaveTimer);
    progressSaveTimer = null;
  }
}

function startProgressSaveTimer() {
  stopProgressSaveTimer();
  progressSaveTimer = setInterval(() => {
    if (currentPlayerItem && !videoPlayer.paused) {
      saveCurrentPlaybackProgress({ force: true });
    }
  }, 10000);
}

function renderDetailContent(item, collectionName) {
  selectedItem = item;
  selectedCollectionName = collectionName || "";
  detailCollection.textContent = selectedCollectionName;
  detailTitle.textContent = item.title;
  detailPoster.innerHTML = "";

  const detailMetaParts = [];
  if (item.year) detailMetaParts.push(String(item.year));
  const detailUserSt = getUserState(item.path);
  const detailDurSec = Number(item.duration || (detailUserSt && detailUserSt.duration) || 0);
  if (detailDurSec > 0) detailMetaParts.push(formatMovieDuration(detailDurSec));
  if (detailMetaParts.length > 0) {
    detailYear.textContent = detailMetaParts.join(" · ");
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
  updateDetailUserStateUI(item);
  updateDetailConversionUI(item);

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

function openDetail(item, collectionName, { historyMode = "push" } = {}) {
  tmdbPanel.classList.add("hidden");
  tmdbResults.innerHTML = "";
  tmdbStatus.classList.add("hidden");
  renderDetailContent(item, collectionName);
  adminView.classList.add("hidden");
  appView.classList.add("hidden");
  detailView.classList.remove("hidden");
  window.scrollTo({ top: 0 });
  if (historyMode !== "none") {
    syncUrl(getDetailUrl(item, collectionName), historyMode, {
      atVideo: true,
      view: "detail",
      from: historyMode === "push" ? "catalog" : null,
    });
  }
}

function closeDetail({ historyMode = "smart" } = {}) {
  if (historyMode === "smart" && window.history.state && window.history.state.from === "catalog") {
    window.history.back();
    return;
  }
  selectedItem = null;
  detailView.classList.add("hidden");
  appView.classList.remove("hidden");
  if (historyMode !== "none") {
    syncUrl(getCatalogUrl(), historyMode === "smart" ? "replace" : historyMode, {
      atVideo: true,
      view: "catalog",
    });
  }
}

function lockLandscapeIfSupported() {
  if (screen.orientation && typeof screen.orientation.lock === "function") {
    screen.orientation.lock("landscape").catch(() => {});
  }
}

function unlockOrientationIfSupported() {
  if (screen.orientation && typeof screen.orientation.unlock === "function") {
    try {
      screen.orientation.unlock();
    } catch {
      // Ignora em navegadores que não permitem unlock.
    }
  }
}

function requestVideoFullscreen() {
  const el = playerModal;
  if (el.requestFullscreen) {
    el.requestFullscreen()
      .then(() => lockLandscapeIfSupported())
      .catch(() => {});
  } else if (el.webkitRequestFullscreen) {
    el.webkitRequestFullscreen();
    lockLandscapeIfSupported();
  } else if (videoPlayer.webkitEnterFullscreen) {
    videoPlayer.webkitEnterFullscreen();
  }
}

function clearVideoSubtitleTracks() {
  const existing = videoPlayer.querySelectorAll("track");
  existing.forEach((tr) => tr.remove());
  if (currentTrackObjectUrl) {
    URL.revokeObjectURL(currentTrackObjectUrl);
    currentTrackObjectUrl = null;
  }
}

function formatClockTime(totalSec) {
  const secTotal = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(secTotal / 3600);
  const m = Math.floor((secTotal % 3600) / 60);
  const s = secTotal % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getEffectiveDuration() {
  if (currentMediaDuration > 0 && Number.isFinite(currentMediaDuration)) {
    return currentMediaDuration;
  }
  if (videoPlayer.duration && Number.isFinite(videoPlayer.duration)) {
    return videoPlayer.duration;
  }
  return 0;
}

function getEffectiveCurrentTime() {
  return (currentVideoMode === "stream" ? currentStreamOffset : 0) + (videoPlayer.currentTime || 0);
}

function syncPlayerControlState() {
  playerPlayToggle.textContent = videoPlayer.paused ? "▶" : "❚❚";
  playerMuteToggle.textContent = videoPlayer.muted || videoPlayer.volume === 0 ? "🔇" : "🔊";
  playerVolumeRange.value = String(videoPlayer.muted ? 0 : videoPlayer.volume);
}

function updateStreamSeekBarVisibility() {
  const dur = getEffectiveDuration();
  streamSeekRange.max = String(dur > 0 ? Math.floor(dur) : 100);
  streamTimeDuration.textContent = formatClockTime(dur);
  if (!isSeekingStream) {
    const cur = dur > 0 ? Math.min(dur, getEffectiveCurrentTime()) : getEffectiveCurrentTime();
    streamSeekRange.value = String(Math.floor(cur));
    streamTimeCurrent.textContent = formatClockTime(cur);
  }
  syncPlayerControlState();
}

function seekToTime(targetSec) {
  if (!currentPlayerItem) return;
  const dur = getEffectiveDuration();
  const clamped = Math.max(0, dur > 0 ? Math.min(dur, targetSec) : targetSec);
  if (currentVideoMode === "stream" && currentAudioValue !== "default") {
    const wasPaused = videoPlayer.paused;
    startAudioStream(Number(currentAudioValue), clamped, wasPaused);
    return;
  }
  videoPlayer.currentTime = clamped;
  streamSeekRange.value = String(Math.floor(clamped));
  streamTimeCurrent.textContent = formatClockTime(clamped);
  replacePlayerTimeInUrl(clamped);
}

function setSubtitleStatus(text, isError = false) {
  if (!text) {
    subtitleStatus.textContent = "";
    subtitleStatus.classList.add("hidden");
    subtitleStatus.classList.remove("is-error");
    return;
  }
  subtitleStatus.textContent = text;
  subtitleStatus.classList.toggle("is-error", isError);
  subtitleStatus.classList.remove("hidden");
}

function updateSubtitleOffsetUI() {
  const show = Boolean(currentSubtitleId);
  subtitleOffsetWrap.classList.toggle("hidden", !show);
  const sign = currentSubtitleDelay > 0 ? "+" : "";
  subtitleOffsetValue.textContent = `${sign}${currentSubtitleDelay.toFixed(1)}s`;
}

function resetPlayerTrackControls() {
  currentAudioTracks = [];
  currentSubtitleTracks = [];
  currentVideoCodec = "";
  currentMediaDuration = 0;
  currentAudioValue = "default";
  currentSubtitleId = "";
  currentSubtitleDelay = 0;
  currentSubtitleRawVtt = "";
  currentStreamOffset = 0;
  isSeekingStream = false;
  currentVideoMode = "direct";
  audioTrackSelect.innerHTML = "";
  subtitleTrackSelect.innerHTML = "";
  audioTrackWrap.classList.add("hidden");
  subtitleTrackWrap.classList.add("hidden");
  subtitleOffsetWrap.classList.add("hidden");
  streamSeekRange.value = "0";
  streamSeekRange.max = "100";
  streamTimeCurrent.textContent = "00:00";
  streamTimeDuration.textContent = "00:00";
  setSubtitleStatus("");
  clearVideoSubtitleTracks();
}

function getFileNameFromMediaPath(mediaPath) {
  if (!mediaPath) return "entrada.mkv";
  const parts = mediaPath.split("/");
  const last = parts[parts.length - 1] || "entrada.mkv";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

function buildRecommendedFfmpegCommand(mediaPath) {
  const inputName = getFileNameFromMediaPath(mediaPath);
  const dotIdx = inputName.lastIndexOf(".");
  const baseName = dotIdx > 0 ? inputName.slice(0, dotIdx) : inputName;
  const outputName = `${baseName}.mp4`;
  return `ffmpeg -i "${inputName}" -map 0:v:0 -map 0:a -c:v libx264 -preset medium -crf 22 -pix_fmt yuv420p -vf "scale='min(1920,iw)':-2" -c:a aac -ac 2 -b:a 192k -movflags +faststart "${outputName}"`;
}

function showPlayerError(message) {
  playerErrorMsg.textContent = message;
  if (isAdminUser() && currentPlayerItem) {
    playerFfmpegCmd.textContent = buildRecommendedFfmpegCommand(currentPlayerItem.path);
    copyFfmpegBtn.textContent = "Copiar comando";
    playerAdminHint.classList.remove("hidden");
  } else {
    playerAdminHint.classList.add("hidden");
  }
  playerError.classList.remove("hidden");
}

function hidePlayerError() {
  playerError.classList.add("hidden");
  playerAdminHint.classList.add("hidden");
}

copyFfmpegBtn.addEventListener("click", async () => {
  const cmd = playerFfmpegCmd.textContent;
  if (!cmd) return;
  try {
    await navigator.clipboard.writeText(cmd);
    copyFfmpegBtn.textContent = "Copiado!";
    setTimeout(() => {
      copyFfmpegBtn.textContent = "Copiar comando";
    }, 2000);
  } catch {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(playerFfmpegCmd);
    sel.removeAllRanges();
    sel.addRange(range);
  }
});

function parseVttTime(ts) {
  const m = ts.trim().match(/^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})$/);
  if (!m) return null;
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4]);
  return h * 3600 + min * 60 + sec + ms / 1000;
}

function formatVttTime(totalSec) {
  const clamped = Math.max(0, totalSec);
  const msTotal = Math.round(clamped * 1000);
  const h = Math.floor(msTotal / 3600000);
  const min = Math.floor((msTotal % 3600000) / 60000);
  const sec = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

function shiftVttTimestamps(vttText, shiftSec) {
  // shiftSec > 0 atrasa a legenda; shiftSec < 0 adianta a legenda.
  if (!shiftSec) {
    return vttText;
  }
  const lines = vttText.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const arrowRe = /^((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(.*)$/;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(arrowRe);
    if (!match) {
      out.push(lines[i]);
      continue;
    }
    const start = parseVttTime(match[1]);
    const end = parseVttTime(match[2]);
    if (start === null || end === null || end + shiftSec <= 0) {
      // Pula este cue inteiro se terminou antes do início
      if (out.length > 0 && out[out.length - 1].trim() !== "") {
        out.pop();
      }
      while (i + 1 < lines.length && lines[i + 1].trim() !== "") {
        i++;
      }
      continue;
    }
    const newStart = Math.max(0, start + shiftSec);
    const newEnd = Math.max(newStart + 0.05, end + shiftSec);
    out.push(`${formatVttTime(newStart)} --> ${formatVttTime(newEnd)}${match[3] || ""}`);
  }
  return out.join("\n");
}

function buildSubtitleUrl(item, track) {
  const params = new URLSearchParams({
    path: item.path,
    source: track.source,
  });
  if (track.source === "external") {
    params.set("file", track.file);
  } else {
    params.set("index", String(track.stream_idx));
  }
  return `/api/media/subtitle?${params.toString()}`;
}

function renderSubtitleFromRaw(trackInfo) {
  clearVideoSubtitleTracks();
  if (!currentSubtitleRawVtt || !trackInfo) {
    return;
  }
  const baseOffset = currentVideoMode === "stream" ? -currentStreamOffset : 0;
  const totalShift = baseOffset + currentSubtitleDelay;
  const vtt = totalShift !== 0 ? shiftVttTimestamps(currentSubtitleRawVtt, totalShift) : currentSubtitleRawVtt;
  const blob = new Blob([vtt], { type: "text/vtt;charset=utf-8" });
  currentTrackObjectUrl = URL.createObjectURL(blob);

  const trackEl = document.createElement("track");
  trackEl.kind = "subtitles";
  trackEl.label = trackInfo.label;
  trackEl.srclang = trackInfo.language || "und";
  trackEl.src = currentTrackObjectUrl;
  trackEl.default = true;
  videoPlayer.appendChild(trackEl);

  const activate = () => {
    for (let i = 0; i < videoPlayer.textTracks.length; i++) {
      videoPlayer.textTracks[i].mode = "disabled";
    }
    if (trackEl.track) {
      trackEl.track.mode = "showing";
    }
  };
  trackEl.addEventListener("load", () => {
    activate();
    setSubtitleStatus("");
  }, { once: true });
  trackEl.addEventListener("error", () => {
    setSubtitleStatus("Erro ao exibir legenda", true);
  }, { once: true });
  activate();
  setSubtitleStatus("");
}

async function applySelectedSubtitle(subId) {
  const changedTrack = subId !== currentSubtitleId;
  currentSubtitleId = subId || "";
  if (changedTrack) {
    currentSubtitleDelay = 0;
    currentSubtitleRawVtt = "";
  }
  updateSubtitleOffsetUI();
  clearVideoSubtitleTracks();
  setSubtitleStatus("");

  if (!currentSubtitleId || !currentPlayerItem) {
    return;
  }
  const trackInfo = currentSubtitleTracks.find((t) => t.id === currentSubtitleId);
  if (!trackInfo || !trackInfo.supported) {
    return;
  }

  if (currentSubtitleRawVtt) {
    renderSubtitleFromRaw(trackInfo);
    return;
  }

  const itemRef = currentPlayerItem;
  if (trackInfo.source === "embedded") {
    setSubtitleStatus("Extraindo legenda...");
  } else {
    setSubtitleStatus("Carregando legenda...");
  }
  try {
    const resp = await fetch(buildSubtitleUrl(itemRef, trackInfo), {
      credentials: "same-origin",
    });
    if (currentPlayerItem !== itemRef || currentSubtitleId !== subId) {
      return;
    }
    if (!resp.ok) {
      setSubtitleStatus("Falha ao carregar legenda", true);
      return;
    }
    currentSubtitleRawVtt = await resp.text();
    renderSubtitleFromRaw(trackInfo);
  } catch {
    if (currentPlayerItem === itemRef && currentSubtitleId === subId) {
      setSubtitleStatus("Erro ao carregar legenda", true);
    }
  }
}

subtitleOffsetMinus.addEventListener("click", () => {
  if (!currentSubtitleId) return;
  currentSubtitleDelay = Math.round((currentSubtitleDelay - 0.5) * 10) / 10;
  updateSubtitleOffsetUI();
  const trackInfo = currentSubtitleTracks.find((t) => t.id === currentSubtitleId);
  if (trackInfo && currentSubtitleRawVtt) {
    renderSubtitleFromRaw(trackInfo);
  }
});

subtitleOffsetPlus.addEventListener("click", () => {
  if (!currentSubtitleId) return;
  currentSubtitleDelay = Math.round((currentSubtitleDelay + 0.5) * 10) / 10;
  updateSubtitleOffsetUI();
  const trackInfo = currentSubtitleTracks.find((t) => t.id === currentSubtitleId);
  if (trackInfo && currentSubtitleRawVtt) {
    renderSubtitleFromRaw(trackInfo);
  }
});

function renderPlayerTrackSelects(audioTracks, subtitleTracks) {
  currentAudioTracks = Array.isArray(audioTracks) ? audioTracks : [];
  currentSubtitleTracks = Array.isArray(subtitleTracks) ? subtitleTracks : [];

  audioTrackSelect.innerHTML = "";
  if (currentAudioTracks.length > 0) {
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "default";
    defaultOpt.textContent = "Padrão (direto)";
    if (currentAudioValue === "default") {
      defaultOpt.selected = true;
    }
    audioTrackSelect.appendChild(defaultOpt);

    currentAudioTracks.forEach((tr) => {
      const opt = document.createElement("option");
      opt.value = String(tr.index);
      opt.textContent = tr.label;
      if (String(tr.index) === currentAudioValue) {
        opt.selected = true;
      }
      audioTrackSelect.appendChild(opt);
    });
    audioTrackWrap.classList.toggle("hidden", currentAudioTracks.length <= 1);
  } else {
    audioTrackWrap.classList.add("hidden");
  }

  subtitleTrackSelect.innerHTML = "";
  if (currentSubtitleTracks.length > 0) {
    const offOpt = document.createElement("option");
    offOpt.value = "";
    offOpt.textContent = "Desligada";
    subtitleTrackSelect.appendChild(offOpt);

    currentSubtitleTracks.forEach((tr) => {
      const opt = document.createElement("option");
      opt.value = tr.id;
      opt.textContent = tr.label;
      opt.disabled = !tr.supported;
      if (tr.id === currentSubtitleId) {
        opt.selected = true;
      }
      subtitleTrackSelect.appendChild(opt);
    });
    subtitleTrackWrap.classList.remove("hidden");
  } else {
    subtitleTrackWrap.classList.add("hidden");
  }
}

async function loadTracksForItem(item, seq) {
  try {
    const params = new URLSearchParams({ path: item.path });
    const resp = await fetch(`/api/media/tracks?${params.toString()}`, {
      credentials: "same-origin",
    });
    if (!resp.ok || seq !== tracksRequestSeq || currentPlayerItem !== item) {
      return;
    }
    const data = await resp.json().catch(() => ({}));
    if (seq !== tracksRequestSeq || currentPlayerItem !== item) {
      return;
    }
    currentVideoCodec = data.video_codec || "";
    currentMediaDuration = Number(data.duration || 0);
    disableVideoTranscode = Boolean(data.disable_video_transcode);
    renderPlayerTrackSelects(data.audio_tracks || [], data.subtitles || []);
    updateStreamSeekBarVisibility();
  } catch {
    // Mantém reprodução direta mesmo se a consulta de faixas falhar.
  }
}

function startAudioStream(audioIdx, startSec, wasPaused) {
  currentAudioValue = String(audioIdx);
  currentVideoMode = "stream";
  currentStreamOffset = startSec > 0.5 ? startSec : 0;
  const params = new URLSearchParams({
    path: currentPlayerItem.path,
    audio: String(audioIdx),
  });
  if (currentStreamOffset > 0) {
    params.set("start", currentStreamOffset.toFixed(2));
  }
  videoPlayer.src = `/api/media/stream?${params.toString()}`;
  updateStreamSeekBarVisibility();
  if (currentSubtitleId) {
    applySelectedSubtitle(currentSubtitleId);
  }
  if (!wasPaused) {
    videoPlayer.play().catch(() => {});
  }
}

function switchAudioTrack(selectedValue) {
  if (!currentPlayerItem) return;

  const wasPaused = videoPlayer.paused;
  const currentPos =
    (currentVideoMode === "stream" ? currentStreamOffset : 0) + (videoPlayer.currentTime || 0);
  hidePlayerError();

  if (selectedValue === "default") {
    currentAudioValue = "default";
    currentVideoMode = "direct";
    currentStreamOffset = 0;
    updateStreamSeekBarVisibility();
    videoPlayer.src = currentPlayerItem.path;
    videoPlayer.addEventListener(
      "loadedmetadata",
      () => {
        if (currentPos > 0) {
          videoPlayer.currentTime = currentPos;
        }
        if (currentSubtitleId) {
          applySelectedSubtitle(currentSubtitleId);
        }
        if (!wasPaused) {
          videoPlayer.play().catch(() => {});
        }
      },
      { once: true }
    );
    return;
  }

  const idx = Number(selectedValue);
  if (Number.isNaN(idx) || idx < 0) return;

  if (disableVideoTranscode && currentVideoCodec && currentVideoCodec !== "h264") {
    audioTrackSelect.value = currentAudioValue;
    showPlayerError(
      `Não é possível reproduzir esta faixa de áudio: o vídeo está em ${currentVideoCodec.toUpperCase()} e a conversão em tempo real está desabilitada.`
    );
    return;
  }

  startAudioStream(idx, currentPos, wasPaused);
}

videoPlayer.addEventListener("loadedmetadata", updateStreamSeekBarVisibility);
videoPlayer.addEventListener("durationchange", updateStreamSeekBarVisibility);
videoPlayer.addEventListener("play", () => {
  syncPlayerControlState();
  showPlayerControls();
});
videoPlayer.addEventListener("pause", () => {
  syncPlayerControlState();
  showPlayerControls();
});
videoPlayer.addEventListener("volumechange", syncPlayerControlState);

videoPlayer.addEventListener("click", () => {
  if (videoPlayer.paused) {
    videoPlayer.play().catch(() => {});
  } else {
    videoPlayer.pause();
  }
});

playerPlayToggle.addEventListener("click", () => {
  if (videoPlayer.paused) {
    videoPlayer.play().catch(() => {});
  } else {
    videoPlayer.pause();
  }
});

playerBack10.addEventListener("click", () => {
  seekToTime(getEffectiveCurrentTime() - 10);
});

playerFwd10.addEventListener("click", () => {
  seekToTime(getEffectiveCurrentTime() + 10);
});

playerMuteToggle.addEventListener("click", () => {
  videoPlayer.muted = !videoPlayer.muted;
  syncPlayerControlState();
});

playerVolumeRange.addEventListener("input", () => {
  const val = Number(playerVolumeRange.value);
  videoPlayer.volume = val;
  videoPlayer.muted = val === 0;
  syncPlayerControlState();
});

playerFullscreenBtn.addEventListener("click", () => {
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
    unlockOrientationIfSupported();
  } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
    unlockOrientationIfSupported();
  } else {
    requestVideoFullscreen();
  }
});

videoPlayer.addEventListener("timeupdate", () => {
  if (isSeekingStream) {
    return;
  }
  const dur = getEffectiveDuration();
  const cur = dur > 0 ? Math.min(dur, getEffectiveCurrentTime()) : getEffectiveCurrentTime();
  streamSeekRange.value = String(Math.floor(cur));
  streamTimeCurrent.textContent = formatClockTime(cur);
});

streamSeekRange.addEventListener("input", () => {
  isSeekingStream = true;
  streamTimeCurrent.textContent = formatClockTime(Number(streamSeekRange.value || 0));
});

streamSeekRange.addEventListener("change", () => {
  isSeekingStream = false;
  seekToTime(Number(streamSeekRange.value || 0));
});

audioTrackSelect.addEventListener("change", () => {
  switchAudioTrack(audioTrackSelect.value);
});

subtitleTrackSelect.addEventListener("change", () => {
  applySelectedSubtitle(subtitleTrackSelect.value);
});

function openPlayer(item, startAt = 0, { historyMode = "push" } = {}) {
  tracksRequestSeq += 1;
  const seq = tracksRequestSeq;
  currentPlayerItem = item;
  lastProgressSaveAt = 0;
  resetPlayerTrackControls();

  playerTitle.textContent = item.title;
  hidePlayerError();
  videoPlayer.src = item.path;
  if (startAt > 0) {
    videoPlayer.addEventListener(
      "loadedmetadata",
      () => {
        if (currentPlayerItem !== item) return;
        const dur = getEffectiveDuration();
        const clamped = dur > 0 ? Math.min(Math.max(0, startAt), Math.max(0, dur - 1)) : startAt;
        if (clamped > 0) {
          videoPlayer.currentTime = clamped;
          streamSeekRange.value = String(Math.floor(clamped));
          streamTimeCurrent.textContent = formatClockTime(clamped);
        }
      },
      { once: true }
    );
  }
  playerModal.classList.remove("hidden");
  if (historyMode !== "none") {
    syncUrl(getPlayerUrl(item, startAt), historyMode, {
      atVideo: true,
      view: "player",
      from: historyMode === "push" ? "detail" : null,
    });
  }
  videoPlayer.play().catch(() => {
    // Autoplay pode ser bloqueado pelo navegador até interação adicional.
  });
  requestVideoFullscreen();
  showPlayerControls();
  startProgressSaveTimer();
  loadTracksForItem(item, seq);
}

function closePlayer({ historyMode = "none" } = {}) {
  if (historyMode === "smart" && window.history.state && window.history.state.from === "detail") {
    window.history.back();
    return;
  }
  stopProgressSaveTimer();
  const closingItem = currentPlayerItem;
  if (closingItem) {
    saveCurrentPlaybackProgress({ force: true, keepalive: true });
  }
  tracksRequestSeq += 1;
  currentPlayerItem = null;
  clearPlayerIdleTimer();
  isHoveringPlayerControls = false;
  playerModal.classList.remove("controls-idle");
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
  }
  unlockOrientationIfSupported();
  playerModal.classList.add("hidden");
  videoPlayer.pause();
  resetPlayerTrackControls();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  hidePlayerError();
  if (selectedItem) {
    updateDetailUserStateUI(selectedItem);
  }
  renderActiveCollection();
  if (historyMode !== "none") {
    if (selectedItem) {
      syncUrl(getDetailUrl(selectedItem, selectedCollectionName), "replace", {
        atVideo: true,
        view: "detail",
      });
    } else if (closingItem) {
      const match = findItemByPath(closingItem.path);
      if (match) {
        openDetail(match.item, match.collectionName, { historyMode: "replace" });
      } else {
        syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
      }
    } else {
      syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
    }
  }
}

videoPlayer.addEventListener("pause", () => {
  if (currentPlayerItem && !videoPlayer.ended) {
    saveCurrentPlaybackProgress({ force: true });
    replacePlayerTimeInUrl(getEffectiveCurrentTime());
  }
});

videoPlayer.addEventListener("ended", () => {
  if (currentPlayerItem) {
    saveCurrentPlaybackProgress({ force: true, finished: true });
  }
});

window.addEventListener("beforeunload", () => {
  if (currentPlayerItem) {
    saveCurrentPlaybackProgress({ force: true, keepalive: true });
  }
});

videoPlayer.addEventListener("error", () => {
  if (videoPlayer.getAttribute("src")) {
    if (disableVideoTranscode && currentVideoCodec && currentVideoCodec !== "h264") {
      showPlayerError(
        `Não foi possível reproduzir este vídeo no navegador (codec ${currentVideoCodec.toUpperCase()} e transcode desabilitado).`
      );
    } else {
      showPlayerError(
        "Não foi possível reproduzir este vídeo no navegador. O formato ou codec pode não ser suportado."
      );
    }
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
    tmdbStatus.classList.remove("hidden");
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

backBtn.addEventListener("click", () => closeDetail({ historyMode: "smart" }));
if (copyDetailLinkBtn) {
  copyDetailLinkBtn.addEventListener("click", () => {
    if (!selectedItem) return;
    const url = new URL(getDetailUrl(selectedItem, selectedCollectionName), window.location.origin).toString();
    copyTextWithFeedback(url, copyDetailLinkBtn, "Copiar link");
  });
}
if (copyPlayerLinkBtn) {
  copyPlayerLinkBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!currentPlayerItem) return;
    const url = new URL(getPlayerUrl(currentPlayerItem, getEffectiveCurrentTime()), window.location.origin).toString();
    copyTextWithFeedback(url, copyPlayerLinkBtn, "Link", "Copiado!");
  });
}
playBtn.addEventListener("click", () => {
  if (!selectedItem) return;
  const st = getUserState(selectedItem.path);
  const startAt = canResumeState(st) ? Number(st.position) : 0;
  openPlayer(selectedItem, startAt);
});

restartBtn.addEventListener("click", () => {
  if (!selectedItem) return;
  openPlayer(selectedItem, 0);
});

likeBtn.addEventListener("click", async () => {
  if (!selectedItem) return;
  const item = selectedItem;
  const st = getUserState(item.path);
  const nextLiked = !(st && st.liked);
  likeBtn.disabled = true;
  try {
    await updateUserState({ path: item.path, liked: nextLiked });
    if (selectedItem === item) {
      updateDetailUserStateUI(item);
    }
    renderActiveCollection();
  } finally {
    likeBtn.disabled = false;
  }
});

watchedBtn.addEventListener("click", async () => {
  if (!selectedItem) return;
  const item = selectedItem;
  const st = getUserState(item.path);
  const nextWatched = !(st && st.watched);
  watchedBtn.disabled = true;
  try {
    await updateUserState({ path: item.path, watched: nextWatched });
    if (selectedItem === item) {
      updateDetailUserStateUI(item);
    }
    renderActiveCollection();
  } finally {
    watchedBtn.disabled = false;
  }
});

convertMediaBtn.addEventListener("click", async () => {
  if (!selectedItem || !isAdminUser()) return;
  const item = selectedItem;
  convertMediaBtn.disabled = true;
  convertMediaBtn.textContent = "Iniciando...";
  try {
    const resp = await fetch("/api/admin/media/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ path: item.path }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      detailConvertStatus.textContent = data.error || "Não foi possível iniciar a conversão.";
      detailConvertStatus.classList.add("is-error");
      detailConvertStatus.classList.remove("hidden");
      convertMediaBtn.disabled = false;
      convertMediaBtn.textContent = "Converter para MP4";
      return;
    }
    item.conversion_status = "running";
    item.conversion_error = "";
    item.conversion_progress = { phase: "queued", percent: 0 };
    updateDetailConversionUI(item);
    renderActiveCollection();
    ensureConversionPolling();
  } catch {
    detailConvertStatus.textContent = "Erro de conexão ao iniciar conversão.";
    detailConvertStatus.classList.add("is-error");
    detailConvertStatus.classList.remove("hidden");
    convertMediaBtn.disabled = false;
    convertMediaBtn.textContent = "Converter para MP4";
  }
});

deleteBackupBtn.addEventListener("click", async () => {
  if (!selectedItem || !isAdminUser()) return;
  const item = selectedItem;
  const sizeText = formatBytes(item.backup_size);
  const label = sizeText ? ` (${sizeText})` : "";
  if (!confirm(`Apagar permanentemente o arquivo original em backup${label}?`)) {
    return;
  }
  deleteBackupBtn.disabled = true;
  try {
    const resp = await fetch("/api/admin/media/backup", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ path: item.path }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      detailConvertStatus.textContent = data.error || "Erro ao apagar arquivo original.";
      detailConvertStatus.classList.add("is-error");
      detailConvertStatus.classList.remove("hidden");
      return;
    }
    item.backup_path = "";
    item.backup_size = 0;
    item.conversion_status = "";
    item.conversion_error = "";
    updateDetailConversionUI(item);
    renderActiveCollection();
  } finally {
    deleteBackupBtn.disabled = false;
  }
});
playerBackBtn.addEventListener("click", () => closePlayer({ historyMode: "smart" }));
closePlayerBtn.addEventListener("pointerdown", (event) => {
  event.stopPropagation();
});
closePlayerBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  hidePlayerControlsNow();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!playerModal.classList.contains("hidden")) {
      closePlayer({ historyMode: "smart" });
    } else if (!detailView.classList.contains("hidden")) {
      closeDetail({ historyMode: "smart" });
    } else if (!adminView.classList.contains("hidden")) {
      closeAdmin({ historyMode: "smart" });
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

  if (isAdminUser()) {
    let badgeText = "";
    let badgeClass = "";
    if (item.conversion_status === "running") {
      badgeText = formatProgressBadgeText(item);
      badgeClass = "is-running";
    } else if (item.backup_path) {
      badgeText = "Original salvo";
      badgeClass = "is-backup";
    } else if (item.incompatible) {
      badgeText = "Incompatível";
      badgeClass = "is-incompatible";
    }
    if (badgeText) {
      const badge = document.createElement("span");
      badge.className = `card-status-badge ${badgeClass}`;
      badge.textContent = badgeText;
      poster.appendChild(badge);
    }
  }

  const userSt = getUserState(item.path);
  if (userSt && (userSt.watched || userSt.liked)) {
    const userBadges = document.createElement("div");
    userBadges.className = "card-user-badges";
    if (userSt.liked) {
      const likedBadge = document.createElement("span");
      likedBadge.className = "card-user-badge is-liked";
      likedBadge.title = "Gostei";
      likedBadge.textContent = "♥";
      userBadges.appendChild(likedBadge);
    }
    if (userSt.watched) {
      const watchedBadge = document.createElement("span");
      watchedBadge.className = "card-user-badge is-watched";
      watchedBadge.title = "Assistido";
      watchedBadge.textContent = "✓";
      userBadges.appendChild(watchedBadge);
    }
    poster.appendChild(userBadges);
  }

  if (canResumeState(userSt)) {
    const pct = Math.max(2, Math.min(100, (Number(userSt.position) / Number(userSt.duration)) * 100));
    const track = document.createElement("div");
    track.className = "card-progress-track";
    const fill = document.createElement("div");
    fill.className = "card-progress-fill";
    fill.style.width = `${pct.toFixed(1)}%`;
    track.appendChild(fill);
    poster.appendChild(track);
  }

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = item.title;

  card.appendChild(poster);
  card.appendChild(title);

  const metaParts = [];
  if (item.year) {
    metaParts.push(String(item.year));
  }
  const durSeconds = Number(item.duration || (userSt && userSt.duration) || 0);
  if (durSeconds > 0) {
    metaParts.push(formatMovieDuration(durSeconds));
  }
  if (metaParts.length > 0) {
    const meta = document.createElement("div");
    meta.className = "card-meta";
    meta.textContent = metaParts.join(" · ");
    card.appendChild(meta);
  }
  return card;
}

function formatMovieDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds || 0)));
  if (!sec) return "";
  const totalMinutes = Math.round(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${Math.max(1, totalMinutes)}m`;
}

const INDEX_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
  "#",
];

function normalizeForSearch(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getItemIndexLetter(title) {
  const normalized = normalizeForSearch(title).trim();
  if (!normalized) return "#";
  const first = normalized.charAt(0).toUpperCase();
  if (first >= "A" && first <= "Z") {
    return first;
  }
  return "#";
}

function getItemSearchHaystack(item) {
  const fileName = getFileNameFromMediaPath(item.path);
  return normalizeForSearch([item.title, fileName, item.year, item.overview].filter(Boolean).join(" "));
}

function getLetterCounts(items) {
  const counts = {};
  for (const item of items) {
    const letter = getItemIndexLetter(item.title);
    counts[letter] = (counts[letter] || 0) + 1;
  }
  return counts;
}

function ensureValidActiveLetter(items) {
  if (items.length === 0) {
    return;
  }
  if (activeLetter === "ALL") {
    return;
  }
  const counts = getLetterCounts(items);
  if (counts[activeLetter]) {
    return;
  }
  if (counts.A) {
    activeLetter = "A";
    return;
  }
  for (const letter of INDEX_LETTERS) {
    if (counts[letter]) {
      activeLetter = letter;
      return;
    }
  }
}

function renderLetterIndex(items) {
  letterIndexEl.innerHTML = "";
  if (items.length === 0) {
    return;
  }

  const counts = getLetterCounts(items);
  const searching = catalogSearchQuery.trim().length > 0;

  for (const letter of INDEX_LETTERS) {
    const count = counts[letter] || 0;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "letter-btn";
    btn.textContent = letter;
    if (count === 0) {
      btn.disabled = true;
    } else {
      btn.title = `${count} vídeo(s)`;
    }
    if (!searching && activeLetter === letter) {
      btn.classList.add("active");
    }
    btn.addEventListener("click", () => {
      activeLetter = letter;
      if (catalogSearchQuery) {
        catalogSearchQuery = "";
        catalogSearchInput.value = "";
        catalogSearchClear.classList.add("hidden");
      }
      renderActiveCollection();
      syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
    });
    letterIndexEl.appendChild(btn);
  }

  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "letter-btn";
  allBtn.textContent = "Todas";
  allBtn.title = `${items.length} vídeo(s)`;
  if (!searching && activeLetter === "ALL") {
    allBtn.classList.add("active");
  }
  allBtn.addEventListener("click", () => {
    activeLetter = "ALL";
    if (catalogSearchQuery) {
      catalogSearchQuery = "";
      catalogSearchInput.value = "";
      catalogSearchClear.classList.add("hidden");
    }
    renderActiveCollection();
    syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
  });
  letterIndexEl.appendChild(allBtn);
}

function renderActiveCollection() {
  catalogEl.innerHTML = "";
  const active = currentCollections.find((col) => col.name === activeCollectionName);
  if (!active) {
    letterIndexEl.innerHTML = "";
    return;
  }

  const items = Array.isArray(active.items) ? active.items : [];
  if (items.length === 0) {
    letterIndexEl.innerHTML = "";
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Nenhum vídeo encontrado nesta coleção.";
    catalogEl.appendChild(empty);
    return;
  }

  ensureValidActiveLetter(items);
  renderLetterIndex(items);

  const rawQuery = catalogSearchQuery.trim();
  let filtered;
  if (rawQuery) {
    const normQuery = normalizeForSearch(rawQuery);
    filtered = items.filter((item) => getItemSearchHaystack(item).includes(normQuery));
  } else if (activeLetter === "ALL") {
    filtered = items;
  } else {
    filtered = items.filter((item) => getItemIndexLetter(item.title) === activeLetter);
  }

  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = rawQuery
      ? `Nenhum vídeo encontrado para "${rawQuery}".`
      : `Nenhum vídeo encontrado para a letra "${activeLetter}".`;
    catalogEl.appendChild(empty);
    return;
  }

  filtered = [...filtered].sort((a, b) => {
    const nameA = (a.title || getFileNameFromMediaPath(a.path)).trim();
    const nameB = (b.title || getFileNameFromMediaPath(b.path)).trim();
    return nameA.localeCompare(nameB, "pt-BR", { sensitivity: "base", numeric: true });
  });

  const grid = document.createElement("div");
  grid.className = "movies-grid";
  for (const item of filtered) {
    grid.appendChild(createCard(item, active.name));
  }
  catalogEl.appendChild(grid);
}

catalogSearchInput.addEventListener("input", () => {
  catalogSearchQuery = catalogSearchInput.value;
  catalogSearchClear.classList.toggle("hidden", !catalogSearchQuery);
  renderActiveCollection();
  syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
});

catalogSearchClear.addEventListener("click", () => {
  catalogSearchQuery = "";
  catalogSearchInput.value = "";
  catalogSearchClear.classList.add("hidden");
  catalogSearchInput.focus();
  renderActiveCollection();
  syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
});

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
      activeLetter = "A";
      renderTabs();
      renderActiveCollection();
      syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
    });

    collectionTabsEl.appendChild(btn);
  }
}

function renderCatalog(data) {
  tmdbEnabled = Boolean(data.tmdb_enabled);
  userStates = data.user_states && typeof data.user_states === "object" ? data.user_states : {};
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
  ensureConversionPolling();
}

async function loadCatalog({ applyRoute = false } = {}) {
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
    showApp(data.username, data.role, data.theme);
    renderCatalog(data);
    if (applyRoute) {
      applyRouteFromUrl();
    }
    if (!isAdminUser()) {
      fetchProfiles().then(updateSwitchProfileVisibility);
    }
  } catch (err) {
    await showLogin();
    showLoginFormPanel("");
    loginError.textContent = err.message || "Erro ao conectar ao servidor.";
    loginError.classList.remove("hidden");
  }
}

showLoginFormBtn.addEventListener("click", () => {
  showLoginFormPanel("");
});

backToProfilesBtn.addEventListener("click", () => {
  renderProfilesPicker(availableProfiles);
});

switchProfileBtn.addEventListener("click", () => {
  closePlayer();
  showLogin(true);
});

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
    await loadCatalog({ applyRoute: true });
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

function syncUserFormProfileToggle() {
  const isAdminRole = userFormRole.value === "admin";
  if (isAdminRole) {
    userFormShowInProfiles.checked = false;
  }
  userFormShowInProfiles.disabled = isAdminRole;
  userFormProfileHint.classList.toggle("hidden", !isAdminRole);
}

userFormRole.addEventListener("change", syncUserFormProfileToggle);

function openUserForm(user) {
  if (user) {
    editingUsername = user.username;
    userFormTitle.textContent = `Editar usuário: ${user.username}`;
    userFormUsername.value = user.username;
    userFormPassword.value = "";
    userFormPassword.required = false;
    userFormPassword.placeholder = "Deixe em branco para manter";
    userFormRole.value = user.role === "admin" ? "admin" : "viewer";
    userFormTheme.value = normalizeTheme(user.theme);
    userFormShowInProfiles.checked = user.role !== "admin" && Boolean(user.show_in_profiles);
    renderCollectionCheckboxes(user.collections);
  } else {
    editingUsername = null;
    userFormTitle.textContent = "Novo usuário";
    userFormUsername.value = "";
    userFormPassword.value = "";
    userFormPassword.required = true;
    userFormPassword.placeholder = "Senha";
    userFormRole.value = "viewer";
    userFormTheme.value = "dark";
    userFormShowInProfiles.checked = false;
    renderCollectionCheckboxes([]);
  }
  syncUserFormProfileToggle();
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

    if (u.role !== "admin" && u.show_in_profiles) {
      const profileBadge = document.createElement("span");
      profileBadge.className = "role-badge role-profile";
      profileBadge.textContent = "perfil";
      top.appendChild(profileBadge);
    }
    info.appendChild(top);

    const cols = document.createElement("div");
    cols.className = "admin-user-cols";
    const list = Array.isArray(u.collections) && u.collections.length > 0
      ? u.collections.join(", ")
      : "nenhuma coleção";
    const themeLabel = THEME_LABELS[normalizeTheme(u.theme)] || "Preto";
    cols.textContent = `Coleções: ${list} · Tema: ${themeLabel}`;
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
  profileThemeSelect.value = currentTheme;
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

async function loadAdminSettings() {
  const response = await fetch("/api/admin/settings", { credentials: "same-origin" });
  if (response.status === 401) {
    showLogin();
    return false;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return false;
  }
  disableVideoTranscode = Boolean(data.disable_video_transcode);
  disableVideoTranscodeCheckbox.checked = disableVideoTranscode;
  return true;
}

async function openAdmin({ historyMode = "push" } = {}) {
  if (!isAdminUser()) return;
  setAdminFeedback("");
  closeUserForm();
  closeCollectionForm();
  appView.classList.add("hidden");
  detailView.classList.add("hidden");
  adminView.classList.remove("hidden");
  if (historyMode !== "none") {
    syncUrl(getAdminUrl(), historyMode, {
      atVideo: true,
      view: "admin",
      from: historyMode === "push" ? "catalog" : null,
    });
  }
  await Promise.all([loadAdminUsers(), loadAdminCollections(), loadAdminSettings()]);
}

async function closeAdmin({ historyMode = "smart" } = {}) {
  if (historyMode === "smart" && window.history.state && window.history.state.from === "catalog") {
    window.history.back();
    return;
  }
  closeUserForm();
  closeCollectionForm();
  adminView.classList.add("hidden");
  await loadCatalog();
  if (historyMode !== "none") {
    syncUrl(getCatalogUrl(), historyMode === "smart" ? "replace" : historyMode, {
      atVideo: true,
      view: "catalog",
    });
  }
}

adminBtn.addEventListener("click", () => openAdmin());
adminBackBtn.addEventListener("click", () => closeAdmin({ historyMode: "smart" }));
adminNewUserBtn.addEventListener("click", () => openUserForm(null));
userFormCancelBtn.addEventListener("click", closeUserForm);
adminNewCollectionBtn.addEventListener("click", () => openCollectionForm(null));
collectionFormCancelBtn.addEventListener("click", closeCollectionForm);

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const resp = await fetch("/api/admin/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      disable_video_transcode: disableVideoTranscodeCheckbox.checked,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao salvar configurações.", true);
    return;
  }
  disableVideoTranscode = Boolean(data.disable_video_transcode);
  disableVideoTranscodeCheckbox.checked = disableVideoTranscode;
  setAdminFeedback("Configurações de reprodução salvas.");
});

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
  const newTheme = normalizeTheme(profileThemeSelect.value);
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
      theme: newTheme,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao atualizar perfil.", true);
    return;
  }
  currentUsername = data.username || newUsername;
  currentUserEl.textContent = currentUsername;
  applyTheme(data.theme || newTheme);
  profilePasswordInput.value = "";
  setAdminFeedback("Perfil atualizado com sucesso.");
  await loadAdminUsers();
});

if (themeSelect) {
  themeSelect.addEventListener("change", async () => {
    const previousTheme = currentTheme;
    const selectedTheme = normalizeTheme(themeSelect.value);
    applyTheme(selectedTheme);
    try {
      const resp = await fetch("/api/user/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ theme: selectedTheme }),
      });
      if (!resp.ok) {
        applyTheme(previousTheme);
        return;
      }
      const data = await resp.json().catch(() => ({}));
      applyTheme(data.theme || selectedTheme);
    } catch {
      applyTheme(previousTheme);
    }
  });
}

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = userFormUsername.value.trim();
  const password = userFormPassword.value;
  const role = userFormRole.value;
  const theme = normalizeTheme(userFormTheme.value);
  const show_in_profiles = role !== "admin" && userFormShowInProfiles.checked;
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
    body: JSON.stringify({ username, password, role, theme, show_in_profiles, collections }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    setAdminFeedback(data.error || "Erro ao salvar usuário.", true);
    return;
  }
  if (isEdit && (editingUsername === currentUsername || data.username === currentUsername)) {
    applyTheme(data.theme || theme);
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

function parseTimeParam(raw) {
  if (raw === null || raw === undefined) return 0;
  const text = String(raw).trim().toLowerCase();
  if (!text) return 0;
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return Math.max(0, Math.floor(Number(text)));
  }
  const hmsMatch = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const h = Number(hmsMatch[1] || 0);
    const m = Number(hmsMatch[2] || 0);
    const s = Number(hmsMatch[3] || 0);
    return h * 3600 + m * 60 + s;
  }
  const colonParts = text.split(":");
  if (colonParts.length === 2 || colonParts.length === 3) {
    if (colonParts.every((p) => /^\d+$/.test(p))) {
      const nums = colonParts.map(Number);
      if (nums.length === 2) {
        return nums[0] * 60 + nums[1];
      }
      return nums[0] * 3600 + nums[1] * 60 + nums[2];
    }
  }
  return 0;
}

function getCatalogUrl() {
  const params = new URLSearchParams();
  if (activeCollectionName) {
    params.set("col", activeCollectionName);
  }
  if (catalogSearchQuery.trim()) {
    params.set("q", catalogSearchQuery.trim());
  } else if (activeLetter && activeLetter !== "ALL") {
    params.set("letra", activeLetter);
  }
  const qs = params.toString();
  return window.location.pathname + (qs ? `?${qs}` : "");
}

function getItemKey(item) {
  return item && item.id ? item.id : item.path;
}

function getDetailUrl(item, collectionName) {
  const params = new URLSearchParams();
  params.set("filme", getItemKey(item));
  if (collectionName) {
    params.set("col", collectionName);
  }
  return `${window.location.pathname}?${params.toString()}`;
}

function getPlayerUrl(item, timeSec = 0) {
  const params = new URLSearchParams();
  params.set("assistir", getItemKey(item));
  const t = Math.floor(Number(timeSec || 0));
  if (t > 0) {
    params.set("t", String(t));
  }
  return `${window.location.pathname}?${params.toString()}`;
}

function getAdminUrl() {
  return `${window.location.pathname}?admin=1`;
}

function syncUrl(url, mode = "push", state = null) {
  if (mode === "none") return;
  const target = new URL(url, window.location.origin);
  if (mode === "replace") {
    window.history.replaceState(state, "", target.pathname + target.search);
    return;
  }
  if (window.location.search !== target.search || window.location.pathname !== target.pathname) {
    window.history.pushState(state, "", target.pathname + target.search);
  }
}

function replacePlayerTimeInUrl(timeSec) {
  if (!currentPlayerItem || playerModal.classList.contains("hidden")) return;
  const nextUrl = getPlayerUrl(currentPlayerItem, timeSec);
  syncUrl(nextUrl, "replace", window.history.state);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function findItemByPath(targetKey) {
  if (!targetKey) return null;
  const decodedTarget = safeDecode(targetKey);
  for (const col of currentCollections) {
    if (!Array.isArray(col.items)) continue;
    const byId = col.items.find((it) => it.id && it.id === targetKey);
    if (byId) {
      return { item: byId, collectionName: col.name };
    }
    const found = col.items.find(
      (it) => it.path === targetKey || safeDecode(it.path) === decodedTarget
    );
    if (found) {
      return { item: found, collectionName: col.name };
    }
  }
  return null;
}

async function copyTextWithFeedback(text, btn, defaultLabel, copiedLabel = "Link copiado!") {
  if (!text) return;
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
  }
  if (ok && btn) {
    btn.textContent = copiedLabel;
    setTimeout(() => {
      btn.textContent = defaultLabel;
    }, 2000);
  }
}

function applyRouteFromUrl() {
  if (!currentUsername) return;
  const params = new URLSearchParams(window.location.search);
  const isAdminRoute = params.get("admin") === "1";
  const playPath = params.get("assistir");
  const detailPath = params.get("filme");
  const colParam = params.get("col");
  const letterParam = params.get("letra");
  const queryParam = params.get("q");

  if (isAdminRoute && isAdminUser()) {
    if (!playerModal.classList.contains("hidden")) {
      closePlayer({ historyMode: "none" });
    }
    openAdmin({ historyMode: "none" });
    return;
  }

  if (playPath) {
    const match = findItemByPath(playPath);
    if (match) {
      const startAt = parseTimeParam(params.get("t"));
      activeCollectionName = match.collectionName;
      renderTabs();
      renderActiveCollection();
      openDetail(match.item, match.collectionName, { historyMode: "none" });
      openPlayer(match.item, startAt, { historyMode: "none" });
      return;
    }
  }

  if (detailPath) {
    const match = findItemByPath(detailPath);
    if (match) {
      if (!playerModal.classList.contains("hidden")) {
        closePlayer({ historyMode: "none" });
      }
      activeCollectionName = match.collectionName;
      renderTabs();
      renderActiveCollection();
      openDetail(match.item, match.collectionName, { historyMode: "none" });
      return;
    }
  }

  if (!playerModal.classList.contains("hidden")) {
    closePlayer({ historyMode: "none" });
  }
  selectedItem = null;
  detailView.classList.add("hidden");
  adminView.classList.add("hidden");
  appView.classList.remove("hidden");

  if (colParam && currentCollections.some((c) => c.name === colParam)) {
    activeCollectionName = colParam;
  }
  if (queryParam !== null) {
    catalogSearchQuery = queryParam;
    catalogSearchInput.value = queryParam;
    catalogSearchClear.classList.toggle("hidden", !queryParam);
  } else {
    catalogSearchQuery = "";
    catalogSearchInput.value = "";
    catalogSearchClear.classList.add("hidden");
  }
  if (letterParam) {
    const upper = letterParam.toUpperCase();
    if (upper === "ALL" || INDEX_LETTERS.includes(upper)) {
      activeLetter = upper;
    }
  } else if (colParam && queryParam === null) {
    activeLetter = "ALL";
  }
  renderTabs();
  renderActiveCollection();
  syncUrl(getCatalogUrl(), "replace", { atVideo: true, view: "catalog" });
}

window.addEventListener("popstate", () => {
  if (!currentUsername) return;
  applyRouteFromUrl();
});

loadCatalog({ applyRoute: true });
