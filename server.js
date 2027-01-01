const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const server = http.createServer((req, res) => {
  if (req.url === '/test') {
    fs.readFile(path.join(__dirname, 'test.html'), (err, data) => {
      if (err) { res.writeHead(500); res.end('test.html nahi mili'); return; }
  if (req.url === '/multi.js') {
    fs.readFile(path.join(__dirname, 'multi.js'), (err, data) => {
      if (err) { res.writeHead(500); res.end('multi.js nahi mili'); return; }
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(data);
    });
    return;
  }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Village Fight server chal raha hai');
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();
let nextId = 1;

function send(ws, obj) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) { ws.terminate(); return; }
    ws.isAlive = false;
    ws.ping();
  });
}, 5000);

wss.on('connection', (ws) => {
  ws.id = nextId++;
  ws.room = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }

    if (msg.type === 'join') {
      const code = String(msg.code || '').trim().toUpperCase();
      if (!code) { send(ws, { type: 'error', text: 'Code khali hai' }); return; }
      if (!rooms.has(code)) rooms.set(code, new Map());
      const room = rooms.get(code);
      if (room.size >= 4) { send(ws, { type: 'error', text: 'Room full hai' }); return; }
      const host = room.size === 0;
      ws.room = code;
      const peers = [...room.keys()];
      room.set(ws.id, ws);
      send(ws, { type: 'joined', code: code, id: ws.id, host: host, peers: peers });
      peers.forEach(pid => send(room.get(pid), { type: 'peer-joined', id: ws.id }));
    }

    if (msg.type === 'signal') {
      const room = rooms.get(ws.room);
      if (!room) return;
      const target = room.get(msg.to);
      if (target) send(target, { type: 'signal', from: ws.id, data: msg.data });
    }
  });

  ws.on('close', () => {
    if (!ws.room) return;
    const room = rooms.get(ws.room);
    if (!room) return;
    room.delete(ws.id);
    room.forEach(peer => send(peer, { type: 'peer-left', id: ws.id }));
    if (room.size === 0) rooms.delete(ws.room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server chalu, port', PORT));