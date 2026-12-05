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
    const online = { sup: room.streams.sup.size > 0, atk: room.streams.atk.size > 0 };
    const msg = `data: ${JSON.stringify({ ...room.game.view(role), online, code: room.code })}\n\n`;
    for (const res of room.streams[role]) res.write(msg);
  }
}

function makeRoom(opts, mode) {
  const room = { code: newCode(), tokens: {}, streams: { sup: new Set(), atk: new Set() }, touched: Date.now() };
  room.game = new Game({ ...opts, mode, onChange: () => broadcast(room), canAuto: () => ROLES.every(r => room.streams[r].size > 0) });
  rooms.set(room.code, room);
  return room;
}

function dropRoom(code) { rooms.get(code)?.game.dispose(); rooms.delete(code); }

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

function createServer({ pause, cooldown, autoDelay = 2600, bossTime = 60000, introTime } = {}) {
  const opts = { pause, cooldown, autoDelay, bossTime, introTime };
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
        req.on('close', () => { clearInterval(ping); room.streams[role].delete(res); room.game.syncBossClock(); room.game.scheduleAuto(); broadcast(room); });
        room.game.syncBossClock();
        room.game.scheduleAuto();
        return broadcast(room);
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        const name = String(body.name || '').trim().slice(0, 14);
        if (url.pathname === '/api/create') {
          if (!ROLES.includes(body.role)) return send(res, 400, { error: 'Escolha um lado.' });
          if (rooms.size >= MAX_ROOMS) return send(res, 503, { error: 'Servidor cheio.' });
          const room = makeRoom(opts, body.mode);
          const token = crypto.randomUUID();
          room.tokens[body.role] = token;
          room.game.names[body.role] = name || 'Jogador 1';
          return send(res, 200, { room: room.code, token });
        }
        if (url.pathname === '/api/join') {
          const room = rooms.get(String(body.room || '').trim().toUpperCase());
          if (!room) return send(res, 404, { error: 'Sala não encontrada.' });
          // lugar livre, ou retomar o lugar de quem caiu (mesmo nome e sem conexão)
          const role = ROLES.find(r => !room.tokens[r])
            || ROLES.find(r => name && room.game.names[r]?.toLowerCase() === name.toLowerCase() && !room.streams[r].size);
          if (!role) return send(res, 409, { error: 'Essa sala já tem 2 jogadores. Se você já estava nela, entre com o MESMO nome de antes.' });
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
          const error = room.game.act(role, body.action);
          if (!error && body.action.type === 'leave') {
            // libera o lugar; a sala some quando não sobra ninguém
            delete room.tokens[role];
            for (const s of room.streams[role]) s.end();
            room.streams[role].clear();
            if (!ROLES.some(r => room.tokens[r])) dropRoom(room.code);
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
  for (const [code, r] of rooms) if (Date.now() - r.touched > 6 * 3600e3 && !r.streams.sup.size && !r.streams.atk.size) dropRoom(code);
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
