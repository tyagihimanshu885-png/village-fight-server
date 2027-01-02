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
let seatOrder = [0, 2, 1, 3];
let mySeat = 0;
let lastScore = '0-0';
let lastScoreSend = 0;
let lastPos = null;
let mateWasKnocked = false;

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

function botOf(id) {
  if (!window.VF) return null;
  return VF.bots.find(function(b) { return b.peerId === id; }) || null;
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
    if (d.state === 'knocked') { VF.body.rotation.x = -Math.PI / 2; VF.player.position.y = .35; }
    if (d.state === 'alive') VF.body.rotation.x = 0;
    if (d.state === 'finished') VF.body.rotation.x = -Math.PI / 2;
    if (VF.checkRound) VF.checkRound();
  }
  if (d.kind === 'shot' && window.VF) {
    let b = botOf(from);
    if (b) {
      let p = b.group.position;
      let r = remote[from] || {};
      VF.showTracer(
        p.x + Math.sin(b.group.rotation.y) * .8,
        1.65 + (r.jumpY || 0) - (r.crouch || 0) * .4,
        p.z + Math.cos(b.group.rotation.y) * .8,
        d.x, d.y, d.z);
      let dist = Math.hypot(VF.player.position.x - p.x, VF.player.position.z - p.z);
      if (dist < 45) VF.gunSound();
    }
  }
  if (d.kind === 'nade' && window.VF) {
    VF.spawnNade(d.from, d.vel);
  }
  if (d.kind === 'score' && window.VF) {
    let purana = VF.getScore();
    if (mySeat < 2) VF.setScore(d.blue, d.red);
    else VF.setScore(d.red, d.blue);
    let naya = VF.getScore();
    if (purana[0] !== naya[0] || purana[1] !== naya[1])
      setTimeout(function() { VF.resetRound(); }, 3000);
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

function seatOf(id) {
  let i = seats.findIndex(function(s) { return s.id === id; });
  return i < 0 ? -1 : seatOrder[i];
}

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
  mySeat = seatOf(myId);
  if (mySeat < 0) mySeat = 0;
  let sp = spawnPos[mySeat];
  VF.player.position.set(sp.x, 0, sp.z);
  VF.setYaw(sp.yaw);
  chestLetter(VF.body, myName);

  let mateSeat = mySeat < 2 ? 1 - mySeat : 5 - mySeat;
  let enemySeats = mySeat < 2 ? [2, 3] : [0, 1];
  let order = [mateSeat].concat(enemySeats);

  VF.bots.forEach(function(b, i) {
    let seat = order[i];
    let s = seats.find(function(x) { return seatOf(x.id) === seat; });
    b.team = i === 0 ? 'blue' : 'red';
    let p = spawnPos[seat];
    b.sx = p.x; b.sz = p.z; b.syaw = p.yaw;
    b.lastHp = 100; b.sentHp = 100; b.lastState = 'alive';
    if (!s) {
      b.peerId = null;
      b.group.visible = false;
      b.state = 'empty';
      b.hp = 100;
      b.group.position.set(p.x, 0, p.z);
      return;
    }
    b.group.visible = true;
    b.name = s.name;
    b.peerId = s.id;
    b.hp = 100; b.state = 'alive';
    b.group.position.set(p.x, 0, p.z);
    b.group.rotation.set(0, p.yaw, 0);
    chestLetter(b.group, s.name);
  });

  window.VFshot = function(x, y, z) {
    sendAll({ kind: 'shot', x: x, y: y, z: z });
  };
  window.VFthrow = function(from, vel) {
    sendAll({
      kind: 'nade',
      from: { x: from.x, y: from.y, z: from.z },
      vel: { x: vel.x, y: vel.y, z: vel.z }
    });
  };
}

window.VFtick = function(dt) {
  if (!started || !window.VF) return;
  let now = performance.now();

  let pp = VF.player.position;
  if (lastPos && Math.hypot(pp.x - lastPos.x, pp.z - lastPos.z) > 20) {
    let sp = spawnPos[mySeat];
    if (Math.hypot(pp.x - sp.x, pp.z - sp.z) > 5) {
      pp.set(sp.x, 0, sp.z);
      VF.setYaw(sp.yaw);
    }
  }
  lastPos = { x: pp.x, z: pp.z };

  if (now - lastSend > 90) {
    lastSend = now;
    let pose = VF.getPose();
    sendAll({
      kind: 'pos',
      x: pp.x, z: pp.z,
      yaw: VF.getYaw(),
      hp: VF.getHP(),
      state: VF.getState(),
      pitch: pose.pitch,
      jumpY: pose.jumpY,
      crouch: pose.crouchAmt,
      peek: pose.peekAmt,
      scoped: pose.scoped
    });
  }

  if (isHost) {
    let sc = VF.getScore();
    let key = sc[0] + '-' + sc[1];
    if (key !== lastScore || now - lastScoreSend > 1000) {
      lastScore = key;
      lastScoreSend = now;
      sendAll({ kind: 'score', blue: sc[0], red: sc[1] });
    }
  }

  let mate = VF.bots[0];
  if (mate && mate.peerId) {
    if (mate.state === 'knocked') mateWasKnocked = true;
    if (mateWasKnocked && mate.state === 'alive') {
      mateWasKnocked = false;
      sendTo(mate.peerId, { kind: 'hit', hp: mate.hp, state: 'alive' });
    }
  }

  VF.bots.forEach(function(b) {
    if (!b.peerId) {
      b.state = 'empty';
      b.group.visible = false;
      return;
    }
    if (b.lastHp === undefined) { b.lastHp = b.hp; b.lastState = b.state; }
    if (b.sentHp === undefined) b.sentHp = b.hp;
    if (b.hp < b.sentHp || (b.state !== b.lastState && b.state !== 'alive')) {
      sendTo(b.peerId, { kind: 'hit', hp: b.hp, state: b.state });
      b.sentHp = b.hp;
    }
    b.lastHp = b.hp;
    b.lastState = b.state;

    let r = remote[b.peerId];
    if (r) {
      let dx = r.x - b.group.position.x;
      let dz = r.z - b.group.position.z;
      b.group.position.x += dx * Math.min(1, dt * 10);
      b.group.position.z += dz * Math.min(1, dt * 10);
      b.group.rotation.y = r.yaw;
      if (r.hp < b.hp) { b.hp = r.hp; b.sentHp = r.hp; }
      if (r.state !== b.state) {
        b.state = r.state;
        b.lastState = r.state;
        if (r.state === 'knocked' || r.state === 'finished') {
          b.group.rotation.x = -Math.PI / 2;
          b.group.position.y = .35;
        }
        if (r.state === 'alive') {
          b.group.rotation.x = 0;
          b.group.position.y = 0;
          b.hp = r.hp; b.sentHp = r.hp;
        }
      }
      if (b.state === 'alive') {
        b.group.position.y = r.jumpY || 0;
        b.group.scale.set(.88, .88 - (r.crouch || 0) * .28, .88);
        b.group.rotation.z = (r.peek || 0) * .22;
        if (b.parts.gun) b.parts.gun.rotation.x = -(r.pitch || 0) * .5;
      }
      if (Math.hypot(dx, dz) > .08 && b.state === 'alive') {
        b.phase += dt * 10;
        b.parts.legL.rotation.x = -Math.sin(b.phase) * .75;
        b.parts.legR.rotation.x = Math.sin(b.phase) * .75;
      }
    }
  });
};

window.enterRoom = enterRoom;
})();