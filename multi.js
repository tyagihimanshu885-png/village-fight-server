(function() {
let myName = '';
let ws = null;
let myId = null;
let isHost = false;
let peers = [];
let peerNames = {};
let seats = [];
let started = false;
let remote = {};
let lastSend = 0;
let botHpSeen = {};
let seatOrder = [0, 2, 1, 3];

function enterRoom() {
  goFull();
  let box = document.getElementById('roomBox');
  if (box) { box.style.display = 'flex'; return; }
  box = document.createElement('div');
  box.id = 'roomBox';
  box.style.cssText = 'position:fixed;inset:0;z-index:60;background:linear-gradient(#16283f,#0b1220);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff;font-family:Arial;padding:12px;text-align:center';
  box.innerHTML =
    '<h1 style="font-size:30px">VILLAGE <span style="color:#ffb300">FIGHT</span></h1>' +
    '<div id="roomBody" style="display:flex;flex-direction:column;align-items:center;gap:12px">' +
    '<div style="font-size:20px;font-weight:bold">Your Name</div>' +
    '<input id="nameInput" maxlength="12" placeholder="Naam likho" style="width:240px;padding:12px;font-size:18px;border-radius:10px;border:0;text-align:center">' +
    '<button id="joinBtn" style="width:240px;padding:12px;font-size:18px;font-weight:bold;border:0;border-radius:12px;background:#ffb300">🏠 ENTER ROOM</button>' +
    '<div id="roomMsg" style="color:#ffe082;font-weight:bold"></div></div>';
  document.body.appendChild(box);
  document.getElementById('joinBtn').onclick = joinRoom;
}

function joinRoom() {
  myName = document.getElementById('nameInput').value.trim() || 'Player';
  let msg = document.getElementById('roomMsg');
  msg.innerText = '⏳ Server se jud raha hai, ruko...';
  ws = new WebSocket('wss://village-fight-server.onrender.com');
  ws.onopen = function() {
    ws.send(JSON.stringify({ type: 'join', code: 'ROOM' }));
  };
  ws.onerror = function() { msg.innerText = '❌ Server nahi mila, dobara try karo'; };
  ws.onmessage = function(ev) {
    let m = JSON.parse(ev.data);
    if (m.type === 'full') { msg.innerText = '❌ Room full hai, 4 player ho gaye'; return; }
    if (m.type === 'joined') {
      myId = m.id; isHost = m.host; peers = m.peers || [];
      peerNames[myId] = myName;
      if (isHost) seats = [{ id: myId, name: myName }];
      peers.forEach(function(p) { sendTo(p, { kind: 'hello', name: myName }); });
      showSeats();
    }
    if (m.type === 'peer-joined') {
      peers.push(m.id);
      sendTo(m.id, { kind: 'hello', name: myName });
      if (isHost) broadcastSeats();
    }
    if (m.type === 'peer-left') {
      peers = peers.filter(function(p) { return p !== m.id; });
      delete peerNames[m.id];
      if (isHost) {
        seats = seats.filter(function(s) { return s.id !== m.id; });
        broadcastSeats();
      }
      showSeats();
    }
    if (m.type === 'signal') handleSignal(m.from, m.data);
  };
}

function sendTo(id, data) {
  if (ws && ws.readyState === 1 && id !== myId)
    ws.send(JSON.stringify({ type: 'signal', to: id, data: data }));
}
function sendAll(data) { peers.forEach(function(p) { sendTo(p, data); }); }

function broadcastSeats() {
  if (!isHost) return;
  sendAll({ kind: 'seats', seats: seats });
  showSeats();
}

function handleSignal(from, d) {
  if (!d) return;
  if (d.kind === 'hello') {
    peerNames[from] = d.name;
    if (isHost && !seats.find(function(s) { return s.id === from; })) {
      seats.push({ id: from, name: d.name });
      broadcastSeats();
    }
    showSeats();
  }
  if (d.kind === 'seats') { seats = d.seats; showSeats(); }
  if (d.kind === 'start') { seats = d.seats; beginMatch(); }
  if (d.kind === 'pos') { remote[from] = d; }
  if (d.kind === 'hit' && window.VF) {
    VF.setHP(d.hp);
    VF.setState(d.state);
    if (d.state === 'knocked') VF.body.rotation.x = -Math.PI / 2;
    if (d.state === 'alive') VF.body.rotation.x = 0;
  }
}

function seatHtml(i) {
  let s = seats[seatOrder.indexOf(i)];
  let col = i < 2 ? '#1d4e89' : '#8e2f26';
  if (!s) return '<div style="width:110px"><div style="height:110px;border-radius:14px;background:#243a55;display:flex;align-items:center;justify-content:center;font-size:52px;opacity:.55">🧍</div><div style="margin-top:6px;font-weight:bold;opacity:.6">Khali</div></div>';
  return '<div style="width:110px"><div style="height:110px;border-radius:14px;background:' + col + ';display:flex;align-items:center;justify-content:center;font-size:52px">🧍</div><div style="margin-top:6px;font-weight:bold">' + s.name + (i === 0 ? ' 👑' : '') + '</div></div>';
}

function showSeats() {
  let body = document.getElementById('roomBody');
  if (!body || started) return;
  let canStart = isHost && seats.length >= 2;
  body.innerHTML =
    '<div style="font-size:20px;font-weight:bold">ROOM</div>' +
    '<div style="display:flex;align-items:center;gap:10px">' +
    seatHtml(0) + seatHtml(1) +
    '<div style="font-size:30px;font-weight:bold;color:#ffb300">Vs</div>' +
    seatHtml(2) + seatHtml(3) + '</div>' +
    (isHost
      ? '<button id="startBtn" ' + (canStart ? '' : 'disabled') + ' style="width:240px;padding:12px;font-size:18px;font-weight:bold;border:0;border-radius:12px;background:' + (canStart ? '#ffb300' : '#666') + '">▶ MATCH START</button>' +
        '<div style="color:#ffe082;font-weight:bold">' + (canStart ? 'Tum host ho, start dabao' : 'Ek player aur aane do') + '</div>'
      : '<div style="color:#ffe082;font-weight:bold">Host ke start karne ka wait karo...</div>');
  let btn = document.getElementById('startBtn');
  if (btn) btn.onclick = function() {
    sendAll({ kind: 'start', seats: seats });
    beginMatch();
  };
}

function chestLetter(group, name) {
  if (!window.VF || !name) return;
  let letter = name.trim().charAt(0).toUpperCase();
  let t = VF.tex(function(g) {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#111111'; g.lineWidth = 14;
    g.font = 'bold 170px Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeText(letter, 128, 138);
    g.fillText(letter, 128, 138);
  });
  let m = new THREE.Mesh(
    new THREE.PlaneGeometry(.5, .5),
    new THREE.MeshBasicMaterial({ map: t, transparent: true })
  );
  m.position.set(0, 1.55, .42);
  group.add(m);
}

let spawnPos = [
  { x: -45.5, z: 28, yaw: 2.68 },
  { x: -42.5, z: 28, yaw: 2.68 },
  { x: 45.5, z: -28, yaw: -0.46 },
  { x: 42.5, z: -28, yaw: -0.46 }
];

function beginMatch() {
  if (started) return;
  started = true;
  let box = document.getElementById('roomBox');
  if (box) box.style.display = 'none';
  startGame('multi');
  let wait = setInterval(function() {
    if (!window.VF) return;
    clearInterval(wait);
    setupMatch();
  }, 200);
}

function setupMatch() {
  let joinIdx = seats.findIndex(function(s) { return s.id === myId; });
  let mySeat = joinIdx < 0 ? 0 : seatOrder[joinIdx];
  let sp = spawnPos[mySeat];
  VF.player.position.set(sp.x, 0, sp.z);
  VF.setYaw(sp.yaw);
  chestLetter(VF.body, myName);
  let others = seats.filter(function(s) { return s.id !== myId; });
  VF.bots.forEach(function(b, i) {
    let s = others[i];
    if (!s) { b.group.visible = false; b.state = 'finished'; return; }
    let seatIdx = seatOrder[seats.findIndex(function(x) { return x.id === s.id; })];
    let p = spawnPos[seatIdx];
    b.group.visible = true;
    b.name = s.name;
    b.peerId = s.id;
    b.team = (seatIdx < 2) === (mySeat < 2) ? 'blue' : 'red';
    b.hp = 100; b.state = 'alive';
    b.group.position.set(p.x, 0, p.z);
    b.group.rotation.set(0, p.yaw, 0);
    chestLetter(b.group, s.name);
    botHpSeen[s.id] = 100;
  });
}

window.VFtick = function(dt) {
  if (!started || !window.VF) return;
  let now = performance.now();
  if (now - lastSend > 90) {
    lastSend = now;
    sendAll({
      kind: 'pos',
      x: VF.player.position.x,
      z: VF.player.position.z,
      yaw: VF.getYaw(),
      hp: VF.getHP(),
      state: VF.getState()
    });
  }
  VF.bots.forEach(function(b) {
    if (!b.peerId) return;
    let r = remote[b.peerId];
    if (r) {
      let dx = r.x - b.group.position.x;
      let dz = r.z - b.group.position.z;
      b.group.position.x += dx * Math.min(1, dt * 10);
      b.group.position.z += dz * Math.min(1, dt * 10);
      b.group.rotation.y = r.yaw;
      if (Math.hypot(dx, dz) > .08) {
        b.phase += dt * 10;
        b.parts.legL.rotation.x = -Math.sin(b.phase) * .75;
        b.parts.legR.rotation.x = Math.sin(b.phase) * .75;
      }
      if (r.state === 'knocked') { b.state = 'knocked'; b.group.rotation.x = -Math.PI / 2; }
      if (r.state === 'alive' && b.state !== 'alive') { b.state = 'alive'; b.group.rotation.x = 0; b.group.position.y = 0; }
    }
    if (botHpSeen[b.peerId] !== undefined && b.hp !== botHpSeen[b.peerId]) {
      botHpSeen[b.peerId] = b.hp;
      sendTo(b.peerId, { kind: 'hit', hp: b.hp, state: b.state });
    }
  });
};

window.enterRoom = enterRoom;
})();