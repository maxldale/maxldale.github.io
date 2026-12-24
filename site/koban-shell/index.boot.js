(()=>{const SLUG="index",BASE="/koban-shell",VER="67cb0e81",MEM_LEN=204,LAYOUT="9c60410d",SPEC={"slug":"index","title":"Maxl Dale","subtitle":"Writing, systems, and research by Maxl Dale.","default_theme":"basalt","footer":"© 2026 aThousandCarets, LLC. · maxldale.com","status_messages":["Welcome to maxldale.com — compiled by Koban.","Long-form memoirs and essays.","Systems architecture and applied research notes."],"themes":[{"id":"basalt","label":"Warm Basalt","scheme":"dark"},{"id":"oled","label":"Black Label OLED","scheme":"dark"},{"id":"linen","label":"Sunlit Linen","scheme":"light"}],"nodes":[{"actions":[{"action":"cycle_theme","kind":"button","label":"Theme"},{"action":"open_dialog","kind":"button","label":"?","val":"about-dialog"}],"kind":"header"},{"children":[{"children":[{"action":"set_mode","kind":"segmented","label":"View","options":[{"active":true,"label":"Home","value":0},{"active":false,"label":"Memoirs","value":1},{"active":false,"label":"Research","value":2}],"wasm_read":"get_mode"},{"action":"toggle_modal","kind":"button","label":"Toggle Modal"}],"kind":"toolbar"},{"children":[{"kind":"stat","label":"Active View","value":"0","wasm_read":"get_mode"},{"kind":"stat","label":"Modal State","value":"0","wasm_read":"get_modal"}],"kind":"hud"},{"kind":"status_bar","text":"Welcome to maxldale.com — compiled by Koban."}],"kind":"panel","label":"Maxl Dale shell"},{"id":"about-dialog","kind":"dialog","lines":["Writing, systems, and research by Maxl Dale.","Pure-WASM Koban shell compiled with zero runtime dependencies."],"title":"Maxl Dale"},{"kind":"footer","links":[{"sep":false,"text":"© 2026 "},{"href":"https://athousandcarets.com","label":"aThousandCarets, LLC."},{"href":"https://athousandcarets.com/legal/privacy/","label":"Privacy Notice"},{"href":"https://athousandcarets.com/legal/terms/","label":"Terms"},{"href":"/status/","label":"Status"}]}]};
const CAPS={storage:{get(k){try{return localStorage.getItem("kbn_index_"+k);}catch{return null;}},set(k,v){try{localStorage.setItem("kbn_index_"+k,String(v));}catch{void 0;}},del(k){try{localStorage.removeItem("kbn_index_"+k);}catch{void 0;}}},clock:{utcDateKey(){const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getUTCFullYear()+'-'+p(d.getUTCMonth()+1)+'-'+p(d.getUTCDate());},epochMs:()=>Date.now(),after:(ms,fn)=>setTimeout(fn,ms),raf:(fn)=>requestAnimationFrame(fn),reducedMotion:()=>matchMedia('(prefers-reduced-motion:reduce)').matches},clipboard:{copy(t){return navigator.clipboard?navigator.clipboard.writeText(String(t)).then(()=>true).catch(()=>false):Promise.resolve(false);}}};
function readPrefs(){if(!CAPS.storage)return{};try{const r=CAPS.storage.get('prefs_v1');return r?JSON.parse(r)||{}:{};}catch{return{};}}
function writePrefs(p){if(!CAPS.storage)return;try{const c=readPrefs();Object.assign(c,p||{});CAPS.storage.set('prefs_v1',JSON.stringify(c));}catch{void 0;}}
function slotKey(W){
  const m=W&&typeof W.get_mode==='function'?W.get_mode():0;
  const s=W&&typeof W.get_size==='function'?W.get_size():0;
  const pr=W&&typeof W.is_practice==='function'&&W.is_practice();
  return'slot_'+LAYOUT+'_m'+m+'_s'+s+(pr?'':'_d'+Math.floor(Date.now()/86400000));
}
function b64Enc(u8){let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode(...u8.subarray(i,i+0x8000));return btoa(s);}
function b64Dec(str){const b=atob(str),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
function saveSlot(W){
  if(!CAPS.storage||!W||!W.memory||!MEM_LEN)return;
  try{
    const u=new Uint8Array(W.memory.buffer,0,MEM_LEN);
    CAPS.storage.set(slotKey(W),b64Enc(u));
    const p={};
    if(typeof W.get_mode==='function')p.mode=W.get_mode();
    if(typeof W.get_size==='function')p.size=W.get_size();
    writePrefs(p);
    if(typeof W.get_best_streak==='function')CAPS.storage.set('best',W.get_best_streak());
  }catch{void 0;}
}
function loadSlot(W){
  if(!CAPS.storage||!W||!W.memory||!MEM_LEN)return false;
  try{
    const raw=CAPS.storage.get(slotKey(W));if(!raw)return false;
    const u=b64Dec(raw);if(u.length!==MEM_LEN)return false;
    new Uint8Array(W.memory.buffer,0,MEM_LEN).set(u);
    return true;
  }catch{return false;}
}
function restorePrefsAndSlot(W){
  if(!W)return;
  const p=readPrefs();
  if(typeof p.mode==='number'&&typeof W.set_mode==='function')W.set_mode(p.mode);
  if(typeof p.size==='number'&&typeof W.set_size==='function')W.set_size(p.size);
  loadSlot(W);
}
function bindLifecycleSave(W){
  window.addEventListener('pagehide',()=>saveSlot(W));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveSlot(W);});
}
const KINDS=['fog','fog_reachable','start_beacon','path','start_path','finish','void','hindsight_path','hindsight_solid'];
const GLYPHS=['','•','▲','·','▲','★','×','∘',''];
const STATUS_MSG=['Tap Start ▲ to begin.','Path uncovered — keep exploring adjacent fog.','Void hit — wall marked!','Blocked — choose a cell adjacent to revealed path.','Path complete!'];
function sync(W,root){
  if(!W)return;
  const mem=new Uint8Array(W.memory.buffer);
  root.querySelectorAll('[data-kbn-grid]').forEach(g=>{
    const N=W.get_size?W.get_size():Number(g.dataset.size||5),tot=N*N;
    if(g.childElementCount!==tot){
      g.textContent='';g.style.setProperty('--grid-size',String(N));g.dataset.size=String(N);
      for(let i=0;i<tot;i++){const c=el('button','kbn-cell','');c.type='button';c.setAttribute('role','gridcell');c.dataset.idx=String(i);g.appendChild(c);}
    }
    const kp=W.cell_kind_ptr?W.cell_kind_ptr():-1,wp=W.cell_walls_ptr?W.cell_walls_ptr():-1;
    const cells=g.children;
    for(let i=0;i<tot;i++){
      const c=cells[i],kv=kp>=0?mem[kp+i]:0,wv=wp>=0?mem[wp+i]:0,kn=KINDS[kv]||'fog',gl=GLYPHS[kv]||'';
      if(c.textContent!==gl)c.textContent=gl;
      if(c.dataset.cellKind!==kn)c.dataset.cellKind=kn;
      c.dataset.wallTop=(wv&32)?'finish':(wv&1)?'wall':'';
      c.dataset.wallRight=(wv&2)?'wall':'';
      c.dataset.wallBottom=(wv&16)?'start':(wv&4)?'wall':'';
      c.dataset.wallLeft=(wv&8)?'wall':'';
      const r=Math.floor(i/N)+1,col=(i%N)+1;
      c.setAttribute('aria-label','Row '+r+', Col '+col+': '+kn.replace('_',' '));
    }
  });
  root.querySelectorAll('[data-kbn-rot]').forEach(g=>{const f=g.dataset.kbnRot;if(typeof W[f]==='function')g.setAttribute('transform','rotate('+W[f]()+' 80 80)');});
  root.querySelectorAll('[data-kbn-slots]').forEach(s=>{if(!W.get_word_len||!W.word_slots_ptr)return;const len=W.get_word_len(),ptr=W.word_slots_ptr(),nxt=W.get_next_idx?W.get_next_idx():0;
    if(s.childElementCount!==len){s.textContent='';for(let i=0;i<len;i++)s.appendChild(el('span','kbn-slot','?'));}
    for(let i=0;i<len;i++){const ch=mem[ptr+i],tx=ch?String.fromCharCode(ch):'?',sp=s.children[i];if(sp.textContent!==tx)sp.textContent=tx;sp.dataset.active=i===nxt&&!(W.is_won&&W.is_won())?'true':'false';}});
  root.querySelectorAll('[data-kbn-alpha]').forEach(a=>{const lo=W.get_low_char?W.get_low_char():65,hi=W.get_high_char?W.get_high_char():90,wn=W.is_won?W.is_won():0;
    a.querySelectorAll('button[data-kbn-val]').forEach(b=>{const c=Number(b.dataset.kbnVal);b.disabled=!!wn||c<lo||c>hi;});});
  root.querySelectorAll('[data-kbn-clues]').forEach(cl=>{if(!W.get_history_len||!W.hist_letter_ptr||!W.hist_dir_ptr)return;
    const hl=W.get_history_len(),lp=W.hist_letter_ptr(),dp=W.hist_dir_ptr();if(cl.childElementCount===hl)return;cl.textContent='';
    for(let i=0;i<hl;i++){cl.appendChild(el('span','kbn-badge',String.fromCharCode(mem[lp+i])+' '+(['←','→','✦'][mem[dp+i]]||'')));}});
  root.querySelectorAll('[data-kbn-read]').forEach(n=>{const f=n.dataset.kbnRead;if(f==='get_range'&&W.get_low_char&&W.get_high_char){n.textContent='['+String.fromCharCode(W.get_low_char())+' .. '+String.fromCharCode(W.get_high_char())+']';}else if(typeof W[f]==='function')n.textContent=String(W[f]());});
  root.querySelectorAll('[data-kbn-show]').forEach(n=>{const f=n.dataset.kbnShow;if(typeof W[f]==='function')n.hidden=!W[f]();});
  root.querySelectorAll('[data-kbn-seg-read]').forEach(g=>{const f=g.dataset.kbnSegRead;if(typeof W[f]!=='function')return;
    const cur=W[f]();g.querySelectorAll('button[data-kbn-val]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.kbnVal)===cur?'true':'false'));});
  if(typeof W.get_status_code==='function'){const sc=W.get_status_code(),msgs=(SPEC.status_messages&&SPEC.status_messages.length)?SPEC.status_messages:STATUS_MSG,tx=msgs[sc]||'';
    root.querySelectorAll('[data-kbn-status]').forEach(s=>{if(s.textContent!==tx)s.textContent=tx;});}
}
function runSweep(W,root){
  if(!W||typeof W.set_hindsight_row!=='function'||typeof W.get_size!=='function')return;
  const N=W.get_size();
  if(CAPS.clock&&CAPS.clock.reducedMotion()){W.set_hindsight_row(N);sync(W,root);return;}
  if(!CAPS.clock){W.set_hindsight_row(N);sync(W,root);return;}
  for(let r=1;r<=N;r++){CAPS.clock.after(r*Math.floor(4500/N),()=>{W.set_hindsight_row(r);sync(W,root);});}
}
const el=(t,c,tx)=>{const n=document.createElement(t);if(c)n.className=c;if(tx!==undefined&&tx!==null)n.textContent=String(tx);return n;};
const svgEl=(t,a)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',t);if(a)for(const[k,v]of Object.entries(a))if(v!==undefined&&v!==null)n.setAttribute(k,String(v));return n;};
const THEMES=(SPEC.themes||[]).map(t=>t.id);
function applyTheme(id){const v=THEMES.includes(id)?id:(THEMES[0]||'basalt');document.documentElement.dataset.theme=v;const t=(SPEC.themes||[]).find(x=>x.id===v);if(t)document.documentElement.style.colorScheme=t.scheme||'dark';if(CAPS.storage)CAPS.storage.set('theme',v);writePrefs({theme:v});}
function cycleTheme(){if(!THEMES.length)return;const c=document.documentElement.dataset.theme||THEMES[0];applyTheme(THEMES[(THEMES.indexOf(c)+1)%THEMES.length]);}
function mkLink(l){
  if(l&&l.href&&/^(https?:\/\/|\/)/.test(l.href)){const a=el('a','kbn-link',l.label||l.href);a.href=l.href;if(/^https?:\/\//.test(l.href)){a.target='_blank';a.rel='noopener noreferrer';}return a;}
  if(l&&l.dialog){const b=el('button','kbn-link-btn',l.label||'');b.type='button';b.dataset.kbnAction='open_dialog';b.dataset.kbnVal=l.dialog;return b;}
  return el('span','',l&&(l.text||l.label)||'');
}
function mountNode(nd){
  const k=nd.kind||'box';let out;
  if(k==='header'){out=el('header','kbn-hero');const l=el('div','');l.append(el('h1','',SPEC.title||''),SPEC.subtitle?el('p','kbn-sub',SPEC.subtitle):el('span','',''));
    const r=el('div','kbn-row');for(const c of(nd.actions||[]))r.appendChild(mountNode(c));out.append(l,r);}
  else if(k==='panel'){out=el('section','kbn-panel');if(nd.label)out.setAttribute('aria-label',nd.label);for(const c of(nd.children||[]))out.appendChild(mountNode(c));}
  else if(k==='toolbar'||k==='row'||k==='hud'){out=el('div',k==='hud'?'kbn-hud':k==='toolbar'?'kbn-toolbar':'kbn-row');for(const c of(nd.children||[]))out.appendChild(mountNode(c));}
  else if(k==='segmented'){out=el('div','kbn-seg');out.setAttribute('role','group');if(nd.label)out.setAttribute('aria-label',nd.label);if(nd.wasm_read)out.dataset.kbnSegRead=nd.wasm_read;
    for(const o of(nd.options||[])){const b=el('button','kbn-btn',o.label);b.type='button';b.dataset.kbnAction=nd.action||'';b.dataset.kbnVal=String(o.value);b.setAttribute('aria-pressed',o.active?'true':'false');out.appendChild(b);}}
  else if(k==='stat'){out=el('div','kbn-stat');const st=el('strong','',nd.value||'0'),sp=el('span','',nd.label||'');if(nd.wasm_read)st.dataset.kbnRead=nd.wasm_read;out.append(st,sp);}
  else if(k==='button'){out=el('button','kbn-btn'+(nd.primary?' primary':''),nd.label||'');out.type='button';if(nd.action)out.dataset.kbnAction=nd.action;if(nd.val!==undefined)out.dataset.kbnVal=String(nd.val);}
  else if(k==='grid'){out=el('div','kbn-grid');out.setAttribute('role','grid');out.tabIndex=0;out.dataset.kbnGrid=nd.id||'grid';out.dataset.kbnClick=nd.click_action||'reveal_cell';const sz=Number(nd.size||5);out.style.setProperty('--grid-size',String(sz));}
  else if(k==='svg'){out=svgEl('svg',{viewBox:nd.viewBox||'0 0 120 120',width:nd.width||'120',height:nd.height||'120',role:'img','aria-label':nd.label||'graphic'});}
  else if(k==='compass_svg'){out=svgEl('svg',{class:'kbn-compass',viewBox:'0 0 160 160',width:'160',height:'160',role:'img','aria-label':'Compass bearing dial'});
    out.append(svgEl('circle',{cx:'80',cy:'80',r:'70',fill:'none',stroke:'var(--rule)','stroke-width':'4'}));
    const ndl=svgEl('g',{transform:'rotate(0 80 80)'});ndl.dataset.kbnRot=nd.wasm_read||'get_bearing_deg';
    ndl.append(svgEl('line',{x1:'80',y1:'80',x2:'80',y2:'20',stroke:'var(--accent)','stroke-width':'5','stroke-linecap':'round'}),svgEl('line',{x1:'80',y1:'80',x2:'80',y2:'132',stroke:'var(--muted)','stroke-width':'3','stroke-linecap':'round'}),svgEl('circle',{cx:'80',cy:'80',r:'6',fill:'var(--accent)'}));out.appendChild(ndl);}
  else if(k==='word_slots'){out=el('div','kbn-slots');out.dataset.kbnSlots='1';out.setAttribute('aria-label','Word slots');}
  else if(k==='clue_log'){out=el('div','kbn-chips');out.dataset.kbnClues='1';out.setAttribute('aria-label','Guess clues');}
  else if(k==='alpha_keys'){out=el('div','kbn-alpha');out.dataset.kbnAlpha='1';out.setAttribute('role','group');out.setAttribute('aria-label','Alphabet keyboard');
    for(let c=65;c<=90;c++){const b=el('button','kbn-key',String.fromCharCode(c));b.type='button';b.dataset.kbnAction='guess_letter';b.dataset.kbnVal=String(c);out.appendChild(b);}}
  else if(k==='reading_gutter'){out=el('div','kbn-gutter');for(const c of(nd.children||[]))out.appendChild(mountNode(c));}
  else if(k==='status_bar'){out=el('p','kbn-status-bar',nd.text||'');out.setAttribute('role','status');out.setAttribute('aria-live','polite');out.dataset.kbnStatus='1';}
  else if(k==='disclosure'){out=el('details','');out.append(el('summary','',nd.summary||'More'));for(const c of(nd.children||[]))out.appendChild(mountNode(c));}
  else if(k==='dialog'){out=el('dialog','kbn-dialog');if(nd.id)out.id=nd.id;if(nd.title)out.appendChild(el('h2','',nd.title));for(const ln of(nd.lines||[]))out.appendChild(el('p','',ln));
    if(nd.status_url){out.dataset.kbnStatusUrl=nd.status_url;const sb=el('pre','kbn-status-bar','Loading status...');sb.dataset.kbnStatusBody='1';out.appendChild(sb);}
    if(Array.isArray(nd.links)&&nd.links.length){const dl=el('div','kbn-dialog-links');for(const l of nd.links)dl.appendChild(mkLink(l));out.appendChild(dl);}
    const cb=el('button','kbn-btn','Close');cb.type='button';cb.dataset.kbnAction='close_dialog';out.appendChild(cb);}
  else if(k==='footer'){out=el('footer','kbn-footer');if(Array.isArray(nd.links)&&nd.links.length){nd.links.forEach((it,idx)=>{if(idx>0&&it.sep!==false&&nd.links[idx-1].sep!==false)out.appendChild(document.createTextNode(' · '));out.appendChild(mkLink(it));});}else out.textContent=SPEC.footer||nd.text||'';}
  else{out=el('p','',nd.text||'');}
  if(nd.show_when)out.dataset.kbnShow=nd.show_when;
  return out;
}
async function boot(){
  const p0=readPrefs();if(CAPS.storage)applyTheme(p0.theme||CAPS.storage.get('theme')||SPEC.default_theme);else applyTheme(SPEC.default_theme);
  if(CAPS.pwa)CAPS.pwa.register();
  let W=null;try{const r=await fetch(BASE+'/'+SLUG+'.wasm?v='+VER,{cache:'no-store'});if(r.ok){const i=await WebAssembly.instantiate(await r.arrayBuffer(),{});W=i.instance.exports;}}catch{W=null;}
  const root=document.getElementById('app-root');if(!root)return;
  const frag=document.createDocumentFragment();
  for(const nd of(SPEC.nodes||[]))frag.appendChild(mountNode(nd));
  root.replaceChildren(frag);
  if(W&&typeof W.init_app==='function'){const best=Number((CAPS.storage&&CAPS.storage.get('best'))||0);W.init_app(Math.floor(Date.now()/86400000),best);restorePrefsAndSlot(W);bindLifecycleSave(W);}
  sync(W,root);
  document.addEventListener('click',(e)=>{
    const cell=e.target.closest&&e.target.closest('.kbn-cell');
    if(cell&&W){const g=cell.closest('[data-kbn-grid]'),fn=g&&g.dataset.kbnClick;if(fn&&typeof W[fn]==='function'){
      const wasWon=W.is_won?W.is_won():0;W[fn](Number(cell.dataset.idx||0));
      saveSlot(W);
      sync(W,root);if(!wasWon&&W.is_won&&W.is_won())runSweep(W,root);}return;}
    const b=e.target.closest&&e.target.closest('[data-kbn-action]');if(!b)return;
    const act=b.dataset.kbnAction;
    if(act==='cycle_theme')cycleTheme();
    else if(act==='open_dialog'){const d=document.getElementById(b.dataset.kbnVal||'');if(d&&d.showModal){d.showModal();const su=d.dataset.kbnStatusUrl,sb=d.querySelector('[data-kbn-status-body]');
      if(su&&sb&&CAPS.http){CAPS.http.getJson(su).then(j=>{sb.textContent=j&&typeof j==='object'?['status: '+(j.status||j.state||'ok'),j.version?'version: '+j.version:'',j.updated_at?'updated: '+j.updated_at:''].filter(Boolean).join('\n')||JSON.stringify(j,null,2):String(j);}).catch(()=>{sb.textContent='Status unavailable offline.';});}}}
    else if(act==='close_dialog'){const d=b.closest('dialog');if(d&&d.close)d.close();}
    else if(act==='start_replay')runSweep(W,root);
    else if(act==='copy_share'&&W&&CAPS.clipboard){const txt=(SPEC.title||SLUG)+' ['+(W.get_size?W.get_size():5)+'×'+(W.get_size?W.get_size():5)+'] '+(W.get_moves?W.get_moves():0)+'/'+(W.get_par?W.get_par():0)+' Streak:'+(W.get_streak?W.get_streak():0);
      CAPS.clipboard.copy(txt).then(ok=>{root.querySelectorAll('[data-kbn-status]').forEach(s=>s.textContent=ok?'Share card copied!':txt);});}
    else if(W&&typeof W[act]==='function'){
      if(act==='guess_letter'&&CAPS.audio)CAPS.audio.tone(520,35,0.03);
      if(act==='set_mode'||act==='set_size'){saveSlot(W);W[act](Number(b.dataset.kbnVal||0));if(!loadSlot(W))saveSlot(W);}
      else{W[act](Number(b.dataset.kbnVal||0));saveSlot(W);}
      sync(W,root);
    }
  });
  document.addEventListener('keydown',(e)=>{
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[a-zA-Z]$/.test(e.key)&&W&&typeof W.guess_letter==='function'&&root.querySelector('[data-kbn-alpha]')){
      const tg=(e.target&&e.target.tagName||'').toLowerCase();if(tg!=='input'&&tg!=='textarea'&&!e.target.closest('dialog')){
        if(CAPS.audio)CAPS.audio.tone(520,35,0.03);W.guess_letter(e.key.toUpperCase().charCodeAt(0));saveSlot(W);sync(W,root);return;}}
    const g=e.target.closest&&e.target.closest('[data-kbn-grid]');if(!g)return;
    const N=Number(g.dataset.size||5),cur=Number(e.target.dataset&&e.target.dataset.idx!==undefined?e.target.dataset.idx:0);
    const mv={ArrowUp:-N,w:-N,W:-N,ArrowDown:N,s:N,S:N,ArrowLeft:-1,a:-1,A:-1,ArrowRight:1,d:1,D:1}[e.key];
    let nxt=null;if(mv!==undefined){const r=Math.floor(cur/N),c=cur%N;if(mv===-N&&r>0)nxt=cur-N;else if(mv===N&&r+1<N)nxt=cur+N;else if(mv===-1&&c>0)nxt=cur-1;else if(mv===1&&c+1<N)nxt=cur+1;}
    else if(e.key==='Home')nxt=Math.floor(cur/N)*N;else if(e.key==='End')nxt=Math.floor(cur/N)*N+(N-1);
    if(nxt!==null&&g.children[nxt]){e.preventDefault();g.children[nxt].focus();}});
}
boot();
})();
