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
const settingsForm = document.getElementById("settings-form");
const disableVideoTranscodeCheckbox = document.getElementById("disable-video-transcode-checkbox");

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
const playerErrorMsg = document.getElementById("player-error-msg");
const playerAdminHint = document.getElementById("player-admin-hint");
const playerFfmpegCmd = document.getElementById("player-ffmpeg-cmd");
const copyFfmpegBtn = document.getElementById("copy-ffmpeg-btn");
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
  const el = playerModal;
  if (el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  } else if (el.webkitRequestFullscreen) {
    el.webkitRequestFullscreen();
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
videoPlayer.addEventListener("play", syncPlayerControlState);
videoPlayer.addEventListener("pause", syncPlayerControlState);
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
  } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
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

function openPlayer(item) {
  tracksRequestSeq += 1;
  const seq = tracksRequestSeq;
  currentPlayerItem = item;
  resetPlayerTrackControls();

  playerTitle.textContent = item.title;
  hidePlayerError();
  videoPlayer.src = item.path;
  playerModal.classList.remove("hidden");
  videoPlayer.play().catch(() => {
    // Autoplay pode ser bloqueado pelo navegador até interação adicional.
  });
  requestVideoFullscreen();
  loadTracksForItem(item, seq);
}

function closePlayer() {
  tracksRequestSeq += 1;
  currentPlayerItem = null;
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
  }
  playerModal.classList.add("hidden");
  videoPlayer.pause();
  resetPlayerTrackControls();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  hidePlayerError();
}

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

async function openAdmin() {
  if (!isAdminUser()) return;
  setAdminFeedback("");
  closeUserForm();
  closeCollectionForm();
  appView.classList.add("hidden");
  detailView.classList.add("hidden");
  adminView.classList.remove("hidden");
  await Promise.all([loadAdminUsers(), loadAdminCollections(), loadAdminSettings()]);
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
