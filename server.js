const http = require('http');
const WebSocket = require('ws');

const TEST_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Village Fight Test</title>
<style>
body{font-family:sans-serif;background:#111;color:#fff;padding:16px;margin:0}
h2{text-align:center}
button{width:100%;padding:16px;margin:8px 0;font-size:18px;border:0;border-radius:10px;background:#2e9e4f;color:#fff}
input{width:100%;padding:14px;margin:8px 0;font-size:20px;text-align:center;border-radius:10px;border:0;box-sizing:border-box}
#code{font-size:42px;text-align:center;font-weight:bold;color:#ffd54a;min-height:52px}
#log{background:#222;border-radius:10px;padding:12px;height:300px;overflow:auto;font-size:14px;white-space:pre-wrap}
</style>
</head>
<body>
<h2>Village Fight Connection Test</h2>
<div id="code"></div>
<button onclick="createRoom()">Room Banao</button>
<input id="joinCode" type="number" placeholder="Room code dalo">
<button onclick="joinRoom()">Room Join Karo</button>
<button onclick="sendPing()">Ping Test Karo</button>
<div id="log"></div>
<script>
var ws=null,myId=null,pcs={},channels={},pending={};
function log(t){var el=document.getElementById('log');el.textContent+=t+'\\n';el.scrollTop=el.scrollHeight;}
function connect(done){
  ws=new WebSocket('wss://'+location.host);
  ws.onopen=function(){log('Server se jud gaya');done();};
  ws.onmessage=function(e){handle(JSON.parse(e.data));};
  ws.onclose=function(){log('Server se connection band');};
}
function createRoom(){connect(function(){ws.send(JSON.stringify({type:'create'}));});}
function joinRoom(){
  var code=document.getElementById('joinCode').value.trim();
  if(!code){alert('Pehle code dalo');return;}
  connect(function(){ws.send(JSON.stringify({type:'join',code:code}));});
}
function handle(msg){
  if(msg.type==='created'||msg.type==='joined'){
    myId=msg.id;
    document.getElementById('code').textContent=msg.code;
    log('Room code: '+msg.code);
    log(msg.host?'Tum host ho, dost ke join ka wait karo':'Join ho gaya, judne ka wait karo');
  }
  if(msg.type==='error')log('Galti: '+msg.text);
  if(msg.type==='peer-joined'){log('Dost room me aaya, seedha jod raha hu');makePeer(msg.id,true);}
  if(msg.type==='peer-left')log('Dost room se gaya');
  if(msg.type==='signal')onSignal(msg.from,msg.data);
}
function signal(to,data){ws.send(JSON.stringify({type:'signal',to:to,data:data}));}
function makePeer(id,initiator){
  var pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  pcs[id]=pc;pending[id]=[];
  pc.onicecandidate=function(e){if(e.candidate)signal(id,{candidate:e.candidate});};
  pc.onconnectionstatechange=function(){
    log('Connection: '+pc.connectionState);
    if(pc.connectionState==='connected')showStats(pc);
  };
  if(initiator){
    setupChannel(id,pc.createDataChannel('game'));
    pc.createOffer().then(function(o){return pc.setLocalDescription(o);})
      .then(function(){signal(id,{sdp:pc.localDescription});});
  }else{
    pc.ondatachannel=function(e){setupChannel(id,e.channel);};
  }
  return pc;
}
function setupChannel(id,ch){
  channels[id]=ch;
  ch.onopen=function(){log('✅ Phone se phone seedha jud gaya');setTimeout(sendPing,500);};
  ch.onmessage=function(e){
    var m=JSON.parse(e.data);
    if(m.t==='ping')ch.send(JSON.stringify({t:'pong',time:m.time}));
    if(m.t==='pong')log('Ping: '+(Date.now()-m.time)+' ms');
  };
}
function onSignal(from,data){
  var pc=pcs[from]||makePeer(from,false);
  if(data.sdp){
    pc.setRemoteDescription(data.sdp).then(function(){
      pending[from].forEach(function(c){pc.addIceCandidate(c);});
      pending[from]=[];
      if(data.sdp.type==='offer'){
        return pc.createAnswer().then(function(a){return pc.setLocalDescription(a);})
          .then(function(){signal(from,{sdp:pc.localDescription});});
      }
    }).catch(function(err){log('Galti: '+err.message);});
  }
  if(data.candidate){
    if(pc.remoteDescription)pc.addIceCandidate(data.candidate);
    else pending[from].push(data.candidate);
  }
}
function sendPing(){
  var sent=false;
  for(var id in channels){
    if(channels[id].readyState==='open'){
      channels[id].send(JSON.stringify({t:'ping',time:Date.now()}));sent=true;
    }
  }
  if(!sent)log('Abhi koi phone juda nahi hai');
}
function showStats(pc){
  pc.getStats().then(function(stats){
    var pair=null;
    stats.forEach(function(r){
      if(r.type==='candidate-pair'&&(r.state==='succeeded'||r.nominated))pair=r;
    });
    if(pair){
      var local=stats.get(pair.localCandidateId);
      var remote=stats.get(pair.remoteCandidateId);
      if(local&&remote)log('Raasta: '+local.candidateType+' se '+remote.candidateType);
    }
  });
}
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/test') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(TEST_HTML);
    return;
  }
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