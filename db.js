const path = require("path");
const fs = require("fs");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");

const dbPath = process.env.DB_PATH || path.join(__dirname, "data", "quegame.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new sqlite3.Database(dbPath);

const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });

const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });

const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

const initDb = async () => {
  await run("PRAGMA journal_mode = WAL;");
  await run(
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );`
  );
  await run(
    `CREATE TABLE IF NOT EXISTS scores (
      user_id INTEGER UNIQUE NOT NULL,
      score INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );`
  );
  await run(
    `CREATE TABLE IF NOT EXISTS chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );`
  );

  const existing = await get("SELECT id FROM users WHERE username = ?", ["quezi228"]);
  const hash = await bcrypt.hash("09072220907111", 10);
  const now = Date.now();
  if (!existing) {
    const result = await run(
      "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
      ["quezi228", hash, now]
    );
    await run(
      "INSERT INTO scores (user_id, score, updated_at) VALUES (?, ?, ?)",
      [result.lastID, 100000000000, now]
    );
  } else {
    await run(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [hash, existing.id]
    );
    await run(
      `INSERT INTO scores (user_id, score, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at;`,
      [existing.id, 100000000000, now]
    );
  }
};

module.exports = {
  db,
  run,
  get,
  all,
  initDb,
};
