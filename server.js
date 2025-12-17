const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const players = {};

io.on("connection", socket => {
  console.log("Player joined:", socket.id);

  // ✅ PLAYER STARTS WITH 3 LIVES
  players[socket.id] = {
    id: socket.id,
    x: Math.random() * 800 + 50,
    y: Math.random() * 500 + 50,
    lives: 3,
    alive: true,
    angle: 0,
    targetAngle: 0
  };

  socket.emit("currentPlayers", players);
  socket.broadcast.emit("newPlayer", players[socket.id]);

  socket.on("move", data => {
    if (!players[socket.id] || !players[socket.id].alive) return;
    players[socket.id] = { ...players[socket.id], ...data };
    io.emit("playerMoved", players[socket.id]);
  });

  // ✅ HIT = LOSE ONE LIFE ONLY
  socket.on("hit", targetId => {
    const target = players[targetId];
    if (!target || !target.alive) return;

    target.lives -= 1;

    console.log(
      `HIT → ${targetId}, lives left: ${target.lives}`
    );

    if (target.lives <= 0) {
      target.lives = 0;
      target.alive = false;
      console.log(`PLAYER DEAD → ${targetId}`);
    }

    io.emit("playerHit", target);

    // ✅ WINNER ONLY WHEN EXACTLY ONE PLAYER IS ALIVE
    const alivePlayers = Object.values(players).filter(p => p.alive);
    if (alivePlayers.length === 1) {
      console.log("WINNER:", alivePlayers[0].id);
      io.emit("winner", alivePlayers[0].id);
    }
  });

  socket.on("disconnect", () => {
    delete players[socket.id];
    io.emit("playerDisconnected", socket.id);
  });
});

server.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
});
