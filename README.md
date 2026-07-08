# ModeSwings 🎧
**Every Mood. Every Swing.**

A Spotify-inspired music streaming interface whose entire playlist — playback order, "now playing" cursor, insertions, deletions, shuffle, reverse, sort — is implemented on a hand-written **Doubly Linked List**. No array ever represents playback order; everything is pointer surgery on `Node.prev` / `Node.next`.

---

## Quick start

**Option A — open directly (no backend needed):**

Just open `index.html` in a browser. Everything (playlist engine, sample tracks, uploads via `URL.createObjectURL`) runs client-side.

**Option B — run the Node/Express server:**

```bash
npm install
npm start
# visit http://localhost:3000
```

The server serves the static frontend and offers a small REST API (`/api/songs`) that persists uploaded-song *metadata* to `data.json`. The playlist's traversal/ordering logic still lives entirely in the browser's `DoublyLinkedList`.

---

## Folder structure

```
ModeSwings/
├── index.html        # App shell: sidebar, hero, DLL panel, grid, player
├── style.css          # Dark premium theme, glassmorphism, animations
├── dll.js             # Song / Node / DoublyLinkedList classes (the DSA core)
├── playlist.js        # App-level wrapper: seed data, uploads, stats
├── script.js          # All DOM wiring / UI logic
├── server.js           # Express static server + upload API
├── package.json
├── songs/              # Sample generated audio (5 short demo tracks)
├── images/             # Generated album-art placeholders
├── uploads/             # Where server-side uploads land
├── assets/
└── README.md
```

---

## The Doubly Linked List, in detail

Every song is a `Node` wrapping a `Song` payload:

```js
class Song {
  constructor({ id, name, artist, album, genre, duration, src, cover }) { ... }
}
class Node {
  constructor(song) {
    this.song = song;
    this.prev = null;
    this.next = null;
  }
}
```

`DoublyLinkedList` keeps `head`, `tail`, and a `current` pointer ("now playing"), plus `length`, playback `history`, and a small `recycled` stack that powers **Undo Delete**.

| # | Operation | Method | How it touches the list |
|---|-----------|--------|--------------------------|
| 1 | Add Song | `addSong()` | New node linked after `tail`; `tail` pointer advances |
| 2 | Delete Song | `deleteNode()` / `deleteFirst()` / `deleteLast()` / `deleteByName()` | Splices the node out, reconnects `prev.next` ↔ `next.prev` |
| 3 | Play Next | `playNext()` | `current = current.next \|\| head` (wraps around) |
| 4 | Play Previous | `playPrevious()` | `current = current.prev \|\| tail` (wraps around) |
| 5 | Current Song | `playCurrent()` | Reads `current.song`, bumps play count, pushes to history |
| 6 | Shuffle | `shuffle()` | Fisher–Yates on a snapshot array, then `_relink()` rebuilds every pointer |
| 7/8 | Repeat Song / Playlist | `cycleRepeatMode()` | Cycles `off → all → one`; consulted by `playNext()`/`ended` handler |
| 9 | Favorite | `toggleFavorite()` | Flags the node's song; no structural change |
| 10 | Recently Played | `_pushHistory()` | Maintains a bounded history stack |
| 11 | Playlist Count | `countSongs()` / `length` | Incremented/decremented on every insert/delete |
| 12 | Search | `search()` | Linear traversal, filters by name/artist/album/genre |
| 13 | Sort | `sort()` | Snapshots nodes, sorts the snapshot, `_relink()` rewires the DLL to match |
| 14 | Reverse | `reverse()` | Walks the list swapping every `node.prev` ↔ `node.next`, then swaps `head`/`tail` |
| 15 | Delete Playlist | `deletePlaylist()` | Walks the list nulling every pointer, then resets `head`/`tail`/`current`/`length` |

Open the **DLL Visualizer** panel in the app to watch `head ↔ … ↔ tail` update live as you add, delete, shuffle, sort, or reverse — the current node glows with a purple ring.

---

## Features implemented

- Sidebar navigation (Home, Search, Library, Liked Songs, Recently Played, Statistics, Settings)
- Song cards with art, name, artist, duration, play/favorite/delete
- Full bottom player: progress bar, time, play/pause/prev/next, shuffle, repeat (off/all/one), volume, mute, queue, lyrics
- Drag-and-drop **and** click-to-browse upload (MP3/WAV/OGG), with duplicate detection and format validation
- Live search across song/artist/album/genre
- Sort chips: Recently Added, Alphabetical, Duration, Artist, Favorites
- Shuffle and Reverse that visibly rebuild the DLL
- Statistics dashboard: total songs, currently playing, playlist duration, favorites, recently played, uploads, deleted songs, play count (with animated bars)
- Right-click context menu: Play, Favorite, Details, Rename, Share, Download, Delete
- Keyboard shortcuts: Space, ←/→, Delete, Ctrl+F, Ctrl+U, Esc
- Toast notifications, including **Undo Delete**
- Recently Deleted / recycle bin
- Empty-playlist state with call-to-action
- Dark/light mode toggle, sleep timer
- Responsive layout with a slide-out sidebar on mobile

## Notes on audio

The five seeded tracks are short synthesized tones generated at build time (see `songs/track*.wav`) purely so playback works offline, out of the box, with no external dependencies or copyrighted material. Upload your own MP3/WAV/OGG files to hear the player with real music.
