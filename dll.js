/* ==========================================================================
   dll.js
   The entire ModeSwings playlist engine, implemented on a Doubly Linked List.
   No array is ever used to represent playback order — every traversal,
   insertion, and deletion below is pure DLL pointer surgery.
   ========================================================================== */

/** A Song is the payload carried by every node. */
class Song {
  constructor({ id, name, artist, album = "Unknown Album", genre = "Unknown", duration, src, cover }) {
    this.id = id;                 // Song ID
    this.name = name;             // Song Name
    this.artist = artist;         // Artist
    this.album = album;           // Album
    this.genre = genre;           // Genre (used by search/sort)
    this.duration = duration;     // Duration, in seconds
    this.src = src;               // Audio File Path
    this.cover = cover;           // Album Image
    this.favorite = false;        // Favorite flag
    this.playCount = 0;           // Play Count
    this.addedAt = Date.now();    // For "Recently Added" sort
  }
}

/** A Node wraps a Song with prev/next pointers. */
class Node {
  constructor(song) {
    this.song = song;
    this.prev = null;   // Previous Pointer
    this.next = null;   // Next Pointer
  }
}

/**
 * DoublyLinkedList — the single source of truth for playback order.
 * head/tail bound the list, `current` is the "now playing" pointer.
 */
class DoublyLinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this.current = null;   // Current Pointer
    this.length = 0;       // Playlist Count
    this.repeatMode = "off";   // off | one | all
    this.history = [];         // Recently Played stack (most recent first)
    this.recycled = [];        // Recently Deleted (Recycle Bin) — for Undo Delete
    this._idSeq = 1;
  }

  /* ---------------------------------------------------------------- *
   *  1. ADD SONG — creates a new node and inserts it at the tail
   * ---------------------------------------------------------------- */
  addSong(songData) {
    const song = songData instanceof Song ? songData : new Song({ id: this._nextId(), ...songData });
    const node = new Node(song);

    if (!this.head) {
      // Empty list: node becomes both head and tail
      this.head = node;
      this.tail = node;
      this.current = node;
    } else {
      // Link the new node after the current tail
      node.prev = this.tail;
      this.tail.next = node;
      this.tail = node;
    }
    this.length++;
    return node;
  }

  _nextId() {
    return "s" + this._idSeq++;
  }

  /* ---------------------------------------------------------------- *
   *  2. DELETE SONG — three flavors, all pure pointer reconnection
   * ---------------------------------------------------------------- */

  /** Delete an arbitrary node, reconnecting its neighbors. */
  deleteNode(node) {
    if (!node) return false;

    // Track for the recycle bin / undo
    this.recycled.unshift({ song: node.song, prevId: node.prev?.song.id ?? null, nextId: node.next?.song.id ?? null });
    if (this.recycled.length > 20) this.recycled.pop();

    const { prev, next } = node;

    if (prev) prev.next = next; else this.head = next;      // node was head
    if (next) next.prev = prev; else this.tail = prev;      // node was tail

    if (this.current === node) {
      // Move the play cursor sensibly: prefer next, fall back to prev
      this.current = next || prev || null;
    }

    node.prev = null;
    node.next = null;
    this.length--;
    // purge from history
    this.history = this.history.filter(s => s.id !== node.song.id);
    return true;
  }

  deleteFirst() {
    return this.deleteNode(this.head);
  }

  deleteLast() {
    return this.deleteNode(this.tail);
  }

  deleteByName(name) {
    const node = this.findNodeByName(name);
    return node ? this.deleteNode(node) : false;
  }

  deleteById(id) {
    const node = this.findNodeById(id);
    return node ? this.deleteNode(node) : false;
  }

  /* ---------------------------------------------------------------- *
   *  15. DELETE ENTIRE PLAYLIST — free every node
   * ---------------------------------------------------------------- */
  deletePlaylist() {
    // Explicitly break every link so nothing is reachable (GC-friendly,
    // and demonstrates "freeing" every node as required by the spec).
    let node = this.head;
    while (node) {
      const next = node.next;
      node.prev = null;
      node.next = null;
      node = next;
    }
    this.head = null;
    this.tail = null;
    this.current = null;
    this.length = 0;
    this.history = [];
  }

  /* ---------------------------------------------------------------- *
   *  Traversal helpers
   * ---------------------------------------------------------------- */
  findNodeById(id) {
    let node = this.head;
    while (node) {
      if (node.song.id === id) return node;
      node = node.next;
    }
    return null;
  }

  findNodeByName(name) {
    let node = this.head;
    const target = name.trim().toLowerCase();
    while (node) {
      if (node.song.name.toLowerCase() === target) return node;
      node = node.next;
    }
    return null;
  }

  toArray() {
    const out = [];
    let node = this.head;
    while (node) {
      out.push(node);
      node = node.next;
    }
    return out;
  }

  /* ---------------------------------------------------------------- *
   *  3 & 4. PLAY NEXT / PLAY PREVIOUS — pointer traversal w/ wraparound
   * ---------------------------------------------------------------- */
  playNext() {
    if (!this.current) return null;
    if (this.repeatMode === "one") return this.playCurrent();

    this.current = this.current.next ? this.current.next : this.head; // wrap to first
    return this.playCurrent();
  }

  playPrevious() {
    if (!this.current) return null;
    if (this.repeatMode === "one") return this.playCurrent();

    this.current = this.current.prev ? this.current.prev : this.tail; // wrap to last
    return this.playCurrent();
  }

  /* ---------------------------------------------------------------- *
   *  5. CURRENT SONG
   * ---------------------------------------------------------------- */
  playCurrent() {
    if (!this.current) return null;
    const song = this.current.song;
    song.playCount++;
    this._pushHistory(song);
    return song;
  }

  setCurrentById(id) {
    const node = this.findNodeById(id);
    if (node) this.current = node;
    return node;
  }

  /* ---------------------------------------------------------------- *
   *  10. RECENTLY PLAYED
   * ---------------------------------------------------------------- */
  _pushHistory(song) {
    this.history = this.history.filter(s => s.id !== song.id);
    this.history.unshift(song);
    if (this.history.length > 50) this.history.pop();
  }

  /* ---------------------------------------------------------------- *
   *  6. SHUFFLE — Fisher–Yates on the songs, then re-link the DLL
   * ---------------------------------------------------------------- */
  shuffle() {
    const nodes = this.toArray();
    const currentId = this.current?.song.id ?? null;

    for (let i = nodes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nodes[i], nodes[j]] = [nodes[j], nodes[i]];
    }

    this._relink(nodes);
    if (currentId) this.setCurrentById(currentId);
  }

  /** Rebuild every prev/next pointer from an ordered array of nodes. */
  _relink(nodes) {
    this.head = nodes[0] || null;
    this.tail = nodes[nodes.length - 1] || null;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].prev = nodes[i - 1] || null;
      nodes[i].next = nodes[i + 1] || null;
    }
  }

  /* ---------------------------------------------------------------- *
   *  7 & 8. REPEAT SONG / REPEAT PLAYLIST
   * ---------------------------------------------------------------- */
  cycleRepeatMode() {
    this.repeatMode = { off: "all", all: "one", one: "off" }[this.repeatMode];
    return this.repeatMode;
  }

  /* ---------------------------------------------------------------- *
   *  9. FAVORITE SONG
   * ---------------------------------------------------------------- */
  toggleFavorite(id) {
    const node = this.findNodeById(id);
    if (!node) return null;
    node.song.favorite = !node.song.favorite;
    return node.song;
  }

  getFavorites() {
    return this.toArray().filter(n => n.song.favorite).map(n => n.song);
  }

  /* ---------------------------------------------------------------- *
   *  12. SEARCH SONG — linear scan across name/artist/album/genre
   * ---------------------------------------------------------------- */
  search(query) {
    const q = query.trim().toLowerCase();
    if (!q) return this.toArray().map(n => n.song);
    return this.toArray()
      .map(n => n.song)
      .filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.album.toLowerCase().includes(q) ||
        s.genre.toLowerCase().includes(q)
      );
  }

  /* ---------------------------------------------------------------- *
   *  13. SORT SONGS — reorders the underlying DLL itself
   * ---------------------------------------------------------------- */
  sort(criteria) {
    const nodes = this.toArray();
    const currentId = this.current?.song.id ?? null;

    const comparators = {
      alphabetical: (a, b) => a.song.name.localeCompare(b.song.name),
      recent: (a, b) => b.song.addedAt - a.song.addedAt,
      duration: (a, b) => a.song.duration - b.song.duration,
      artist: (a, b) => a.song.artist.localeCompare(b.song.artist),
      favorites: (a, b) => Number(b.song.favorite) - Number(a.song.favorite),
    };

    nodes.sort(comparators[criteria] || comparators.alphabetical);
    this._relink(nodes);
    if (currentId) this.setCurrentById(currentId);
  }

  /* ---------------------------------------------------------------- *
   *  14. REVERSE PLAYLIST — swap every prev/next pointer in place
   * ---------------------------------------------------------------- */
  reverse() {
    let node = this.head;
    let temp = null;
    while (node) {
      temp = node.prev;
      node.prev = node.next;
      node.next = temp;
      node = node.prev; // "prev" is now the old "next"
    }
    temp = this.head;
    this.head = this.tail;
    this.tail = temp;
  }

  /* ---------------------------------------------------------------- *
   *  11. PLAYLIST COUNT
   * ---------------------------------------------------------------- */
  countSongs() {
    return this.length;
  }

  /* ---------------------------------------------------------------- *
   *  Undo Delete (bonus) — restore the most recently removed node
   * ---------------------------------------------------------------- */
  undoDelete() {
    const entry = this.recycled.shift();
    if (!entry) return null;
    const node = new Node(entry.song);

    const prevNode = entry.prevId ? this.findNodeById(entry.prevId) : null;
    const nextNode = entry.nextId ? this.findNodeById(entry.nextId) : null;

    if (prevNode) {
      node.prev = prevNode;
      node.next = prevNode.next;
      if (prevNode.next) prevNode.next.prev = node;
      prevNode.next = node;
      if (this.tail === prevNode) this.tail = node;
    } else if (nextNode) {
      node.next = nextNode;
      node.prev = nextNode.prev;
      if (nextNode.prev) nextNode.prev.next = node;
      nextNode.prev = node;
      if (this.head === nextNode) this.head = node;
    } else {
      // list was emptied — this becomes the whole playlist again
      this.head = node;
      this.tail = node;
      this.current = node;
    }
    this.length++;
    return node.song;
  }
}

// Expose to the rest of the app (no module bundler — plain <script> tags)
window.Song = Song;
window.Node = Node;
window.DoublyLinkedList = DoublyLinkedList;
