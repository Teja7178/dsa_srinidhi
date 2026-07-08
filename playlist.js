/* ==========================================================================
   playlist.js
   Wraps the raw DoublyLinkedList with app-facing conveniences: seed data,
   uploads, stats, deleted-song counters. UI code (script.js) talks to this
   layer; this layer talks to the DLL. Keeps dll.js a clean, reusable,
   textbook data structure with zero UI knowledge.
   ========================================================================== */

class PlaylistManager {
  constructor() {
    this.dll = new DoublyLinkedList();
    this.deletedCount = 0;
    this.uploadCount = 0;
  }

  /** Seed the playlist with demo tracks so the app is never empty on load. */
  seed(sampleTracks) {
    sampleTracks.forEach(t => this.dll.addSong(t));
    this.dll.current = this.dll.head;
  }

  /** Handle a File chosen via the upload input or drag-and-drop. */
  uploadFile(file) {
    const okTypes = ["audio/mpeg", "audio/wav", "audio/ogg", "audio/x-wav", "audio/wave"];
    const ext = file.name.split(".").pop().toLowerCase();
    const okExt = ["mp3", "wav", "ogg"];
    if (!okTypes.includes(file.type) && !okExt.includes(ext)) {
      throw new Error("Unsupported format. Please upload MP3, WAV, or OGG.");
    }

    // Duplicate warning: same file name already in the playlist
    const dup = this.dll.toArray().some(n => n.song.name.toLowerCase() === this._niceName(file.name).toLowerCase());
    if (dup) {
      throw new Error("duplicate");
    }

    const url = URL.createObjectURL(file);
    const song = new Song({
      id: this.dll._nextId(),
      name: this._niceName(file.name),
      artist: "Unknown Artist",
      album: "Uploads",
      genre: "Uploaded",
      duration: 0, // resolved once metadata loads, see script.js
      src: url,
      cover: "images/default-cover.svg",
    });

    this.dll.addSong(song);
    this.uploadCount++;
    return song;
  }

  _niceName(filename) {
    return filename.replace(/\.(mp3|wav|ogg)$/i, "").replace(/[_-]+/g, " ");
  }

  deleteById(id) {
    const ok = this.dll.deleteById(id);
    if (ok) this.deletedCount++;
    return ok;
  }

  deleteByName(name) {
    const ok = this.dll.deleteByName(name);
    if (ok) this.deletedCount++;
    return ok;
  }

  deleteFirst() {
    const ok = this.dll.deleteFirst();
    if (ok) this.deletedCount++;
    return ok;
  }

  deleteLast() {
    const ok = this.dll.deleteLast();
    if (ok) this.deletedCount++;
    return ok;
  }

  deleteAll() {
    this.deletedCount += this.dll.length;
    this.dll.deletePlaylist();
  }

  /* -------------------------------------------------------------- *
   *  Statistics Dashboard numbers
   * -------------------------------------------------------------- */
  stats() {
    const songs = this.dll.toArray().map(n => n.song);
    const totalDuration = songs.reduce((sum, s) => sum + (s.duration || 0), 0);
    const totalPlays = songs.reduce((sum, s) => sum + s.playCount, 0);
    return {
      totalSongs: this.dll.length,
      currentlyPlaying: this.dll.current ? this.dll.current.song.name : "—",
      playlistDuration: totalDuration,
      favorites: songs.filter(s => s.favorite).length,
      recentlyPlayed: this.dll.history.length,
      uploads: this.uploadCount,
      deleted: this.deletedCount,
      playCount: totalPlays,
    };
  }
}

window.PlaylistManager = PlaylistManager;

/* ============================================================== *
 *  Sample seed data — five demo tracks with real, generated audio
 *  (short synthesized tones) so playback works out of the box.
 * ============================================================== */
window.SAMPLE_TRACKS = [
  { name: "Midnight Echoes", artist: "Lumen Wave", album: "Afterglow", genre: "Synthwave", duration: 6, src: "songs/track1.wav", cover: "images/album1.svg" },
  { name: "Solar Drift", artist: "Kite & Static", album: "Afterglow", genre: "Chillwave", duration: 6, src: "songs/track2.wav", cover: "images/album2.svg" },
  { name: "Neon Rainfall", artist: "Aria Volt", album: "Signal", genre: "Electropop", duration: 6, src: "songs/track3.wav", cover: "images/album3.svg" },
  { name: "Velvet Horizon", artist: "The Quiet Machines", album: "Signal", genre: "Ambient", duration: 6, src: "songs/track4.wav", cover: "images/album4.svg" },
  { name: "Glass Parade", artist: "Nova Ember", album: "Prism", genre: "Indie Electronic", duration: 6, src: "songs/track5.wav", cover: "images/album5.svg" },
];
