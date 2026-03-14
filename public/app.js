const authForm = document.getElementById("authForm");
const registerBtn = document.getElementById("registerBtn");
const authError = document.getElementById("authError");
const userLabel = document.getElementById("userLabel");
const logoutBtn = document.getElementById("logoutBtn");
const leaderboardEl = document.getElementById("leaderboard");
const profileName = document.getElementById("profileName");
const profileScore = document.getElementById("profileScore");
const profileStatus = document.getElementById("profileStatus");
const scoreLabel = document.getElementById("scoreLabel");
const chatWindow = document.getElementById("chatWindow");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const tabs = document.querySelectorAll(".tab");

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let currentUser = null;
let activeRoom = "general";
let lastChatStamp = 0;

const state = {
  running: false,
  score: 0,
  bestScore: 0,
  player: { x: 120, y: 180, r: 12 },
  orbs: [],
  drones: [],
  keys: {},
  lastSpawn: 0,
};

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    ...options,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "request_failed");
  }
  return res.json();
};

const authSection = document.getElementById("authSection");
const leaderSection = document.getElementById("leaderSection");
const chatSection = document.getElementById("chatSection");

const setAuthState = (user) => {
  currentUser = user;
  userLabel.textContent = user ? user.username : "Гость";
  profileName.textContent = user ? user.username : "Гость";
  profileStatus.textContent = user ? "В сети" : "Нужен вход";
  logoutBtn.hidden = !user;
  chatForm.classList.toggle("disabled", !user);
  if (user) {
    authSection.classList.add("hidden");
    leaderSection.classList.remove("hidden");
    chatSection.classList.remove("hidden");
  } else {
    authSection.classList.remove("hidden");
    leaderSection.classList.add("hidden");
    chatSection.classList.add("hidden");
  }
};

const handleError = (message) => {
  authError.textContent = message;
  setTimeout(() => {
    if (authError.textContent === message) authError.textContent = "";
  }, 4000);
};

const login = async (username, password) => {
  const result = await api("/api/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setAuthState(result.user);
  await refreshLeaderboard();
};

const register = async (username, password) => {
  const result = await api("/api/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setAuthState(result.user);
  await refreshLeaderboard();
};

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();
  if (!username || !password) return;
  try {
    await login(username, password);
  } catch (err) {
    handleError("Неверный логин или пароль.");
  }
});

registerBtn.addEventListener("click", async () => {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();
  if (!username || !password) return;
  try {
    await register(username, password);
  } catch (err) {
    if (err.message === "reserved_username") {
      handleError("Ник quezi228 зарезервирован.");
      return;
    }
    handleError("Не удалось создать аккаунт.");
  }
});

logoutBtn.addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  setAuthState(null);
});

const refreshLeaderboard = async () => {
  const data = await api("/api/leaderboard");
  leaderboardEl.innerHTML = "";
  data.leaderboard.forEach((row, index) => {
    const item = document.createElement("div");
    item.className = "leader-item";
    if (index === 0) item.classList.add("top");
    item.innerHTML = `<strong>${row.username}</strong><span>${row.score}</span>`;
    leaderboardEl.appendChild(item);
  });
  if (currentUser) {
    const me = data.leaderboard.find((row) => row.username === currentUser.username);
    if (me) {
      profileScore.textContent = me.score;
      state.bestScore = me.score;
    }
  }
};

const loadMe = async () => {
  const data = await api("/api/me");
  setAuthState(data.user);
  await refreshLeaderboard();
};

const sendScore = async (score) => {
  if (!currentUser) return;
  await api("/api/score", {
    method: "POST",
    body: JSON.stringify({ score }),
  });
  await refreshLeaderboard();
};

const loadChat = async () => {
  if (!currentUser) return;
  const data = await api(`/api/chat?room=${activeRoom}&since=${lastChatStamp}`);
  data.messages.forEach((msg) => {
    const card = document.createElement("div");
    card.className = "chat-message";
    const time = new Date(msg.created_at).toLocaleTimeString();
    card.innerHTML = `<span>${msg.username} • ${time}</span>${msg.message}`;
    chatWindow.appendChild(card);
    lastChatStamp = Math.max(lastChatStamp, msg.created_at);
  });
  chatWindow.scrollTop = chatWindow.scrollHeight;
};

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) {
    handleError("Нужно войти, чтобы писать в чат.");
    return;
  }
  const message = chatInput.value.trim();
  if (!message) return;
  await api("/api/chat", {
    method: "POST",
    body: JSON.stringify({ room: activeRoom, message }),
  });
  chatInput.value = "";
  await loadChat();
});

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((btn) => btn.classList.remove("active"));
    tab.classList.add("active");
    activeRoom = tab.dataset.room;
    chatWindow.innerHTML = "";
    lastChatStamp = 0;
    loadChat();
  });
});

const resetGame = () => {
  state.player = { x: 120, y: canvas.height / 2, r: 12 };
  state.orbs = [];
  state.drones = [];
  state.score = 0;
  state.lastSpawn = 0;
  scoreLabel.textContent = "Счёт: 0";
};

const spawnEntities = (time) => {
  if (time - state.lastSpawn < 800) return;
  state.lastSpawn = time;
  const orb = {
    x: canvas.width + 20,
    y: 40 + Math.random() * (canvas.height - 80),
    r: 8 + Math.random() * 4,
    speed: 1.2 + Math.random() * 1.5,
  };
  state.orbs.push(orb);
  if (Math.random() > 0.5) {
    const drone = {
      x: canvas.width + 30,
      y: 40 + Math.random() * (canvas.height - 80),
      r: 12,
      speed: 2.2 + Math.random() * 1.8,
    };
    state.drones.push(drone);
  }
};

const updateGame = (delta) => {
  const speed = 0.25 * delta;
  if (state.keys.ArrowUp || state.keys.w) state.player.y -= speed;
  if (state.keys.ArrowDown || state.keys.s) state.player.y += speed;
  if (state.keys.ArrowLeft || state.keys.a) state.player.x -= speed;
  if (state.keys.ArrowRight || state.keys.d) state.player.x += speed;

  state.player.x = Math.max(20, Math.min(canvas.width - 20, state.player.x));
  state.player.y = Math.max(20, Math.min(canvas.height - 20, state.player.y));

  state.orbs.forEach((orb) => {
    orb.x -= orb.speed * delta * 0.05;
  });
  state.drones.forEach((drone) => {
    drone.x -= drone.speed * delta * 0.05;
  });

  state.orbs = state.orbs.filter((orb) => orb.x > -20);
  state.drones = state.drones.filter((drone) => drone.x > -30);

  const hitOrb = state.orbs.find((orb) => distance(orb, state.player) < orb.r + state.player.r);
  if (hitOrb) {
    state.score += 120;
    hitOrb.x = -40;
  }

  const hitDrone = state.drones.find(
    (drone) => distance(drone, state.player) < drone.r + state.player.r
  );
  if (hitDrone) {
    endGame();
  }

  state.score += Math.floor(delta * 0.08);
  scoreLabel.textContent = `Счёт: ${state.score}`;
};

const drawGame = () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(10, 14, 24, 0.75)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(53, 213, 255, 0.25)";
  for (let i = 0; i < 25; i += 1) {
    ctx.beginPath();
    ctx.arc((i * 40 + state.score) % canvas.width, (i * 22) % canvas.height, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#35d5ff";
  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, state.player.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#7b5cff";
  state.orbs.forEach((orb) => {
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = "#ff3bdc";
  ctx.lineWidth = 2;
  state.drones.forEach((drone) => {
    ctx.beginPath();
    ctx.arc(drone.x, drone.y, drone.r, 0, Math.PI * 2);
    ctx.stroke();
  });
};

const distance = (a, b) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
};

const endGame = () => {
  state.running = false;
  sendScore(state.score);
};

let lastFrame = 0;
const loop = (time) => {
  if (!state.running) return;
  const delta = time - lastFrame;
  lastFrame = time;
  spawnEntities(time);
  updateGame(delta);
  drawGame();
  requestAnimationFrame(loop);
};

document.getElementById("startGame").addEventListener("click", () => {
  resetGame();
  state.running = true;
  lastFrame = performance.now();
  requestAnimationFrame(loop);
});

window.addEventListener("keydown", (event) => {
  state.keys[event.key] = true;
});

window.addEventListener("keyup", (event) => {
  state.keys[event.key] = false;
});

setInterval(() => {
  refreshLeaderboard().catch(() => {});
  loadChat().catch(() => {});
}, 5000);

loadMe().catch(() => {});
