const path = require("path");
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const { initDb, get, all, run } = require("./db");

const os = require("os");
const app = express();
const PORT = process.env.PORT || 5173;
const HOST = "0.0.0.0";

const getLanIp = () => {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "localhost";
};

app.use(express.json({ limit: "1mb" }));
app.use(
  session({
    secret: "quegame-local-secret",
    resave: false,
    saveUninitialized: false,
  })
);

app.use(express.static(path.join(__dirname, "public")));

const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ error: "auth_required" });
  }
  return next();
};

app.get("/api/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

app.post("/api/register", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "missing_fields" });
  }
  if (username.toLowerCase() === "quezi228") {
    return res.status(400).json({ error: "reserved_username" });
  }
  if (username.length < 3 || password.length < 4) {
    return res.status(400).json({ error: "too_short" });
  }
  const existing = await get("SELECT id FROM users WHERE username = ?", [username]);
  if (existing) {
    return res.status(409).json({ error: "user_exists" });
  }
  const hash = await bcrypt.hash(password, 10);
  const now = Date.now();
  const result = await run(
    "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
    [username, hash, now]
  );
  req.session.user = { id: result.lastID, username };
  res.json({ ok: true, user: req.session.user });
});

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "missing_fields" });
  }
  const user = await get("SELECT * FROM users WHERE username = ?", [username]);
  if (!user) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  req.session.user = { id: user.id, username: user.username };
  res.json({ ok: true, user: req.session.user });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get("/api/leaderboard", async (req, res) => {
  const topUser = await get(
    `SELECT users.username, scores.score
     FROM users
     JOIN scores ON scores.user_id = users.id
     WHERE users.username = ?`,
    ["quezi228"]
  );
  const others = await all(
    `SELECT users.username, scores.score
     FROM users
     JOIN scores ON scores.user_id = users.id
     WHERE users.username != ?
     ORDER BY scores.score DESC
     LIMIT 9`,
    ["quezi228"]
  );
  const leaderboard = [];
  if (topUser) leaderboard.push(topUser);
  leaderboard.push(...others);
  res.json({ leaderboard });
});

app.post("/api/score", requireAuth, async (req, res) => {
  const { score } = req.body || {};
  const value = Number(score);
  if (!Number.isFinite(value) || value < 0) {
    return res.status(400).json({ error: "invalid_score" });
  }
  const username = req.session.user.username;
  if (username === "quezi228") {
    return res.json({ ok: true, locked: true });
  }
  const user = await get("SELECT id FROM users WHERE id = ?", [req.session.user.id]);
  if (!user) {
    return res.status(401).json({ error: "auth_required" });
  }
  const now = Date.now();
  const existing = await get("SELECT score FROM scores WHERE user_id = ?", [user.id]);
  if (!existing || value > existing.score) {
    await run(
      `INSERT INTO scores (user_id, score, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at;`,
      [user.id, Math.floor(value), now]
    );
  }
  res.json({ ok: true });
});

app.get("/api/chat", requireAuth, async (req, res) => {
  const room = req.query.room === "bugs" ? "bugs" : "general";
  const since = Number(req.query.since || 0);
  const messages = await all(
    `SELECT chats.id, chats.message, chats.created_at, users.username
     FROM chats
     JOIN users ON users.id = chats.user_id
     WHERE chats.room = ? AND chats.created_at > ?
     ORDER BY chats.created_at ASC
     LIMIT 100`,
    [room, since]
  );
  res.json({ messages });
});

app.post("/api/chat", requireAuth, async (req, res) => {
  const room = req.body.room === "bugs" ? "bugs" : "general";
  const message = String(req.body.message || "").trim();
  if (!message || message.length > 400) {
    return res.status(400).json({ error: "invalid_message" });
  }
  const now = Date.now();
  await run(
    "INSERT INTO chats (room, user_id, message, created_at) VALUES (?, ?, ?, ?)",
    [room, req.session.user.id, message, now]
  );
  res.json({ ok: true, created_at: now });
});

initDb()
  .then(() => {
    app.listen(PORT, HOST, () => {
      const ip = getLanIp();
      console.log(`Quegame running at http://localhost:${PORT}`);
      console.log(`LAN access: http://${ip}:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to init DB", err);
  });
