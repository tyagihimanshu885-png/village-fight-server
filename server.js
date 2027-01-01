const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const server = http.createServer((req, res) => {
  if (req.url === '/test') {
    fs.readFile(path.join(__dirname, 'test.html'), (err, data) => {
      if (err) { res.writeHead(500); res.end('test.html nahi mili'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  if (req.url.startsWith)'/multi.js')) {
    fs.readFile(path.join(__dirname, 'multi.js'), (err, data) => {
      if (err) { res.writeHead(500); res.end('multi.js nahi mili'); return; }
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Village Fight Server chal raha hai ✅');
});

const wss = new WebSocketServer({ server });
const rooms = new Map();

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeCode() : code;
}

wss.on('connection', (ws) => {
  const id = Math.random().toString(36).slice(2, 8);
  let roomCode = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }

    if (msg.type === 'join') {
      const code = msg.code ? String(msg.code).toUpperCase() : makeCode();
      if (!rooms.has(code)) rooms.set(code, []);
      const room = rooms.get(code);
      if (room.length >= 4) {
        ws.send(JSON.stringify({ type: 'full' }));
        return;
      }
      roomCode = code;
      room.push(ws);
      ws.id = id;
      ws.send(JSON.stringify({
        type: 'joined',
        code: code,
        id: id,
        host: room[0] === ws,
        peers: room.filter(p => p !== ws).map(p => p.id)
      }));
      room.forEach(peer => {
        if (peer !== ws) peer.send(JSON.stringify({ type: 'peer-joined', id: id }));
      });
    }

    if (msg.type === 'signal') {
      if (!roomCode || !rooms.has(roomCode)) return;
      const room = rooms.get(roomCode);
      const target = room.find(p => p.id === msg.to);
      if (target) {
        target.send(JSON.stringify({ type: 'signal', from: id, data: msg.data }));
      }
    }
  });

  ws.on('close', () => {
    if (roomCode && rooms.has(roomCode)) {
      const room = rooms.get(roomCode).filter(p => p !== ws);
      if (room.length) rooms.set(roomCode, room);
      else rooms.delete(roomCode);
      room.forEach(peer => {
        peer.send(JSON.stringify({ type: 'peer-left', id: id }));
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server chal raha hai, port ' + PORT));