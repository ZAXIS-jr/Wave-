const SB_URL='https://ahrnxaolzbekiywzzuuw.supabase.co';
const SB_KEY='sb_publishable_6Y15BkKEijOaeJO8w5IcAA_u8PmbPVE';
const sb=window.supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id);
const m=$('m'),t=$('t');
let me=null,profiles=[],contactIds=new Set(),online=new Set(),cur=null,authMode='login',chan=null,started=false;
let screen='chats',lastTab='chats',userCC='',readsKey='reads',reads={};
const store={},seen=new Set();

/* ---------- helpers ---------- */
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function digits(s){return String(s||'').replace(/\D/g,'');}
function fmt(ts){return new Date(ts).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}
function initial(s){return (s||'?').trim().charAt(0).toUpperCase()||'?';}
function pById(id){return profiles.find(x=>x.id===id);}
function nameOf(id){const p=pById(id);return p?p.name:'Member';}

/* ---------- style prefs ---------- */
const themeEl=$('cTheme'),fontEl=$('cFont');
let prefs={theme:'light',font:'baskerville',size:16};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('prefs')||'{}'));}catch(e){}
function applyPrefs(){
  document.body.dataset.theme=prefs.theme;
  document.body.dataset.font=prefs.font;
  document.documentElement.style.setProperty('--size',prefs.size+'px');
  themeEl.value=prefs.theme;fontEl.value=prefs.font;
  $('szv').textContent=prefs.size;
  try{localStorage.setItem('prefs',JSON.stringify(prefs));}catch(e){}
}
themeEl.onchange=()=>{prefs.theme=themeEl.value;applyPrefs();};
fontEl.onchange=()=>{prefs.font=fontEl.value;applyPrefs();};
function sz(d){prefs.size=Math.min(30,Math.max(12,prefs.size+d));applyPrefs();}
applyPrefs();
const bw=$('bubbles');
for(let i=0;i<10;i++){
  const b=el('div','bub');
  const s=30+Math.random()*80;
  b.style.cssText='width:'+s+'px;height:'+s+'px;left:'+Math.random()*92+'%;animation-duration:'+(10+Math.random()*12)+'s;animation-delay:-'+Math.random()*15+'s';
  bw.appendChild(b);
}

/* ---------- login / sign up ---------- */
function mode(x){
  authMode=x;
  $('aName').style.display=x==='signup'?'block':'none';
  $('aEm').style.display=x==='signup'?'block':'none';
  $('aGo').textContent=x==='signup'?'Create account':'Log in';
  $('tLogin').classList.toggle('active',x==='login');
  $('tSign').classList.toggle('active',x==='signup');
  $('err').textContent='';
}
function showErr(msg,e){
  $('err').textContent=msg;
  if(e){e.classList.remove('bad');void e.offsetWidth;e.classList.add('bad');e.focus();}
}
async function submitAuth(){
  const name=$('aName').value.trim(),email=$('aEm').value.trim(),pw=$('aPw').value;
  const cc=digits($('aCc').value),ph=digits($('aPh').value).replace(/^0+/,'');
  const full=cc+ph;
  if(authMode==='signup'&&!name)return showErr('Please enter your name',$('aName'));
  if(!cc||cc.length>4)return showErr('Enter your country code, for example +233',$('aCc'));
  if(ph.length<6||ph.length>12)return showErr('Enter a valid phone number',$('aPh'));
  if(authMode==='signup'&&!/^\S+@\S+\.\S+$/.test(email))return showErr('Enter a valid email',$('aEm'));
  if(pw.length<6)return showErr('Password must be at least 6 characters',$('aPw'));
  $('aGo').disabled=true;
  const fake=full+'@wifichat.app';
  let r;
  if(authMode==='signup')r=await sb.auth.signUp({email:fake,password:pw,options:{data:{name:name,phone:full,email:email,cc:cc}}});
  else r=await sb.auth.signInWithPassword({email:fake,password:pw});
  $('aGo').disabled=false;
  if(r.error){
    const msg=r.error.message||'Something went wrong';
    if(/already/i.test(msg))showErr('This phone number is already registered. Log in instead.');
    else if(/invalid login/i.test(msg))showErr('Wrong phone number or password');
    else showErr(msg);
    return;
  }
  if(!r.data.session){showErr('Turn off "Confirm email" in Supabase, then try again');return;}
  try{localStorage.setItem('cc',cc);}catch(e){}
  if(authMode==='login')sb.auth.updateUser({data:{cc:cc}});
  startApp(r.data.session.user);
}
['aName','aCc','aPh','aEm','aPw'].forEach(id=>{
  $(id).addEventListener('input',()=>{$('err').textContent='';$(id).classList.remove('bad');});
  $(id).addEventListener('keydown',e=>{if(e.key==='Enter')submitAuth();});
});
async function logout(){await sb.auth.signOut();location.reload();}

/* ---------- screens ---------- */
function setTabs(){
  $('tabChats').classList.toggle('active',lastTab==='chats');
  $('tabContacts').classList.toggle('active',lastTab==='contacts');
}
function show(s){
  screen=s;
  ['chats','contacts','conv','settings'].forEach(x=>$(x+'View').classList.toggle('on',x===s));
  $('app').classList.toggle('full',s==='conv'||s==='settings');
  $('menu').style.display='none';
}
function showTab(x){
  lastTab=x;setTabs();show(x);
  if(x==='chats')renderChats();else renderContacts();
}
function pushScreen(){try{history.pushState({v:1},'');}catch(e){}}
function leave(){
  if(screen==='conv')cur=null;
  showTab(lastTab);
}
function back(){if(history.state&&history.state.v)history.back();else leave();}
window.addEventListener('popstate',()=>{if(screen==='conv'||screen==='settings')leave();});
function openConv(id){
  cur=id;markRead(id);
  pushScreen();show('conv');render();
}
function openSettings(){
  $('setName').textContent=me?me.name:'';
  $('setPhone').textContent=me&&me.phone?'+'+me.phone:'';
  pushScreen();show('settings');
}
function toggleMenu(){
  const mn=$('menu');
  mn.style.display=mn.style.display==='flex'?'none':'flex';
}

/* ---------- unread ---------- */
function saveReads(){try{localStorage.setItem(readsKey,JSON.stringify(reads));}catch(e){}}
function lastOf(k){const a=store[k];return a&&a.length?a[a.length-1]:null;}
function unreadOf(k){
  const r=reads[k]||'';
  return (store[k]||[]).filter(d=>d.sender!==me.id&&d.created_at>r).length;
}
function markRead(k){const l=lastOf(k);if(l){reads[k]=l.created_at;saveReads();}}
function updateBadge(){
  let tot=0;Object.keys(store).forEach(k=>{tot+=unreadOf(k);});
  $('tabBadge').textContent=tot?' ('+tot+')':'';
}

/* ---------- lists ---------- */
function renderChats(){
  const l=$('chatList');l.innerHTML='';
  const keys=Object.keys(store).filter(k=>store[k].length)
    .sort((a,b)=>lastOf(b).created_at.localeCompare(lastOf(a).created_at));
  keys.forEach(k=>{
    const p=pById(k)||{name:'Unknown',phone:''};
    const last=lastOf(k),u=unreadOf(k);
    const row=el('div','item'+(online.has(k)?' on':''));
    const mid=el('div','mid');
    mid.append(
      el('div','nm',p.name+(p.phone&&!contactIds.has(k)?' (+'+p.phone+')':'')),
      el('div','pv',(last.sender===me.id?'You: ':'')+last.body)
    );
    const rt=el('div','rt');
    rt.append(el('div','tm2',fmt(last.created_at)));
    if(u)rt.append(el('div','badge',String(u)));
    row.append(el('div','av',initial(p.name)),mid,rt);
    row.onclick=()=>openConv(k);
    l.appendChild(row);
  });
  $('emptyChats').style.display=keys.length?'none':'block';
  updateBadge();
}
function renderContacts(){
  const l=$('contactList');l.innerHTML='';
  const q=$('search').value.trim().toLowerCase(),qd=digits(q);
  const list=profiles.filter(p=>contactIds.has(p.id)&&
    (!q||p.name.toLowerCase().includes(q)||(qd&&p.phone.includes(qd))));
  list.forEach(p=>{
    const row=el('div','item'+(online.has(p.id)?' on':''));
    const mid=el('div','mid');
    mid.append(el('div','nm',p.name),el('div','pv','+'+p.phone));
    const rm=el('button','rm','Remove');
    rm.onclick=e=>{e.stopPropagation();removeContact(p.id);};
    row.append(el('div','av',initial(p.name)),mid,rm);
    row.onclick=()=>openConv(p.id);
    l.appendChild(row);
  });
  $('emptyContacts').style.display=list.length?'none':'block';
}
$('search').addEventListener('input',renderContacts);
function refresh(){
  if(screen==='chats')renderChats();
  else if(screen==='contacts')renderContacts();
  else if(screen==='conv')$('title').textContent=online.has(cur)?'online':'offline';
}

/* ---------- contacts ---------- */
function note(s){$('cNote').textContent=s;}
async function loadContacts(){
  const r=await sb.from('chat_contacts').select('contact');
  contactIds=new Set((r.data||[]).map(x=>x.contact));
}
async function loadProfiles(){
  const r=await sb.from('chat_profiles').select('id,name,phone').order('name').limit(1000);
  profiles=(r.data||[]).filter(p=>p.id!==me.id);
}
async function removeContact(id){
  if(!confirm('Remove '+nameOf(id)+' from your contacts?'))return;
  await sb.from('chat_contacts').delete().eq('owner',me.id).eq('contact',id);
  contactIds.delete(id);renderContacts();
}
function candidates(raw,cc){
  const s=String(raw).trim(),d=digits(s);
  if(!d)return[];
  if(s.startsWith('+'))return[d];
  if(d.startsWith('00'))return[d.slice(2)];
  const l=d.replace(/^0+/,'');
  return[cc+l,d];
}
async function addByPhones(list){
  if(!list.length){note('No phone numbers found.');return -1;}
  const map=new Map();
  for(let i=0;i<list.length;i+=300){
    const r=await sb.rpc('chat_find_members',{phones:list.slice(i,i+300)});
    if(r.error){note('Could not check contacts: '+r.error.message);return -1;}
    (r.data||[]).forEach(x=>map.set(x.id,x));
  }
  const fresh=[...map.values()].filter(x=>!contactIds.has(x.id));
  if(fresh.length){
    const r2=await sb.from('chat_contacts').upsert(
      fresh.map(x=>({owner:me.id,contact:x.id})),
      {onConflict:'owner,contact',ignoreDuplicates:true});
    if(r2.error){note('Could not save contacts: '+r2.error.message);return -1;}
    fresh.forEach(x=>contactIds.add(x.id));
    await loadProfiles();
  }
  renderContacts();
  return fresh.length;
}
async function pickContacts(){
  const cc=digits($('nCc').value);
  if(!cc){note('Type your country code first (for example +233) in the box below, then try again.');$('nCc').focus();return;}
  userCC=cc;try{localStorage.setItem('cc',cc);}catch(e){}
  if(!('contacts' in navigator)||!('ContactsManager' in window)){
    note('This browser cannot open your phone contacts. Use Add by number instead.');return;
  }
  let picked;
  try{picked=await navigator.contacts.select(['tel'],{multiple:true});}
  catch(e){note('Could not open your contacts.');return;}
  if(!picked||!picked.length){note('No contacts selected.');return;}
  const set=new Set();
  picked.forEach(c=>(c.tel||[]).forEach(tel=>candidates(tel,cc).forEach(x=>set.add(x))));
  note('Checking '+picked.length+' contacts...');
  const n=await addByPhones([...set]);
  if(n<0)return;
  note(n?('Added '+n+' contact'+(n>1?'s':'')+' who use Wave.'):'None of the selected contacts use Wave yet.');
}
async function addNumber(){
  const cc=digits($('nCc').value),ph=digits($('nPh').value).replace(/^0+/,'');
  if(!cc){note('Enter the country code, for example +233');$('nCc').focus();return;}
  if(ph.length<6){note('Enter a valid phone number');$('nPh').focus();return;}
  try{localStorage.setItem('cc',cc);}catch(e){}
  const n=await addByPhones([cc+ph]);
  if(n<0)return;
  if(n){note('Contact added.');$('nPh').value='';}
  else if(profiles.some(p=>contactIds.has(p.id)&&p.phone===cc+ph))note('Already in your contacts.');
  else note('That number is not on Wave yet.');
}

/* ---------- messages ---------- */
function keyOf(d){return d.sender===me.id?d.recipient:d.sender;}
function addMsg(d){
  const x=el('div','b'+(d.sender===me.id?' me':''));
  const s=el('small');
  s.append(el('span','',d.sender===me.id?'You':(d.sender_name||'Member')),el('span','tm',fmt(d.created_at)));
  x.append(s,el('span','',d.body));
  m.appendChild(x);
}
function render(){
  m.innerHTML='';
  (store[cur]||[]).forEach(addMsg);
  m.scrollTop=m.scrollHeight;
  $('convName').textContent=nameOf(cur);
  $('title').textContent=online.has(cur)?'online':'offline';
}
async function loadMessages(){
  const r=await sb.from('chat_messages').select('*').order('created_at',{ascending:false}).limit(500);
  (r.data||[]).reverse().forEach(d=>{
    if(!d.recipient)return;
    seen.add(d.id);const k=keyOf(d);(store[k]=store[k]||[]).push(d);
  });
}
async function onNewMsg(d){
  if(!d||!d.recipient||seen.has(d.id))return;
  seen.add(d.id);
  const k=keyOf(d);
  if(!pById(k))await loadProfiles();
  (store[k]=store[k]||[]).push(d);
  if(screen==='conv'&&cur===k){markRead(k);render();}
  else refresh();
  updateBadge();
}
function subscribe(){
  sb.channel('msgs').on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages'},pl=>onNewMsg(pl.new)).subscribe();
  chan=sb.channel('online',{config:{presence:{key:me.id}}});
  chan.on('presence',{event:'sync'},()=>{online=new Set(Object.keys(chan.presenceState()));refresh();});
  chan.subscribe(async s=>{if(s==='SUBSCRIBED')await chan.track({name:me.name});});
}
async function sendMsg(){
  const body=t.value.trim();if(!body||!me||!cur)return;
  t.value='';
  const row={sender:me.id,sender_name:me.name,body:body,recipient:cur};
  const r=await sb.from('chat_messages').insert(row).select().single();
  if(r.error){t.value=body;$('title').textContent='Could not send: '+r.error.message;return;}
  const d=r.data;
  if(!seen.has(d.id)){seen.add(d.id);const k=keyOf(d);(store[k]=store[k]||[]).push(d);markRead(k);render();}
}
t.onkeydown=e=>{if(e.key==='Enter')sendMsg();};

async function startApp(user){
  if(started)return;started=true;
  $('auth').style.display='none';$('app').style.display='flex';
  const r=await sb.from('chat_profiles').select('id,name,phone').eq('id',user.id).single();
  me=r.data||{id:user.id,name:(user.user_metadata&&user.user_metadata.name)||'Me',phone:''};
  readsKey='reads_'+me.id;
  userCC=(user.user_metadata&&user.user_metadata.cc)||localStorage.getItem('cc')||'';
  $('nCc').value=userCC?'+'+userCC:'';
  await loadContacts();await loadProfiles();await loadMessages();
  const raw=localStorage.getItem(readsKey);
  try{reads=JSON.parse(raw||'{}');}catch(e){reads={};}
  if(!raw)Object.keys(store).forEach(markRead);
  try{history.replaceState(null,'');}catch(e){}
  showTab('chats');subscribe();listenCalls();
}

/* ---------- audio and video calls ---------- */
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]};
let pc=null,localStream=null,peer=null,callVideo=false,inCall=false,connected=false;
let pendingOffer=null,pendingIce=[],ringTimer=null,callTimer=null,startTs=0,muted=false,camOff=false;
const peerChans={};

function getPeerChan(id){
  if(peerChans[id])return peerChans[id];
  peerChans[id]=new Promise(res=>{
    const c=sb.channel('user-'+id);
    c.subscribe(s=>{
      if(s==='SUBSCRIBED')res(c);
      if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){delete peerChans[id];res(null);}
    });
  });
  return peerChans[id];
}
async function sig(to,payload){
  const c=await getPeerChan(to);
  if(!c)return;
  c.send({type:'broadcast',event:'sig',payload:Object.assign({from:me.id,name:me.name},payload)});
}
function listenCalls(){
  sb.channel('user-'+me.id).on('broadcast',{event:'sig'},e=>handleSig(e.payload)).subscribe();
}
function setStatus(s){$('cStatus').textContent=s;}
function showCall(status){
  $('cName').textContent=nameOf(peer);
  setStatus(status);
  $('remoteV').style.opacity=callVideo?'1':'0';
  $('call').style.display='flex';
}
async function getMedia(video){
  localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:video?{facingMode:'user'}:false});
  $('localV').srcObject=localStream;
  $('localV').style.display=video?'block':'none';
  $('btnCam').style.display=video?'inline-block':'none';
  muted=false;camOff=false;
  $('btnMute').textContent='Mute';$('btnCam').textContent='Camera off';
}
function makePC(){
  pc=new RTCPeerConnection(ICE);
  localStream.getTracks().forEach(tk=>pc.addTrack(tk,localStream));
  pc.onicecandidate=e=>{if(e.candidate&&peer)sig(peer,{type:'ice',cand:e.candidate.toJSON()});};
  pc.ontrack=e=>{
    const v=$('remoteV');
    if(v.srcObject!==e.streams[0])v.srcObject=e.streams[0];
    v.play().catch(()=>{});
  };
  pc.onconnectionstatechange=()=>{
    if(!pc)return;
    if(pc.connectionState==='connected'){connected=true;clearTimeout(ringTimer);startTimer();}
    else if(pc.connectionState==='failed')endCall(true,'Call failed. The network may be blocking calls.');
    else if(pc.connectionState==='disconnected')setStatus('Reconnecting...');
  };
}
function drainIce(){
  if(!pc)return;
  pendingIce.forEach(c=>pc.addIceCandidate(c).catch(()=>{}));
  pendingIce=[];
}
function startTimer(){
  startTs=Date.now();clearInterval(callTimer);
  callTimer=setInterval(()=>{
    const s=Math.floor((Date.now()-startTs)/1000);
    setStatus(String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'));
  },1000);
}
async function startCall(video){
  if(inCall||!me||!cur)return;
  if(!online.has(cur)){$('title').textContent=nameOf(cur)+' is offline. They must have the app open to get calls.';return;}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('title').textContent='Calls are not supported in this browser';return;}
  peer=cur;callVideo=video;inCall=true;connected=false;pendingIce=[];
  showCall('Calling...');
  try{await getMedia(video);}
  catch(e){endCall(false,'Could not use the microphone or camera. Allow permission and try again.');return;}
  makePC();
  const off=await pc.createOffer();
  await pc.setLocalDescription(off);
  sig(peer,{type:'offer',video:video,sdp:pc.localDescription});
  ringTimer=setTimeout(()=>{if(inCall&&!connected){sig(peer,{type:'end'});endCall(false,'No answer');}},45000);
}
async function handleSig(d){
  if(!d||!me)return;
  if(d.type==='offer'){
    if(inCall){sig(d.from,{type:'busy'});return;}
    inCall=true;peer=d.from;callVideo=!!d.video;pendingOffer=d.sdp;pendingIce=[];connected=false;
    $('inName').textContent=d.name||nameOf(d.from);
    $('inType').textContent=d.video?'Incoming video call':'Incoming audio call';
    $('incoming').style.display='flex';
    if(navigator.vibrate)navigator.vibrate([400,200,400,200,400]);
    ringTimer=setTimeout(()=>{if(inCall&&!connected&&pendingOffer){sig(peer,{type:'end'});endCall(false);}},45000);
    return;
  }
  if(d.from!==peer)return;
  if(d.type==='answer'&&pc){await pc.setRemoteDescription(d.sdp);drainIce();}
  else if(d.type==='ice'){
    if(pc&&pc.remoteDescription)pc.addIceCandidate(d.cand).catch(()=>{});
    else pendingIce.push(d.cand);
  }
  else if(d.type==='end')endCall(false,'Call ended');
  else if(d.type==='decline')endCall(false,'Call declined');
  else if(d.type==='busy')endCall(false,'User is busy on another call');
}
async function answerCall(){
  clearTimeout(ringTimer);
  $('incoming').style.display='none';
  if(navigator.vibrate)navigator.vibrate(0);
  showCall('Connecting...');
  try{await getMedia(callVideo);}
  catch(e){sig(peer,{type:'decline'});endCall(false,'Could not use the microphone or camera. Allow permission and try again.');return;}
  makePC();
  await pc.setRemoteDescription(pendingOffer);
  pendingOffer=null;
  drainIce();
  const ans=await pc.createAnswer();
  await pc.setLocalDescription(ans);
  sig(peer,{type:'answer',sdp:pc.localDescription});
}
function declineCall(){sig(peer,{type:'decline'});endCall(false);}
function endCall(notify,msg){
  if(notify&&peer)sig(peer,{type:'end'});
  clearTimeout(ringTimer);clearInterval(callTimer);
  if(pc){try{pc.close();}catch(e){}pc=null;}
  if(localStream){localStream.getTracks().forEach(tk=>tk.stop());localStream=null;}
  $('remoteV').srcObject=null;$('localV').srcObject=null;
  $('call').style.display='none';$('incoming').style.display='none';
  if(navigator.vibrate)navigator.vibrate(0);
  inCall=false;connected=false;peer=null;pendingOffer=null;pendingIce=[];
  if(msg)$('title').textContent=msg;
}
function toggleMute(){
  if(!localStream)return;
  muted=!muted;
  localStream.getAudioTracks().forEach(tk=>tk.enabled=!muted);
  $('btnMute').textContent=muted?'Unmute':'Mute';
}
function toggleCam(){
  if(!localStream)return;
  camOff=!camOff;
  localStream.getVideoTracks().forEach(tk=>tk.enabled=!camOff);
  $('btnCam').texContent=camOff?'Camera on':'Camera off';
}
window.addEventListener('beforeunload',()=>{if(inCall&&peer)sig(peer,{type:'end'});});

mode('login');
sb.auth.getSession().then(r=>{if(r.data&&r.data.session)startApp(r.data.session.user);});

/* ---------- liquid effects ---------- */
const wv=el('div');wv.id='waves';document.body.appendChild(wv);
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#menu,#menuBtn'))$('menu').style.display='none';
  const b=e.target.closest('button');
  if(b){
    b.classList.remove('wobble','slosh');b.classList.add('down');
    void b.offsetWidth;
    b.classList.add('slosh');
    setTimeout(()=>b.classList.remove('slosh'),1200);
    const r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2;
    for(let i=0;i<3;i++){
      const rp=el('span','ripple');
      rp.style.cssText='width:'+d+'px;height:'+d+'px;left:'+(e.clientX-r.left-d/2)+'px;top:'+(e.clientY-r.top-d/2)+'px;animation-delay:'+(i*.18)+'s';
      b.appendChild(rp);setTimeout(()=>rp.remove(),1200);
    }
    return;
  }
  if(e.target.closest('input,select,.b,.item,#menu,.setbody'))return;
  for(let i=0;i<3;i++){
    const ring=el('div','wring');
    ring.style.left=e.clientX+'px';ring.style.top=e.clientY+'px';
    ring.style.animationDelay=(i*.22)+'s';
    wv.appendChild(ring);setTimeout(()=>ring.remove(),2200);
  }
});
function release(e){
  const b=e.target.closest&&e.target.closest('button');if(!b)return;
  b.classList.remove('down');b.classList.add('wobble');
  setTimeout(()=>b.classList.remove('wobble'),600);
}
document.addEventListener('pointerup',release);
document.addEventListener('pointercancel',release);
  