// server/server.js
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const MAP_LIMIT = 45;
const HAIRS = ['black', 'brown', 'blonde', 'red'];
const CHAT_COOLDOWN_MS = 800;

const app = express();
app.use(express.static(path.join(__dirname, '../public')));
const server = http.createServer(app);
const io = new Server(server);

const players = new Map();     // socket.id -> player data
const lastChat = new Map();    // socket.id -> timestamp of last chat message

const clamp = (v) => Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, Number(v) || 0));
const cleanName = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 20) || 'Student';

io.on('connection', (socket) => {
  socket.on('join', (data = {}) => {
    const player = {
      id: socket.id,
      name: cleanName(data.name),
      hair: HAIRS.includes(data.hair) ? data.hair : 'black',
      glasses: data.glasses !== false,
      x: 0,
      z: 0,
      ry: 0,
    };
    players.set(socket.id, player);

    socket.emit('welcome', {
      me: player,
      players: [...players.values()].filter((p) => p.id !== socket.id),
    });
    socket.broadcast.emit('player_joined', player);
  });

  socket.on('move', (d = {}) => {
    const p = players.get(socket.id);
    if (!p) return;
    p.x = clamp(d.x);
    p.z = clamp(d.z);
    p.ry = Number(d.ry) || 0;
    socket.broadcast.emit('player_moved', { id: socket.id, x: p.x, z: p.z, ry: p.ry });
  });

  socket.on('chat', (text) => {
    const p = players.get(socket.id);
    if (!p) return;
    const now = Date.now();
    if (now - (lastChat.get(socket.id) || 0) < CHAT_COOLDOWN_MS) return;   // basic spam guard
    const msg = String(text || '').trim().slice(0, 200);
    if (!msg) return;
    lastChat.set(socket.id, now);
    io.emit('chat', { from: p.name, text: msg });
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    lastChat.delete(socket.id);
    io.emit('player_left', socket.id);
  });
});

server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
