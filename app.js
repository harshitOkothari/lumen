/* Lumen client (serverless): PeerJS signalling + WebRTC mesh (screen/file video, mic) + chat */
const $=id=>document.getElementById(id);
const EM='😀 😂 🤣 😍 🥰 😎 🤩 😭 😱 😮 🤔 🙄 😴 🥺 😡 🤯 👍 👎 👏 🙌 🙏 💪 👀 🔥 ❤️ 💔 💯 ✨ 🎉 🍿 🎬 😈 🤫 🤭 😅 😬 🥹 😏 🫣'.split(' ');
const QR=['❤️','😂','😮','😭','🔥','👏'];
const COLORS=['#8b5cf6','#ec4899','#f59e0b','#10b981','#3b82f6','#ef4444','#14b8a6'];
// Add a TURN server here for strict networks, e.g. {urls:'turn:host:3478',username:'u',credential:'p'}
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
let cur=null,ytp=null,ytReady=null,applying=false,ws=null,me='',nick='',peers={},pcs={},mic=null,micStream=null,micOn=false,local=null,sharerId='';
const v=$('v');
const hue=s=>COLORS[[...s].reduce((a,c)=>a+c.charCodeAt(0),0)%COLORS.length];
let peer=null,conns={};
const SLOTS=4;   // a room = 4 fixed slots on the free PeerJS broker, so max 4 people
const send=o=>{o=Object.assign({},o,{from:me,name:nick});const to=o.to;delete o.to;const s=JSON.stringify(o);
  if(to){const c=conns[to];if(c&&c.open)c.send(s)}else Object.values(conns).forEach(c=>c.open&&c.send(s))};
const toast=t=>{const e=$('toast');e.textContent=t;e.classList.add('s');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('s'),2800)};

/* ---------- emoji + chat UI ---------- */
EM.forEach(e=>{const b=document.createElement('button');b.type='button';b.textContent=e;b.onclick=()=>{$('ci').value+=e;$('ci').focus()};$('emo').appendChild(b)});
QR.forEach(e=>{const b=document.createElement('button');b.textContent=e;b.onclick=()=>{fly(e);send({t:'react',e})};$('qr').appendChild(b)});
$('eb').onclick=()=>$('emo').classList.toggle('open');
function addMsg(n,t,c,mine){
  const w=document.createElement('div');w.className='m'+(mine?' me':'');
  const a=document.createElement('div');a.className='w';a.style.color=c;a.textContent=mine?'You':n;
  const b=document.createElement('div');b.className='t';b.textContent=t;
  if(mine)b.style.background='linear-gradient(135deg,var(--a),var(--b))';
  w.append(a,b);const L=$('msgs');L.appendChild(w);L.scrollTop=L.scrollHeight}
function sys(t){const d=document.createElement('div');d.className='sys';d.textContent=t;const L=$('msgs');L.appendChild(d);L.scrollTop=L.scrollHeight}
function sendChat(){const t=$('ci').value.trim();if(!t)return;$('ci').value='';addMsg(nick,t,hue(nick),true);send({t:'chat',text:t})}
$('send').onclick=sendChat;$('ci').onkeydown=e=>{if(e.key==='Enter')sendChat()};
function fly(e){const f=document.createElement('div');f.className='fl';f.textContent=e;f.style.left=(8+Math.random()*80)+'%';$('fly').appendChild(f);setTimeout(()=>f.remove(),2700)}

/* ---------- lobby ---------- */
const mk=()=>{const c='abcdefghjkmnpqrstuvwxyz23456789';let s='';for(let i=0;i<6;i++)s+=c[Math.random()*c.length|0];return s};
$('create').onclick=()=>enter(mk());
$('join').onclick=()=>enter($('code').value.trim().toLowerCase());
function claim(id){return new Promise(res=>{const p=new Peer(id);p.on('open',()=>res({p}));p.on('error',e=>{try{p.destroy()}catch(x){}res({err:e.type})})})}
async function enter(code){
  $('err').textContent='';nick=$('nick').value.trim();
  if(!nick)return $('err').textContent='Please enter your name.';
  if(!/^[a-z0-9]{3,12}$/.test(code))return $('err').textContent='Enter a valid room code (letters and digits), or create a new room.';
  if(typeof Peer==='undefined')return $('err').textContent='Could not load the connection library. Check your internet.';
  $('err').textContent='Connecting…';let got=null,slot=0;
  for(let i=1;i<=SLOTS&&!got;i++){const r=await claim('lumen-'+code+'-'+i);
    if(r.p){got=r.p;slot=i}else if(r.err!=='unavailable-id')return $('err').textContent='Connection service is unreachable ('+r.err+'). Try again.'}
  if(!got)return $('err').textContent='This room is full (max 4), or someone just left. Wait 10 seconds and retry.';
  $('err').textContent='';peer=got;me=peer.id;showRoom(code);render();sys('Welcome! Share the room code to invite friends.');
  peer.on('connection',c=>setup(c,false));
  peer.on('disconnected',()=>{try{peer.reconnect()}catch(e){}});
  peer.on('error',()=>{});
  for(let j=1;j<=SLOTS;j++)if(j!==slot)setup(peer.connect('lumen-'+code+'-'+j,{reliable:true}),true);
}
function setup(c,out){
  c.on('open',()=>{
    if(conns[c.peer]&&conns[c.peer].open&&conns[c.peer]!==c){c.close();return}
    conns[c.peer]=c;c.send(JSON.stringify({t:'hi',from:me,name:nick}));
  });
  c.on('data',d=>{let m;try{m=JSON.parse(d)}catch(e){return}
    if(!m||m.from!==c.peer)return;m.name=String(m.name||'Guest').slice(0,16);
    if(m.t==='hi')handle({t:'join',id:c.peer,name:m.name,out});else handle(m)});
  c.on('close',()=>{if(conns[c.peer]===c){delete conns[c.peer];handle({t:'leave',id:c.peer})}});
  c.on('error',()=>{});
}
function showRoom(code){
  $('lobby').style.display='none';$('room').style.display='grid';$('rc').style.display='block';
  $('rc').textContent='Room · '+code+'  ⧉';$('rc').style.cursor='pointer';
  $('rc').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(code);toast('Room code copied. Send it to your friends!')};
}

/* ---------- messages from server ---------- */
function handle(m,code){
  const t=m.t;
  if(t==='join'){peers[m.id]={name:m.name,mic:false};mkpc(m.id,!!m.out);sys(m.name+' joined');render();
    if(local)send({t:'share',on:true,to:m.id,label:local.label});
    if(cur&&Object.keys(peers).filter(i=>i!==m.id).every(i=>me<i)){send({t:'load',url:cur.url,to:m.id});
      setTimeout(()=>send({t:'ctl',act:P.playing()?'play':'pause',time:P.time(),to:m.id}),3500)}}
  else if(t==='leave'){const p=peers[m.id];if(p)sys(p.name+' left');closePc(m.id);delete peers[m.id];if(sharerId===m.id)clearRemote();render()}
  else if(t==='sig')onSig(m.from,m);
  else if(t==='load'&&/^https?:\/\//.test(m.url||''))openLink(m.url,true,m.name);
  else if(t==='ctl'&&cur&&typeof m.time==='number')applySync(m);
  else if(t==='chat')addMsg(m.name,m.text,hue(m.name),false);
  else if(t==='react'&&typeof m.e==='string'&&m.e.length<9)fly(m.e);
  else if(t==='mic'){if(peers[m.from])peers[m.from].mic=!!m.on;render()}
  else if(t==='share'){
    if(m.on){sharerId=m.from;$('note').textContent='📺 '+m.name+' is sharing';$('note').style.display='block'}
    else if(sharerId===m.from)clearRemote()}
}
function render(){
  const box=$('ppl');box.textContent='';
  const all=[{id:me,name:nick+' (you)',mic:micOn,sh:!!local,c:nick},...Object.entries(peers).map(([id,p])=>({id,name:p.name,mic:p.mic,sh:sharerId===id,c:p.name}))];
  all.forEach(p=>{const d=document.createElement('div');d.className='pp';
    const a=document.createElement('div');a.className='av'+(p.mic?' on':'');a.style.background=hue(p.c);a.textContent=p.c.slice(0,1).toUpperCase();
    const w=document.createElement('div'),n=document.createElement('span'),s=document.createElement('small');
    n.textContent=p.name;s.textContent=(p.mic?'🎙 live':'🔇 muted')+(p.sh?' · sharing':'');
    w.append(n,s);d.append(a,w);box.appendChild(d)});
  $('cnt').textContent=all.length+'/4 in room';
}

/* ---------- WebRTC (perfect negotiation) ---------- */
function mkpc(id,initiator){
  if(pcs[id])return pcs[id];
  const pc=new RTCPeerConnection(ICE),o={pc,polite:me>id,making:false,ignore:false,senders:[],mic:null,audio:null};pcs[id]=o;
  pc.onnegotiationneeded=async()=>{try{o.making=true;await pc.setLocalDescription();send({t:'sig',to:id,k:'desc',d:pc.localDescription})}catch(e){}finally{o.making=false}};
  pc.onicecandidate=e=>{if(e.candidate)send({t:'sig',to:id,k:'ice',d:e.candidate})};
  pc.ontrack=e=>{
    const s=e.streams[0]||new MediaStream([e.track]);
    if(e.track.kind==='video'){clearLink();v.src='';v.removeAttribute('src');v.controls=false;v.srcObject=s;v.muted=false;showVideo();v.play().catch(()=>{$('tap').style.display='block'})}
    else if(!s.getVideoTracks().length){if(!o.audio)o.audio=new Audio();o.audio.srcObject=s;o.audio.play().catch(()=>{})} // friend's voice
  };
  if(initiator)pc.createDataChannel('lumen');            // kicks off the first negotiation
  if(local)local.getTracks().forEach(t=>o.senders.push(pc.addTrack(t,local)));
  if(mic)o.mic=pc.addTrack(mic,micStream);
  return o;
}
async function onSig(from,m){
  const o=pcs[from]||mkpc(from,false),pc=o.pc;
  try{
    if(m.k==='desc'){
      const clash=m.d.type==='offer'&&(o.making||pc.signalingState!=='stable');
      o.ignore=!o.polite&&clash;if(o.ignore)return;
      await pc.setRemoteDescription(m.d);
      if(m.d.type==='offer'){await pc.setLocalDescription();send({t:'sig',to:from,k:'desc',d:pc.localDescription})}
    }else if(m.k==='ice'){try{await pc.addIceCandidate(m.d)}catch(e){if(!o.ignore)console.warn(e)}}
  }catch(e){console.warn(e)}
}
function closePc(id){const o=pcs[id];if(!o)return;try{o.pc.close()}catch(e){}if(o.audio)o.audio.srcObject=null;delete pcs[id]}
$('tap').onclick=()=>{v.play();$('tap').style.display='none'};

/* ---------- sharing (host side) ---------- */
function clearLink(){cur=null;if(ytp){try{ytp.destroy()}catch(e){}ytp=null}$('yt').style.display='none';$('yt').textContent=''}
function showVideo(){v.style.display='block';$('empty').style.display='none'}
function clearRemote(){sharerId='';v.srcObject=null;v.style.display='none';$('empty').style.display='grid';$('note').style.display='none';$('tap').style.display='none';render()}
function startShare(stream,label){
  stopShare(true);clearLink();local=stream;local.label=label;
  Object.values(pcs).forEach(o=>stream.getTracks().forEach(t=>o.senders.push(o.pc.addTrack(t,stream))));
  send({t:'share',on:true,label});
  $('share').style.display='none';$('stop').style.display='';sys('You are sharing: '+label);render();
}
function stopShare(quiet){
  if(!local)return;
  local.getTracks().forEach(t=>{t.onended=null;t.stop()});
  Object.values(pcs).forEach(o=>{o.senders.forEach(s=>{try{o.pc.removeTrack(s)}catch(e){}});o.senders=[]});
  local=null;v.pause();v.removeAttribute('src');v.srcObject=null;v.controls=false;v.style.display='none';$('empty').style.display='grid';
  $('share').style.display='';$('stop').style.display='none';
  if(!quiet){send({t:'share',on:false});sys('You stopped sharing')}render();
}
async function shareScreen(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia)return toast('Screen sharing needs desktop Chrome, Edge or Firefox over HTTPS.');
  try{
    const s=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:30},audio:true});
    if(!s.getAudioTracks().length)toast('No audio captured. Tick “Share tab audio” so friends can hear it.');
    clearLink();v.removeAttribute('src');v.srcObject=s;v.muted=true;v.controls=false;showVideo();v.play().catch(()=>{});
    s.getVideoTracks()[0].onended=()=>stopShare();startShare(s,'screen / tab');
  }catch(e){toast('Sharing cancelled')}
}
function playFile(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  stopShare(true);clearLink();v.srcObject=null;v.src=URL.createObjectURL(f);v.muted=false;v.controls=true;showVideo();
  v.onloadeddata=()=>{
    const s=v.captureStream?v.captureStream():(v.mozCaptureStream&&v.mozCaptureStream());
    if(!s)return toast('This browser cannot stream files. Use Chrome, Edge or Firefox.');
    v.play().catch(()=>{});startShare(s,f.name.slice(0,40));
  };
}
$('share').onclick=$('share2').onclick=shareScreen;
$('file2').onclick=()=>$('file').click();$('file').onchange=playFile;$('stop').onclick=()=>stopShare();

/* ---------- microphone ---------- */
$('mic').onclick=async()=>{
  try{
    if(!mic){
      micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      mic=micStream.getAudioTracks()[0];micOn=true;
      Object.values(pcs).forEach(o=>{o.mic=o.pc.addTrack(mic,micStream)});
    }else{micOn=!micOn;mic.enabled=micOn}
    $('mic').className=micOn?'on':'off';$('mic').textContent=micOn?'🎙':'🔇';
    send({t:'mic',on:micOn});render();toast(micOn?'Mic is on. Use headphones to avoid echo.':'Mic muted');
  }catch(e){toast('Microphone blocked. Allow it in the browser address bar.')}
};

/* ---------- leave / reset ---------- */
function resetUI(){
  stopShare(true);clearLink();Object.keys(pcs).forEach(closePc);
  if(mic){mic.stop();mic=null;micStream=null;micOn=false}
  try{peer&&peer.destroy()}catch(e){}peer=null;conns={};me='';peers={};sharerId='';
  v.srcObject=null;v.style.display='none';$('empty').style.display='grid';$('note').style.display='none';
  $('msgs').textContent='';$('ppl').textContent='';$('mic').className='off';$('mic').textContent='🎙';
  $('room').style.display='none';$('rc').style.display='none';$('lobby').style.display='block';
}
$('leave').onclick=resetUI;


/* ---------- watch a link inside the app (YouTube or direct video), synced ---------- */
const P={
  time:()=>cur.kind==='yt'?(ytp&&ytp.getCurrentTime?ytp.getCurrentTime():0):v.currentTime,
  playing:()=>cur.kind==='yt'?(ytp&&ytp.getPlayerState&&ytp.getPlayerState()===1):!v.paused,
  play:()=>cur.kind==='yt'?ytp.playVideo():v.play().catch(()=>{$('tap').style.display='block'}),
  pause:()=>cur.kind==='yt'?ytp.pauseVideo():v.pause(),
  seek:t=>cur.kind==='yt'?ytp.seekTo(t,true):(v.currentTime=t)
};
const ytId=u=>{const m=u.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([\w-]{11})/);return m&&m[1]};
const ctl=act=>{if(!applying&&cur)send({t:'ctl',act,time:P.time()})};
function applySync(m){
  applying=true;
  try{if(Math.abs(P.time()-m.time)>1.2)P.seek(m.time);m.act==='play'?P.play():P.pause()}catch(e){}
  setTimeout(()=>applying=false,900);
}
function loadYT(){
  if(window.YT&&YT.Player)return Promise.resolve();
  return ytReady||(ytReady=new Promise(r=>{const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.appendChild(s);window.onYouTubeIframeAPIReady=r}));
}
async function openLink(url,remote){
  url=url.trim();
  if(/netflix\.com|primevideo\.com|disneyplus\.com|hotstar\.com|hulu\.com/i.test(url))
    return toast('That site cannot play inside other apps. Use “Share tab / screen” instead.');
  const id=ytId(url),direct=/^https?:\/\/\S+\.(mp4|webm|ogv|mov|m4v)(\?\S*)?$/i.test(url);
  if(!id&&!direct)return toast('Paste a YouTube link or a direct .mp4/.webm link.');
  stopShare(true);clearLink();v.pause();v.srcObject=null;v.removeAttribute('src');
  if(id){
    await loadYT();$('empty').style.display='none';v.style.display='none';$('yt').style.display='block';
    $('yt').innerHTML='<div id="ytp"></div>';cur={kind:'yt',url};
    ytp=new YT.Player('ytp',{videoId:id,playerVars:{playsinline:1,rel:0},events:{onStateChange:e=>{if(e.data===1)ctl('play');else if(e.data===2)ctl('pause')}}});
  }else{
    cur={kind:'file',url};v.src=url;v.controls=true;v.muted=false;showVideo();
  }
  if(!remote){send({t:'load',url});sys('You started: '+url.slice(0,60))}else sys('Now playing a shared link');
}
v.onplay=()=>{if(cur&&cur.kind==='file')ctl('play')};
v.onpause=()=>{if(cur&&cur.kind==='file')ctl('pause')};
v.onseeked=()=>{if(cur&&cur.kind==='file')ctl(v.paused?'pause':'play')};
let lastT=0,lastW=Date.now();   // YouTube has no seek event, so detect jumps
setInterval(()=>{
  if(!cur||cur.kind!=='yt'||!ytp||!ytp.getCurrentTime)return;
  const t=ytp.getCurrentTime(),now=Date.now(),pl=ytp.getPlayerState()===1;
  if(!applying&&Math.abs(t-(lastT+(pl?(now-lastW)/1000:0)))>1.5)ctl(pl?'play':'pause');
  lastT=t;lastW=now;
},500);
$('go').onclick=()=>{const u=$('url').value;if(u.trim())openLink(u)};
$('url').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
$('link').onclick=()=>{const u=prompt('Paste a YouTube or direct video link');if(u)openLink(u)};
