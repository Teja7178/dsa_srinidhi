/* ==========================================================================
   script.js
   All DOM wiring lives here. Every mutation goes through `pm.dll`
   (the Doubly Linked List) or `pm` (the app-level wrapper) — this file
   never keeps its own array copy of the playlist order.
   ========================================================================== */

const pm = new PlaylistManager();
pm.seed(window.SAMPLE_TRACKS);

/* ------------------------------------------------------------------ *
   State
 * ------------------------------------------------------------------ */
const state = {
  view: "home",            // home | library | favorites | recent | stats | settings
  sort: "recent",
  query: "",
  audio: new Audio(),
  isPlaying: false,
  sleepTimer: null,
  contextSongId: null,
};

const audio = state.audio;
audio.volume = 0.7;

/* ------------------------------------------------------------------ *
   DOM refs
 * ------------------------------------------------------------------ */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

const el = {
  loading: $("#loading-screen"),
  songGrid: $("#song-grid"),
  emptyState: $("#empty-state"),
  songCount: $("#song-count"),
  viewTitle: $("#view-title"),
  dllTrack: $("#dll-track"),
  statsGrid: $("#stats-grid"),
  toastStack: $("#toast-stack"),
  contextMenu: $("#context-menu"),
  searchInput: $("#search-input"),
  sidebar: $("#sidebar"),

  playerCover: $("#player-cover"),
  playerName: $("#player-name"),
  playerArtist: $("#player-artist"),
  playerFav: $("#player-fav"),
  btnPlay: $("#btn-play"),
  btnPrev: $("#btn-prev"),
  btnNext: $("#btn-next"),
  btnRepeat: $("#btn-repeat"),
  btnShuffleMini: $("#btn-shuffle-mini"),
  progressTrack: $("#progress-track"),
  progressFill: $("#progress-fill"),
  timeCurrent: $("#time-current"),
  timeRemaining: $("#time-remaining"),
  volumeTrack: $("#volume-track"),
  volumeFill: $("#volume-fill"),
  btnMute: $("#btn-mute"),

  uploadModal: $("#upload-modal"),
  dropzone: $("#dropzone"),
  fileInput: $("#file-input"),
  detailsModal: $("#details-modal"),
  detailsBody: $("#details-body"),
  confirmModal: $("#confirm-modal"),
  confirmBody: $("#confirm-body"),
};

/* ------------------------------------------------------------------ *
   Utilities
 * ------------------------------------------------------------------ */
function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function toast(message, type = "info", { actionLabel, onAction } = {}) {
  const icon = { info: "circle-info", success: "circle-check", error: "triangle-exclamation" }[type];
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `<i class="fa-solid fa-${icon}"></i><span>${message}</span>`;
  if (actionLabel) {
    const btn = document.createElement("button");
    btn.textContent = actionLabel;
    btn.style.color = "var(--accent)";
    btn.style.fontWeight = "600";
    btn.addEventListener("click", () => { onAction?.(); dismiss(); });
    t.appendChild(btn);
  } else {
    const closeBtn = document.createElement("button");
    closeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    closeBtn.addEventListener("click", dismiss);
    t.appendChild(closeBtn);
  }
  el.toastStack.appendChild(t);
  const timer = setTimeout(dismiss, 4500);
  function dismiss() {
    clearTimeout(timer);
    t.classList.add("leaving");
    setTimeout(() => t.remove(), 200);
  }
}

/* ------------------------------------------------------------------ *
   Rendering: song grid
 * ------------------------------------------------------------------ */
function getVisibleSongs() {
  let songs;
  if (state.view === "favorites") {
    songs = pm.dll.getFavorites();
  } else if (state.view === "recent") {
    songs = pm.dll.history;
  } else {
    songs = pm.dll.search(state.query);
  }
  return songs;
}

function renderGrid() {
  const songs = getVisibleSongs();
  el.songGrid.innerHTML = "";
  el.emptyState.style.display = songs.length ? "none" : "block";

  const currentId = pm.dll.current?.song.id;

  songs.forEach((song, i) => {
    const card = document.createElement("article");
    card.className = "song-card" + (song.id === currentId ? " current" : "");
    card.style.animationDelay = `${Math.min(i, 12) * 30}ms`;
    card.dataset.id = song.id;
    card.innerHTML = `
      <div class="art-wrap">
        <img src="${song.cover}" alt="" loading="lazy">
        <div class="mini-eq"><span></span><span></span><span></span></div>
        <div class="play-overlay">
          <button class="play-fab" data-action="play" aria-label="Play ${escapeAttr(song.name)}">
            <i class="fa-solid ${song.id === currentId && state.isPlaying ? "fa-pause" : "fa-play"}"></i>
          </button>
        </div>
      </div>
      <h3>${escapeHtml(song.name)}</h3>
      <p>${escapeHtml(song.artist)}</p>
      <div class="card-footer">
        <span class="duration">${fmtTime(song.duration)}</span>
        <div class="card-actions">
          <button class="fav-btn ${song.favorite ? "active" : ""}" data-action="favorite" title="Favorite"><i class="fa-${song.favorite ? "solid" : "regular"} fa-heart"></i></button>
          <button class="del-btn" data-action="delete" title="Delete"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `;
    el.songGrid.appendChild(card);
  });

  el.songCount.textContent = `Total Songs : ${pm.dll.length}`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(str) { return escapeHtml(str); }

/* ------------------------------------------------------------------ *
   Rendering: DLL visualization panel
 * ------------------------------------------------------------------ */
function renderDLL() {
  const nodes = pm.dll.toArray();
  el.dllTrack.innerHTML = "";

  const headLabel = document.createElement("div");
  headLabel.className = "dll-end-label";
  headLabel.innerHTML = `<i class="fa-solid fa-flag"></i> HEAD`;
  el.dllTrack.appendChild(headLabel);

  if (!nodes.length) {
    const empty = document.createElement("div");
    empty.className = "dll-end-label";
    empty.textContent = "∅ empty list";
    el.dllTrack.appendChild(empty);
  }

  nodes.forEach((node, i) => {
    if (i > 0) {
      const arrow = document.createElement("i");
      arrow.className = "fa-solid fa-arrows-left-right dll-arrow";
      el.dllTrack.appendChild(arrow);
    }
    const box = document.createElement("div");
    box.className = "dll-node" + (node === pm.dll.current ? " is-current" : "");
    box.dataset.id = node.song.id;
    box.title = `prev: ${node.prev ? node.prev.song.name : "null"} · next: ${node.next ? node.next.song.name : "null"}`;
    box.innerHTML = `<img src="${node.song.cover}" alt=""><span>${escapeHtml(node.song.name)}</span>`;
    el.dllTrack.appendChild(box);
  });

  const tailLabel = document.createElement("div");
  tailLabel.className = "dll-end-label";
  tailLabel.innerHTML = `<i class="fa-solid fa-flag-checkered"></i> TAIL`;
  el.dllTrack.appendChild(tailLabel);
}

/* ------------------------------------------------------------------ *
   Rendering: stats dashboard
 * ------------------------------------------------------------------ */
function renderStats() {
  const s = pm.stats();
  const maxDur = 3600; // 1 hour scale reference for the bar
  const cards = [
    { icon: "music", label: "Total Songs", value: s.totalSongs },
    { icon: "play", label: "Currently Playing", value: s.currentlyPlaying, small: true },
    { icon: "clock", label: "Playlist Duration", value: fmtTime(s.playlistDuration), bar: Math.min(100, (s.playlistDuration / maxDur) * 100) },
    { icon: "heart", label: "Favorites", value: s.favorites, bar: s.totalSongs ? (s.favorites / s.totalSongs) * 100 : 0 },
    { icon: "clock-rotate-left", label: "Recently Played", value: s.recentlyPlayed },
    { icon: "cloud-arrow-up", label: "Uploads", value: s.uploads },
    { icon: "trash", label: "Deleted Songs", value: s.deleted },
    { icon: "chart-line", label: "Play Count", value: s.playCount },
  ];
  el.statsGrid.innerHTML = cards.map(c => `
    <div class="stat-card">
      <i class="fa-solid fa-${c.icon} stat-icon"></i>
      <div class="stat-value" style="${c.small ? "font-size:1rem;" : ""}">${c.value}</div>
      <div class="stat-label">${c.label}</div>
      ${c.bar !== undefined ? `<div class="stat-bar"><i style="width:${c.bar}%"></i></div>` : ""}
    </div>
  `).join("");
}

function renderAll() {
  renderGrid();
  renderDLL();
  renderStats();
  renderPlayerBar();
}

/* ------------------------------------------------------------------ *
   Player
 * ------------------------------------------------------------------ */
function loadCurrentIntoAudio({ autoplay = false } = {}) {
  const song = pm.dll.current?.song;
  if (!song) return;
  if (audio.src !== new URL(song.src, location.href).href) {
    audio.src = song.src;
  }
  if (autoplay) {
    audio.play().then(() => { state.isPlaying = true; updatePlayButton(); }).catch(() => {});
  }
}

function renderPlayerBar() {
  const song = pm.dll.current?.song;
  if (!song) {
    el.playerName.textContent = "Nothing playing";
    el.playerArtist.textContent = "Pick a song to start";
    el.playerCover.src = "images/default-cover.svg";
    return;
  }
  el.playerName.textContent = song.name;
  el.playerArtist.textContent = song.artist;
  el.playerCover.src = song.cover;
  el.playerFav.innerHTML = `<i class="fa-${song.favorite ? "solid" : "regular"} fa-heart"></i>`;
  el.playerFav.classList.toggle("active", song.favorite);
  updatePlayButton();
  updateRepeatButton();
}

function updatePlayButton() {
  el.btnPlay.innerHTML = `<i class="fa-solid ${state.isPlaying ? "fa-pause" : "fa-play"}"></i>`;
}
function updateRepeatButton() {
  const mode = pm.dll.repeatMode;
  el.btnRepeat.classList.toggle("active", mode !== "off");
  el.btnRepeat.innerHTML = mode === "one"
    ? '<i class="fa-solid fa-1"></i>'
    : '<i class="fa-solid fa-repeat"></i>';
  el.btnRepeat.title = { off: "Repeat: off", all: "Repeat: playlist", one: "Repeat: song" }[mode];
}

function playSongById(id) {
  const node = pm.dll.setCurrentById(id);
  if (!node) return;
  pm.dll.playCurrent();
  loadCurrentIntoAudio({ autoplay: true });
  renderAll();
}

function togglePlay() {
  if (!pm.dll.current) {
    if (pm.dll.head) playSongById(pm.dll.head.song.id);
    return;
  }
  if (state.isPlaying) {
    audio.pause();
    state.isPlaying = false;
  } else {
    if (!audio.src) loadCurrentIntoAudio();
    audio.play().catch(() => {});
    state.isPlaying = true;
  }
  updatePlayButton();
}

function next() {
  const song = pm.dll.playNext();
  if (!song) return;
  loadCurrentIntoAudio({ autoplay: state.isPlaying || true });
  renderAll();
}

function prev() {
  const song = pm.dll.playPrevious();
  if (!song) return;
  loadCurrentIntoAudio({ autoplay: state.isPlaying || true });
  renderAll();
}

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  el.progressFill.style.width = pct + "%";
  el.timeCurrent.textContent = fmtTime(audio.currentTime);
  el.timeRemaining.textContent = "-" + fmtTime(audio.duration - audio.currentTime);
});

audio.addEventListener("ended", () => {
  if (pm.dll.repeatMode === "one") {
    audio.currentTime = 0;
    audio.play();
    return;
  }
  if (pm.dll.current === pm.dll.tail && pm.dll.repeatMode === "off") {
    state.isPlaying = false;
    updatePlayButton();
    return;
  }
  next();
});

el.progressTrack.addEventListener("click", e => {
  if (!audio.duration) return;
  const rect = el.progressTrack.getBoundingClientRect();
  const pct = (e.clientX - rect.left) / rect.width;
  audio.currentTime = pct * audio.duration;
});

el.volumeTrack.addEventListener("click", e => {
  const rect = el.volumeTrack.getBoundingClientRect();
  const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  audio.volume = pct;
  el.volumeFill.style.width = pct * 100 + "%";
  audio.muted = false;
  el.btnMute.innerHTML = `<i class="fa-solid fa-volume-high"></i>`;
});

el.btnMute.addEventListener("click", () => {
  audio.muted = !audio.muted;
  el.btnMute.innerHTML = `<i class="fa-solid ${audio.muted ? "fa-volume-xmark" : "fa-volume-high"}"></i>`;
});

el.btnPlay.addEventListener("click", togglePlay);
el.btnNext.addEventListener("click", next);
el.btnPrev.addEventListener("click", prev);
el.btnRepeat.addEventListener("click", () => {
  pm.dll.cycleRepeatMode();
  updateRepeatButton();
  toast(`Repeat: ${pm.dll.repeatMode}`, "info");
});
function doShuffle() {
  if (!pm.dll.length) return;
  pm.dll.shuffle();
  renderAll();
  toast("Playlist shuffled — DLL pointers rebuilt", "success");
}
el.btnShuffleMini.addEventListener("click", doShuffle);
$("#btn-shuffle").addEventListener("click", doShuffle);

$("#btn-reverse").addEventListener("click", () => {
  if (!pm.dll.length) return;
  pm.dll.reverse();
  renderAll();
  toast("Playlist reversed — every prev/next pointer swapped", "success");
});

$("#btn-clear-all").addEventListener("click", () => {
  if (!pm.dll.length) return;
  openConfirm({
    title: "Delete entire playlist?",
    body: `This frees all ${pm.dll.length} nodes and resets head, tail, and current to null.`,
    onOk: () => {
      pm.deleteAll();
      audio.pause();
      audio.removeAttribute("src");
      state.isPlaying = false;
      renderAll();
      toast("Playlist cleared", "success");
    },
  });
});

el.playerFav.addEventListener("click", () => {
  const song = pm.dll.current?.song;
  if (!song) return;
  pm.dll.toggleFavorite(song.id);
  renderAll();
});

/* ------------------------------------------------------------------ *
   Card grid interactions (delegated)
 * ------------------------------------------------------------------ */
el.songGrid.addEventListener("click", e => {
  const btn = e.target.closest("button[data-action]");
  const card = e.target.closest(".song-card");
  if (!card) return;
  const id = card.dataset.id;

  if (btn) {
    const action = btn.dataset.action;
    if (action === "play") {
      if (pm.dll.current?.song.id === id) togglePlay();
      else playSongById(id);
    } else if (action === "favorite") {
      pm.dll.toggleFavorite(id);
      renderAll();
    } else if (action === "delete") {
      confirmDeleteSong(id);
    }
  } else {
    // click on card body (not a button) — play it
    if (pm.dll.current?.song.id === id) togglePlay();
    else playSongById(id);
  }
});

el.songGrid.addEventListener("contextmenu", e => {
  const card = e.target.closest(".song-card");
  if (!card) return;
  e.preventDefault();
  openContextMenu(e.clientX, e.clientY, card.dataset.id);
});

/* ------------------------------------------------------------------ *
   Context menu
 * ------------------------------------------------------------------ */
function openContextMenu(x, y, id) {
  state.contextSongId = id;
  el.contextMenu.style.left = Math.min(x, window.innerWidth - 200) + "px";
  el.contextMenu.style.top = Math.min(y, window.innerHeight - 260) + "px";
  el.contextMenu.classList.add("open");
}
document.addEventListener("click", e => {
  if (!e.target.closest("#context-menu")) el.contextMenu.classList.remove("open");
});
el.contextMenu.addEventListener("click", e => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = state.contextSongId;
  const song = pm.dll.findNodeById(id)?.song;
  if (!song) return;
  const action = btn.dataset.action;

  if (action === "play") playSongById(id);
  else if (action === "favorite") { pm.dll.toggleFavorite(id); renderAll(); }
  else if (action === "details") openDetails(song);
  else if (action === "rename") renameSong(song);
  else if (action === "share") { navigator.clipboard?.writeText(`${song.name} — ${song.artist} (via ModeSwings)`); toast("Share text copied to clipboard", "success"); }
  else if (action === "download") downloadSong(song);
  else if (action === "delete") confirmDeleteSong(id);

  el.contextMenu.classList.remove("open");
});

function renameSong(song) {
  const name = prompt("Rename song", song.name);
  if (name && name.trim()) {
    song.name = name.trim();
    renderAll();
    toast("Song renamed", "success");
  }
}

function downloadSong(song) {
  const a = document.createElement("a");
  a.href = song.src;
  a.download = song.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function openDetails(song) {
  el.detailsBody.innerHTML = `
    <h3>${escapeHtml(song.name)}</h3>
    <p class="hint">Song details &amp; node metadata</p>
    <div style="display:flex; gap:14px; align-items:center; margin:16px 0;">
      <img src="${song.cover}" style="width:64px;height:64px;border-radius:12px;object-fit:cover;">
      <div style="font-size:.85rem; color:var(--text-dim); line-height:1.7;">
        <div><strong style="color:var(--text)">Artist:</strong> ${escapeHtml(song.artist)}</div>
        <div><strong style="color:var(--text)">Album:</strong> ${escapeHtml(song.album)}</div>
        <div><strong style="color:var(--text)">Genre:</strong> ${escapeHtml(song.genre)}</div>
      </div>
    </div>
    <div style="font-size:.8rem; color:var(--text-dim); line-height:1.9; background:var(--card-hover); padding:12px 14px; border-radius:12px;">
      <div><strong style="color:var(--text)">Song ID:</strong> ${song.id}</div>
      <div><strong style="color:var(--text)">Duration:</strong> ${fmtTime(song.duration)}</div>
      <div><strong style="color:var(--text)">Play Count:</strong> ${song.playCount}</div>
      <div><strong style="color:var(--text)">Favorite:</strong> ${song.favorite ? "Yes" : "No"}</div>
    </div>
    <div class="modal-actions"><button class="btn primary" id="details-close">Close</button></div>
  `;
  el.detailsModal.classList.add("open");
  $("#details-close").addEventListener("click", () => el.detailsModal.classList.remove("open"));
}
el.detailsModal.addEventListener("click", e => { if (e.target === el.detailsModal) el.detailsModal.classList.remove("open"); });

/* ------------------------------------------------------------------ *
   Delete + confirm + undo
 * ------------------------------------------------------------------ */
function confirmDeleteSong(id) {
  const song = pm.dll.findNodeById(id)?.song;
  if (!song) return;
  openConfirm({
    title: `Delete "${song.name}"?`,
    body: "Its previous and next nodes will be reconnected. You can undo right after.",
    onOk: () => {
      const wasCurrent = pm.dll.current?.song.id === id;
      pm.deleteById(id);
      if (wasCurrent) {
        audio.pause();
        state.isPlaying = false;
        if (pm.dll.current) loadCurrentIntoAudio();
        else audio.removeAttribute("src");
      }
      renderAll();
      toast(`Deleted "${song.name}"`, "success", {
        actionLabel: "Undo",
        onAction: () => {
          pm.dll.undoDelete();
          renderAll();
          toast("Restored", "success");
        },
      });
    },
  });
}

let confirmOkHandler = null;
function openConfirm({ title, body, onOk }) {
  $("#confirm-title").textContent = title;
  el.confirmBody.textContent = body;
  el.confirmModal.classList.add("open");
  confirmOkHandler = onOk;
}
$("#confirm-ok").addEventListener("click", () => {
  confirmOkHandler?.();
  el.confirmModal.classList.remove("open");
});
$("#confirm-cancel").addEventListener("click", () => el.confirmModal.classList.remove("open"));
el.confirmModal.addEventListener("click", e => { if (e.target === el.confirmModal) el.confirmModal.classList.remove("open"); });

/* ------------------------------------------------------------------ *
   Recently Deleted (recycle bin) nav shortcut
 * ------------------------------------------------------------------ */
$("#nav-recycle").addEventListener("click", e => {
  e.preventDefault();
  const bin = pm.dll.recycled;
  if (!bin.length) { toast("Recycle bin is empty", "info"); return; }
  const last = bin[0].song;
  openConfirm({
    title: "Restore last deleted song?",
    body: `"${last.name}" will be reinserted at its original position.`,
    onOk: () => {
      pm.dll.undoDelete();
      renderAll();
      toast("Song restored", "success");
    },
  });
});

/* ------------------------------------------------------------------ *
   Search
 * ------------------------------------------------------------------ */
el.searchInput.addEventListener("input", e => {
  state.query = e.target.value;
  if (state.query && state.view !== "search") {
    state.view = "search";
    el.viewTitle.textContent = `Results for "${state.query}"`;
  } else if (!state.query) {
    state.view = "home";
    el.viewTitle.textContent = "Your Library";
  }
  renderGrid();
});

/* ------------------------------------------------------------------ *
   Sort chips
 * ------------------------------------------------------------------ */
$$("#sort-chips .chip[data-sort]").forEach(chip => {
  chip.addEventListener("click", () => {
    $$("#sort-chips .chip[data-sort]").forEach(c => c.classList.remove("active"));
    chip.classList.add("active");
    state.sort = chip.dataset.sort;
    pm.dll.sort(state.sort);
    renderAll();
  });
});

/* ------------------------------------------------------------------ *
   Sidebar nav / views
 * ------------------------------------------------------------------ */
const viewTitles = {
  home: "Your Library",
  library: "Library",
  favorites: "Liked Songs",
  recent: "Recently Played",
  stats: "Statistics",
  settings: "Settings",
};

$$(".nav-item[data-view]").forEach(item => {
  item.addEventListener("click", e => {
    e.preventDefault();
    $$(".nav-item").forEach(n => n.classList.remove("active"));
    item.classList.add("active");
    state.view = item.dataset.view;
    el.viewTitle.textContent = viewTitles[state.view] || "Your Library";
    document.getElementById("stats-section").style.display = state.view === "stats" ? "block" : (state.view === "settings" ? "none" : "block");
    document.getElementById("song-section").style.display = state.view === "settings" ? "none" : "block";
    renderGrid();
    if (window.innerWidth <= 900) el.sidebar.classList.remove("open");
  });
});

$("#btn-menu-toggle").addEventListener("click", () => el.sidebar.classList.toggle("open"));

/* ------------------------------------------------------------------ *
   Upload modal + drag & drop + file input
 * ------------------------------------------------------------------ */
function openUpload() { el.uploadModal.classList.add("open"); }
function closeUpload() { el.uploadModal.classList.remove("open"); }
$("#btn-upload").addEventListener("click", openUpload);
$("#btn-empty-upload").addEventListener("click", openUpload);
$("#upload-cancel").addEventListener("click", closeUpload);
el.uploadModal.addEventListener("click", e => { if (e.target === el.uploadModal) closeUpload(); });

el.dropzone.addEventListener("click", () => el.fileInput.click());
el.fileInput.addEventListener("change", () => { handleFiles(el.fileInput.files); el.fileInput.value = ""; });

["dragenter", "dragover"].forEach(evt => el.dropzone.addEventListener(evt, e => {
  e.preventDefault(); el.dropzone.classList.add("drag");
}));
["dragleave", "drop"].forEach(evt => el.dropzone.addEventListener(evt, e => {
  e.preventDefault(); el.dropzone.classList.remove("drag");
}));
el.dropzone.addEventListener("drop", e => handleFiles(e.dataTransfer.files));

function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;
  files.forEach(file => {
    try {
      const song = pm.uploadFile(file);
      // resolve real duration once the browser reads the file's metadata
      const probe = new Audio(song.src);
      probe.addEventListener("loadedmetadata", () => {
        song.duration = probe.duration || song.duration;
        renderGrid();
      });
      toast(`"${song.name}" added to playlist`, "success");
    } catch (err) {
      if (err.message === "duplicate") toast(`Duplicate: that song is already in your playlist`, "error");
      else toast(err.message, "error");
    }
  });
  renderAll();
  closeUpload();
}

$("#btn-create-playlist").addEventListener("click", () => {
  toast("Give it a spin — this demo keeps everything in one live playlist,\nbut every song here is a real DLL node you can reorder.", "info");
});

/* ------------------------------------------------------------------ *
   Keyboard shortcuts
 * ------------------------------------------------------------------ */
document.addEventListener("keydown", e => {
  const tag = document.activeElement.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA";

  if (e.code === "Space" && !typing) { e.preventDefault(); togglePlay(); }
  else if (e.code === "ArrowLeft" && !typing) { prev(); }
  else if (e.code === "ArrowRight" && !typing) { next(); }
  else if (e.code === "Delete" && !typing && pm.dll.current) { confirmDeleteSong(pm.dll.current.song.id); }
  else if (e.ctrlKey && e.key.toLowerCase() === "f") { e.preventDefault(); el.searchInput.focus(); }
  else if (e.ctrlKey && e.key.toLowerCase() === "u") { e.preventDefault(); openUpload(); }
  else if (e.key === "Escape") {
    el.uploadModal.classList.remove("open");
    el.detailsModal.classList.remove("open");
    el.confirmModal.classList.remove("open");
    el.contextMenu.classList.remove("open");
  }
});

/* ------------------------------------------------------------------ *
   Dark / light mode toggle (bonus)
 * ------------------------------------------------------------------ */
$("#btn-mode-toggle").addEventListener("click", () => {
  document.body.classList.toggle("light-mode");
  const isLight = document.body.classList.contains("light-mode");
  $("#btn-mode-toggle").innerHTML = `<i class="fa-solid fa-${isLight ? "sun" : "moon"}"></i>`;
  toast(isLight ? "Light mode on" : "Dark mode on", "info");
});

/* ------------------------------------------------------------------ *
   Sleep timer (bonus)
 * ------------------------------------------------------------------ */
$("#btn-timer").addEventListener("click", () => {
  if (state.sleepTimer) {
    clearTimeout(state.sleepTimer);
    state.sleepTimer = null;
    $("#btn-timer").classList.remove("active");
    toast("Sleep timer cancelled", "info");
    return;
  }
  const mins = prompt("Pause playback after how many minutes?", "15");
  const n = parseFloat(mins);
  if (!n || n <= 0) return;
  $("#btn-timer").classList.add("active");
  toast(`Sleep timer set for ${n} min`, "success");
  state.sleepTimer = setTimeout(() => {
    audio.pause();
    state.isPlaying = false;
    updatePlayButton();
    $("#btn-timer").classList.remove("active");
    state.sleepTimer = null;
    toast("Sleep timer: playback paused", "info");
  }, n * 60 * 1000);
});

/* ------------------------------------------------------------------ *
   Lyrics popup (bonus) — placeholder, no external lyric API/network
 * ------------------------------------------------------------------ */
function openLyrics() {
  const song = pm.dll.current?.song;
  el.detailsBody.innerHTML = `
    <h3><i class="fa-solid fa-align-left"></i> Lyrics</h3>
    <p class="hint">${song ? escapeHtml(song.name) + " — " + escapeHtml(song.artist) : "Nothing playing"}</p>
    <div style="background:var(--card-hover); border-radius:12px; padding:18px; font-size:.85rem; color:var(--text-dim); line-height:1.8; max-height:240px; overflow-y:auto;">
      ${song ? "Lyrics aren't bundled with this demo playlist yet — connect a lyrics provider to light this panel up." : "Play a track first."}
    </div>
    <div class="modal-actions"><button class="btn primary" id="details-close">Close</button></div>
  `;
  el.detailsModal.classList.add("open");
  $("#details-close").addEventListener("click", () => el.detailsModal.classList.remove("open"));
}
$("#btn-lyrics").addEventListener("click", openLyrics);

/* ------------------------------------------------------------------ *
   Queue popover (bonus, reuses details modal as a lightweight list)
 * ------------------------------------------------------------------ */
function openQueue() {
  const upcoming = [];
  let node = pm.dll.current?.next;
  while (node && upcoming.length < 10) { upcoming.push(node.song); node = node.next; }
  el.detailsBody.innerHTML = `
    <h3><i class="fa-solid fa-list"></i> Up Next</h3>
    <p class="hint">Walking <code>current.next</code> down the list</p>
    <div style="display:flex; flex-direction:column; gap:8px; max-height:260px; overflow-y:auto;">
      ${upcoming.length ? upcoming.map(s => `
        <div style="display:flex; align-items:center; gap:10px; background:var(--card-hover); padding:8px 10px; border-radius:10px;">
          <img src="${s.cover}" style="width:34px;height:34px;border-radius:8px;object-fit:cover;">
          <div style="font-size:.8rem;"><div>${escapeHtml(s.name)}</div><div style="color:var(--text-dim)">${escapeHtml(s.artist)}</div></div>
        </div>`).join("") : `<p class="hint">End of playlist${pm.dll.repeatMode === "all" ? " — loops back to head" : ""}.</p>`}
    </div>
    <div class="modal-actions"><button class="btn primary" id="details-close">Close</button></div>
  `;
  el.detailsModal.classList.add("open");
  $("#details-close").addEventListener("click", () => el.detailsModal.classList.remove("open"));
}
$("#btn-queue").addEventListener("click", openQueue);
$("#btn-queue-2").addEventListener("click", openQueue);

/* ------------------------------------------------------------------ *
   DLL node click → jump playback to that node
 * ------------------------------------------------------------------ */
el.dllTrack.addEventListener("click", e => {
  const node = e.target.closest(".dll-node");
  if (node) playSongById(node.dataset.id);
});

/* ------------------------------------------------------------------ *
   Floating music notes in the hero
 * ------------------------------------------------------------------ */
(function seedNotes() {
  const field = $("#notes-field");
  const glyphs = ["\uf001", "\uf001", "\uf025", "\uf3b5"]; // fa music glyphs
  for (let i = 0; i < 10; i++) {
    const n = document.createElement("i");
    n.className = "fa-solid fa-music note";
    n.style.left = Math.random() * 100 + "%";
    n.style.bottom = "-20px";
    n.style.fontSize = (1 + Math.random() * 1.2) + "rem";
    n.style.animationDelay = (Math.random() * 9) + "s";
    n.style.animationDuration = (7 + Math.random() * 5) + "s";
    field.appendChild(n);
  }
})();

/* ------------------------------------------------------------------ *
   Boot
 * ------------------------------------------------------------------ */
window.addEventListener("load", () => {
  setTimeout(() => el.loading.classList.add("hidden"), 600);
});

renderAll();
