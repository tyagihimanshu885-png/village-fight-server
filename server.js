const http = require('http');
const WebSocket = require('ws');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Village Fight server chal raha hai');
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();
let nextId = 1;

function send(ws, obj) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

wss.on('connection', (ws) => {
  ws.id = nextId++;
  ws.room = null;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }

    if (msg.type === 'create') {
      let code;
      do { code = String(Math.floor(1000 + Math.random() * 9000)); }
      while (rooms.has(code));
      rooms.set(code, new Map());
      ws.room = code;
      rooms.get(code).set(ws.id, ws);
      send(ws, { type: 'created', code: code, id: ws.id, host: true });
      console.log('Room bana', code);
    }

    if (msg.type === 'join') {
      const room = rooms.get(msg.code);
      if (!room) { send(ws, { type: 'error', text: 'Room nahi mila' }); return; }
      if (room.size >= 4) { send(ws, { type: 'error', text: 'Room full hai' }); return; }
      ws.room = msg.code;
      const peers = [...room.keys()];
      room.set(ws.id, ws);
      send(ws, { type: 'joined', code: msg.code, id: ws.id, host: false, peers: peers });
      peers.forEach(pid => send(room.get(pid), { type: 'peer-joined', id: ws.id }));
      console.log('Room', msg.code, 'me', ws.id, 'aaya');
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
    console.log('Room', ws.room, 'se', ws.id, 'gaya');
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server chalu, port', PORT));