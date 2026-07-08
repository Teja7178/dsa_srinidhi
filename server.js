/* ==========================================================================
   server.js
   Minimal Node.js + Express backend for ModeSwings.
   - Serves the static frontend (index.html, style.css, script.js, dll.js…)
   - Accepts uploaded audio files and stores them under /uploads
   - Persists song metadata to data.json (a tiny flat-file "database")

   The playlist's *ordering and traversal logic* stays entirely on the
   client inside the Doubly Linked List (dll.js). This server only needs
   to remember which songs exist between visits.
   ========================================================================== */

const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");
const UPLOAD_DIR = path.join(__dirname, "uploads");

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify({ songs: [] }, null, 2));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const ALLOWED = new Set(["audio/mpeg", "audio/wav", "audio/x-wav", "audio/wave", "audio/ogg"]);
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

app.use(express.json());
app.use(express.static(__dirname)); // serves index.html, style.css, script.js, dll.js, playlist.js, songs/, images/

function readDB() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
}
function writeDB(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

/* GET /api/songs — list persisted song metadata */
app.get("/api/songs", (req, res) => {
  res.json(readDB().songs);
});

/* POST /api/songs/upload — multipart upload, appends metadata to data.json.
   The client is still responsible for inserting the returned song as a new
   tail node in its DoublyLinkedList — the server never reorders anything. */
app.post("/api/songs/upload", upload.single("audio"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Unsupported format. Use MP3, WAV, or OGG." });

  const db = readDB();
  const song = {
    id: "s" + Date.now(),
    name: (req.body.name || req.file.originalname).replace(/\.(mp3|wav|ogg)$/i, ""),
    artist: req.body.artist || "Unknown Artist",
    album: req.body.album || "Uploads",
    genre: req.body.genre || "Uploaded",
    duration: Number(req.body.duration) || 0,
    src: `/uploads/${req.file.filename}`,
    cover: req.body.cover || "/images/default-cover.svg",
  };
  db.songs.push(song);
  writeDB(db);
  res.status(201).json(song);
});

/* DELETE /api/songs/:id — remove a song's metadata (and its file) */
app.delete("/api/songs/:id", (req, res) => {
  const db = readDB();
  const song = db.songs.find(s => s.id === req.params.id);
  if (!song) return res.status(404).json({ error: "Song not found" });

  db.songs = db.songs.filter(s => s.id !== req.params.id);
  writeDB(db);

  if (song.src.startsWith("/uploads/")) {
    const filePath = path.join(__dirname, song.src);
    fs.unlink(filePath, () => {}); // best-effort cleanup
  }
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`ModeSwings server running at http://localhost:${PORT}`);
});
