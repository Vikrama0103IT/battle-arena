document.addEventListener("DOMContentLoaded", () => {

  /* ================= BASIC ================= */
  const socket = io();
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const codePopup = document.getElementById("codePopup");
  const home = document.getElementById("home");
  const enterBtn = document.getElementById("enterCodeBtn");
  const playBtn = document.getElementById("playBtn");
  const codeInput = document.getElementById("gameCodeInput");
  const codeError = document.getElementById("codeError");
  const soundBtn = document.getElementById("soundBtn");

  let codeVerified = false;
  let started = false;
  let myId = null;
  let soundOn = true;

  /* ================= CODE ENTRY ================= */
  enterBtn.addEventListener("click", verifyCode);
  codeInput.addEventListener("keydown", e => {
    if (e.key === "Enter") verifyCode();
  });

  function verifyCode() {
    if (!codeInput.value.trim()) {
      codeError.style.display = "block";
      return;
    }
    codeVerified = true;
    codePopup.style.display = "none";
    home.style.display = "flex";
  }

  playBtn.addEventListener("click", () => {
    if (!codeVerified) return;
    home.style.display = "none";
    started = true;
  });

  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? "🔊" : "🔇";
  });

  /* ================= AUDIO ================= */
  let audioCtx;
  let sounds = {};
  let audioUnlocked = false;

  async function initAudio() {
    if (audioUnlocked) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    async function load(name, url) {
      const res = await fetch(url);
      const buf = await res.arrayBuffer();
      sounds[name] = await audioCtx.decodeAudioData(buf);
    }

    await load("shoot", "shoot.mp3");
    await load("hit", "hit.mp3");
    await load("kill", "kill.mp3");

    audioUnlocked = true;
  }

  function playSound(name, volume = 0.6) {
    if (!audioUnlocked || !soundOn) return;
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    src.buffer = sounds[name];
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(audioCtx.destination);
    src.start();
  }

  window.addEventListener("click", initAudio, { once: true });

  /* ================= GAME DATA ================= */
  const players = {};
  const bullets = [];

  socket.on("connect", () => myId = socket.id);
  socket.on("currentPlayers", data => Object.assign(players, data));
  socket.on("newPlayer", p => players[p.id] = p);
  socket.on("playerMoved", p => players[p.id] = p);
  socket.on("playerDisconnected", id => delete players[id]);

  socket.on("playerHit", p => {
    const wasAlive = players[p.id]?.alive;
    players[p.id] = p;
    playSound("hit", 0.5);
    if (wasAlive && !p.alive) playSound("kill", 0.8);
  });

  socket.on("winner", id => {
    document.getElementById("winner").style.display = "flex";
    document.getElementById("winnerText").innerText =
      id === myId ? "🏆 You Win!" : "💀 You Lost";
  });

  /* ================= INPUT ================= */
  const keys = {};
  window.addEventListener("keydown", e => keys[e.key] = true);
  window.addEventListener("keyup", e => keys[e.key] = false);

  canvas.addEventListener("click", () => {
    const me = players[myId];
    if (!started || !me || !me.alive) return;

    bullets.push({
      x: me.x + Math.cos(me.angle) * 18,
      y: me.y + Math.sin(me.angle) * 18,
      dx: Math.cos(me.angle) * 8,
      dy: Math.sin(me.angle) * 8,
      owner: myId
    });

    playSound("shoot", 0.4);
  });

  /* ================= UPDATE ================= */
  function update() {
    if (!started) return;
    const me = players[myId];
    if (!me || !me.alive) return;

    let moved = false;

    if (keys.ArrowUp) { me.y -= 3; me.targetAngle = -Math.PI / 2; moved = true; }
    if (keys.ArrowDown) { me.y += 3; me.targetAngle = Math.PI / 2; moved = true; }
    if (keys.ArrowLeft) { me.x -= 3; me.targetAngle = Math.PI; moved = true; }
    if (keys.ArrowRight) { me.x += 3; me.targetAngle = 0; moved = true; }

    me.angle += (me.targetAngle - me.angle) * 0.15;
    if (moved) socket.emit("move", me);

    // ✅ RELIABLE BULLET COLLISION
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.dx;
      b.y += b.dy;

      for (const p of Object.values(players)) {
        if (!p.alive || p.id === b.owner) continue;

        if (Math.hypot(p.x - b.x, p.y - b.y) < 20) {
          socket.emit("hit", p.id);
          bullets.splice(i, 1);
          break;
        }
      }
    }
  }

  /* ================= DRAW ================= */
  function drawPlayer(p) {
    ctx.fillStyle = p.id === myId ? "#2aff8a" : "#ff4d4d";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();

    // 🔫 gun
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = "#e0e0e0";
    ctx.fillRect(10, -2.5, 8, 5);
    ctx.restore();

    // ❤️ lives bar (3 hits)
    ctx.fillStyle = "#333";
    ctx.fillRect(p.x - 15, p.y - 22, 30, 4);
    ctx.fillStyle = "#00ff6a";
    ctx.fillRect(p.x - 15, p.y - 22, (p.lives / 3) * 30, 4);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    Object.values(players).forEach(p => p.alive && drawPlayer(p));

    ctx.fillStyle = "#ffd700";
    bullets.forEach(b => {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  loop();
});
