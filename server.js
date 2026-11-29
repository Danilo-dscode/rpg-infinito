'use strict';
// Servidor do Dungeon Infinito Co-op. Só usa módulos nativos do Node (18+).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Game, ROLES, RULES } = require('./game');

const PAGE = path.join(__dirname, 'public', 'index.html');
const rooms = new Map();
const MAX_ROOMS = 200;

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do c = Array.from({ length: 5 }, () => abc[crypto.randomInt(abc.length)]).join('');
  while (rooms.has(c));
  return c;
}

function broadcast(room) {
  room.touched = Date.now();
  for (const role of ROLES) {
    const online = { sup: room.streams.sup.size > 0, atk: room.solo || room.streams.atk.size > 0 };
    const msg = `data: ${JSON.stringify({ ...room.game.view(role), online, code: room.code })}\n\n`;
    for (const res of room.streams[role]) res.write(msg);
  }
}

function makeRoom(pause, cooldown, solo) {
  const room = { code: newCode(), solo, tokens: {}, streams: { sup: new Set(), atk: new Set() }, touched: Date.now() };
  room.game = new Game({ pause, cooldown, solo, onChange: () => broadcast(room) });
  rooms.set(room.code, room);
  return room;
}

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', d => { data += d; if (data.length > 2000) { reject(new Error('grande demais')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
  });
}

const roleOf = (room, token) => ROLES.find(r => room.tokens[r] && room.tokens[r] === token);

function createServer({ pause, cooldown } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(PAGE));
      }
      if (req.method === 'GET' && url.pathname === '/api/rules') return send(res, 200, RULES);
      if (req.method === 'GET' && url.pathname === '/api/events') {
        const room = rooms.get(url.searchParams.get('room'));
        const role = room && roleOf(room, url.searchParams.get('token'));
        if (!role) return send(res, 404, { error: 'Sala não encontrada.' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        room.streams[role].add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clearInterval(ping); room.streams[role].delete(res); broadcast(room); });
        return broadcast(room);
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        const name = String(body.name || '').trim().slice(0, 14);
        if (url.pathname === '/api/create') {
          if (!ROLES.includes(body.role)) return send(res, 400, { error: 'Escolha um lado.' });
          if (rooms.size >= MAX_ROOMS) return send(res, 503, { error: 'Servidor cheio.' });
          const solo = body.solo === true;
          const room = makeRoom(pause, cooldown, solo);
          const token = crypto.randomUUID();
          room.tokens[body.role] = token;
          room.game.names[body.role] = name || 'Jogador 1';
          if (solo) { // um jogador controla os dois lados
            for (const r of ROLES) { room.tokens[r] = token; room.game.names[r] = name || 'Aventureiro'; }
          }
          return send(res, 200, { room: room.code, token });
        }
        if (url.pathname === '/api/join') {
          const room = rooms.get(String(body.room || '').trim().toUpperCase());
          if (!room) return send(res, 404, { error: 'Sala não encontrada.' });
          const role = ROLES.find(r => !room.tokens[r]);
          if (!role) return send(res, 409, { error: 'Essa sala já tem 2 jogadores.' });
          const token = crypto.randomUUID();
          room.tokens[role] = token;
          room.game.names[role] = name || 'Jogador 2';
          broadcast(room);
          return send(res, 200, { room: room.code, token });
        }
        if (url.pathname === '/api/action') {
          const room = rooms.get(body.room);
          const role = room && roleOf(room, body.token);
          if (!role) return send(res, 404, { error: 'Sala não encontrada.' });
          const action = body.action;
          const as = room.solo && action && ROLES.includes(action.as) ? action.as : role;
          const error = room.game.act(as, action);
          if (!error && action.type === 'leave') {
            // libera o lugar; a sala some quando não sobra ninguém
            const mine = room.tokens[as];
            for (const r of ROLES) if (room.tokens[r] === mine) {
              delete room.tokens[r];
              for (const s of room.streams[r]) s.end();
              room.streams[r].clear();
            }
            if (room.solo || !ROLES.some(r => room.tokens[r])) rooms.delete(room.code);
            else broadcast(room);
          }
          return send(res, error ? 400 : 200, error ? { error } : { ok: true });
        }
      }
      send(res, 404, { error: 'Não encontrado.' });
    } catch (e) {
      if (!res.headersSent) send(res, 400, { error: 'Pedido inválido.' });
    }
  });
}

// salas paradas há 6 horas são apagadas
setInterval(() => {
  for (const [code, r] of rooms) if (Date.now() - r.touched > 6 * 3600e3 && !r.streams.sup.size && !r.streams.atk.size) rooms.delete(code);
}, 600e3).unref();

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => {
    console.log(`\nDungeon Infinito Co-op rodando!\n  Neste computador: http://localhost:${port}`);
    for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal) console.log(`  No celular (mesmo Wi-Fi): http://${i.address}:${port}`);
    }
  });
}
module.exports = { createServer, rooms };
