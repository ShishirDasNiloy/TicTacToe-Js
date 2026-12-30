// Firebase is loaded only when entering a room.
const rooms = (() => {
  const words = [
    ['Create a private room or paste an invite.', 'Waiting for opponent', 'Connected', 'Offline', 'Copy invite', 'Leave room', 'Room unavailable. Check your code, password and connection.', 'Copied', 'Waiting for confirmation', 'Connecting…'],
    ['রুম তৈরি করো বা লিংক দাও।', 'প্রতিপক্ষের অপেক্ষায়', 'সংযুক্ত', 'অফলাইন', 'লিংক কপি', 'রুম ছাড়ো', 'রুম খোলা যায়নি। কোড, পাসওয়ার্ড ও সংযোগ দেখো।','কপি হয়েছে','সম্মতির অপেক্ষায়','সংযোগ হচ্ছে…'],
    ['Создайте комнату или вставьте ссылку.', 'Ждём соперника','На связи','Не в сети','Копировать ссылку','Выйти из комнаты','Проверьте код, пароль и соединение.','Скопировано','Ждём подтверждения','Подключение…']
  ];
  const msg = i => words[lang][i];
  const ready = () => !!window.firebaseConfig?.databaseURL;
  let session, pending = false, deferredInvite = false;
  function setupPanel() {
    const active = !!session;
    document.body.classList.toggle('in-room', active);
    id('panel').hidden = active;
    id('leave').hidden = !active;
    id('lobby').hidden = !active || session.me !== 'host' || !!session.data?.guest;
    if (active) return show();
    if (!ready()) return;
    id('pass').disabled = id('code').disabled = pending;
    id('start').disabled = pending;
    id('notice').textContent = msg(pending ? 9 : 0);
    id('pick').hidden = id('length').hidden = id('length').previousElementSibling.hidden =
      draft.mode === 2 && !!draft.action;
  }
  async function key(code, password) {
    const encoder = new TextEncoder();
    const material = await crypto.subtle.importKey('raw', encoder.encode('xo:'+password), 'PBKDF2',false,['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2', salt:encoder.encode(code),
      iterations:600000,hash:'SHA-256'},material,256);
    return Array.from(new Uint8Array(bits), b=>b.toString(16).padStart(2,'0')).join('');
  }
  function resetView(room) {
    if (!window.matchMedia?.('(max-width:720px)').matches) return;
    requestAnimationFrame(() => {
      if (session === room) window.scrollTo(0, 0);
    });
  }
  async function enter() {
    if (!ready() || pending || session) return;
    pending = true;
    const join = !!draft.action, side = draft.side, length = draft.length;
    const name = id('first').value.trim() || t(join?17:16);
    const code = join ? id('code').value.trim().split('#room=').pop().toUpperCase() :
      Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
    setupPanel();
    try {
      if (!/^[A-Z2-9]{16}$/.test(code)) throw Error();
      const path = 'rooms/'+await key(code,id('pass').value);
      const base = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-';
      const [app,auth,db] = await Promise.all(['app','auth','database'].map(m=>import(base+m+'.js')));
      const instance = app.getApps()[0] || app.initializeApp(window.firebaseConfig);
      const account = auth.initializeAuth(instance,{persistence:auth.browserSessionPersistence});
      await account.authStateReady();
      const user = account.currentUser || (await auth.signInAnonymously(account)).user;
      const store = db.getDatabase(instance);
      const root = db.ref(store,path);
      const me = join?'guest':'host', other = join?'host':'guest';
      const player = {uid:user.uid,name};
      if (join) await db.set(db.child(root,'guest'),player);
      else await db.set(root,{host:player,side,length,created:db.serverTimestamp()});
      clearInvite();
      id('pass').value = '';
      clearTimeout(timer);
      const s = session = {root,db,me,other,code,online:false,unsub:[],index:0,ply:0};
      game = {mode:2,side,length,first:name,second:'…'};
      score=[0,0,0];reset();
      const presence = db.child(root,'online/'+me);
      s.unsub.push(db.onValue(db.ref(store,'.info/connected'),async snap=>{
        if (s!==session) return;
        s.online = snap.val()===true;
        render();
        show();
        if (s.online) {
          try {
            await db.onDisconnect(presence).remove();
            if(s===session) await db.set(presence,true);
          } catch { if(s===session) id('connection').textContent=msg(3); }
        }
      }));
      s.unsub.push(db.onValue(root,snap=>{
        if(s!==session)return;
        if(!snap.exists()) return leave(false);
        const wasWaiting = !s.data?.guest;
        s.data=snap.val();
        if (wasWaiting && s.data?.guest) resetView(s);
        sync(s);
      },()=>{if(s===session)leave(false)}));
      s.expire=setTimeout(()=>{if(s===session)leave(true)},3600000);
      setupPanel();
      resetView(s);
    } catch (error) {
      console.warn('Room connection failed',error.code || error.name);
      id('notice').textContent=msg(6);
    } finally {
      pending=false;
      id('start').disabled=false;
      id('pass').disabled=id('code').disabled=false;
      if (deferredInvite) {
        deferredInvite = false;
        readInvite();
      }
    }
  }
  // Apply the same ordered moves on both devices, ignoring repeated snapshots.
  function sync(s) {
    const d=s.data;
    Object.assign(game,{first:d.host.name,second:d.guest?.name||'…',side:d.side,length:d.length});
    if(!s.ply && !s.index)turn=game.side;
    while(d.guest){
      const r=d.rounds?.['r'+s.index];
      if(!r)break;
      while(result===null && s.ply<9){
        const role=turn===game.side?'host':'guest';
        const i=r[role]?.['m'+s.ply];
        if(!Number.isInteger(i)||i<0||i>8||board[i]!==null)break;
        s.ply++;
        move(i);
      }
      if(result===null||!r.host?.next||!r.guest?.next)break;
      if(finished())score=[0,0,0];
      s.index++;s.ply=0;reset();
    }
    render();show();
  }
  function show(){
    const s=session;
    if(!s)return;
    const d=s.data;
    const inviting=s.me==='host' && !d?.guest;
    id('lobby').hidden = !inviting;
    id('copy').hidden=id('roomNumber').hidden=!inviting;
    id('roomNumber').textContent=inviting?s.code:'';
    id('connection').textContent=msg(!s.online?3:!d?.guest?1:d.online?.[s.other]?2:3);
    id('copy').textContent=msg(4);
    id('leave').textContent=msg(5);
    const waiting=d?.rounds?.['r'+s.index]?.[s.me]?.next;
    if(waiting)id('next').textContent=msg(8);
    id('next').disabled=!!waiting||!s.online;
  }
  function send(field,value){
    const s=session;
    if(!s?.online||!s.data?.guest)return;
    const path='rounds/r'+s.index+'/'+s.me+'/'+field;
    s.db.set(s.db.child(s.root,path),value).catch(()=>{if(s===session)leave(false)});
  }
  function play(i){
    const s=session;
    if(s && result===null && board[i]===null && (turn===game.side)===(s.me==='host'))send('m'+s.ply,i);
  }
  function leave(remove){
    const s=session;
    if(!s)return;
    session=null;clearTimeout(s.expire);
    s.unsub.forEach(stop=>stop());
    if(remove)s.db.remove(s.root).catch(()=>{});
    id('next').disabled=false;
    draft.mode=0;setup();begin();
    clearInvite();
  }
  function clearInvite(){
    id('code').value = '';
    id('pass').value = '';
    if (!deferredInvite && location.hash.startsWith('#room=')) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  function readInvite(){
    if (pending) { deferredInvite = true; return; }
    if (!location.hash.startsWith('#room=')) {
      if (!session) clearInvite();
      return;
    }
    const code = new URLSearchParams(location.hash.slice(1)).get('room').trim().toUpperCase();
    const valid = /^[A-Z2-9]{16}$/.test(code);
    if (session) {
      if (!valid || session.code === code || !confirm([
        'Close the current room for both players and open the new invite?',
        'দুজনের জন্য বর্তমান রুমটি বন্ধ করে নতুন ইনভাইট খুলবে?',
        'Закрыть текущую комнату для обоих игроков и открыть новое приглашение?'
      ][lang])) {
        clearInvite();
        return;
      }
      leave(true);
    }
    draft.mode = 2;
    draft.action = 1;
    id('pass').value = '';
    id('code').value = valid ? code : '';
    setup();
    if (!valid) id('notice').textContent = msg(6);
    if (window.matchMedia?.('(max-width:720px)').matches) {
      id('online').scrollIntoView({block:'center'});
    }
  }
  function init(){
    id('leave').onclick=()=>leave(true);
    id('copy').onclick=async()=>{
      if(session?.me!=='host'||session.data?.guest)return;
      const link=location.href.split('#')[0]+'#room='+session.code;
      try{await navigator.clipboard.writeText(link);id('copy').textContent=msg(7)}
      catch{prompt(msg(4),link)}
    };
    window.addEventListener('hashchange', readInvite);
    window.addEventListener('pageshow', event => {
      if (event.persisted || location.hash.startsWith('#room=')) readInvite();
    });
    readInvite();
  }
  function presence(index, label) {
    const s = session;
    if (!s?.data?.guest || index === 2) return;
    const role = index === game.side ? 'host' : 'guest';
    const connected = s.online && !!s.data.online?.[role];
    const status = msg(connected ? 2 : 3);
    label.className = connected ? 'present' : 'away';
    label.title = label.ariaLabel = label.textContent + ' · ' + status;
  }
  return {init,enter,presence,setupPanel,play,next:()=>send('next',true),busy:()=>pending};
})();
