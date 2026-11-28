/* ---------- change tracking & storage ---------- */
let dirty=new Set(),saveT=null,db=null,uid=null,saving=false,saveBlocked=false;
function changed(ch){if(ch){const g=S.glyphs[ch];if(g)g.v=(g.v||0)+1;dirty.add('g:'+ch)}else{dirty.add('meta');if(document.activeElement!==ed)syncEd()}
  if(S.example&&ch){S.example=false;dirty.add('meta')}
  S.t=Date.now();GC=null;relayout();draw();renderInsp();schedule()}
function schedule(){clearTimeout(saveT);saveT=setTimeout(flush,900);setStatus('Ändert…')}
const gid=ch=>'g_'+ch.codePointAt(0).toString(16).padStart(4,'0');
function serial(){const g={};for(const [k,v] of Object.entries(S.glyphs))g[k]={...(v.px?{px:v.px}:{}),c:v.c,k:v.k||[],l:v.l||0,r:v.r||0,...(v.u&&v.u.length?{u:v.u.map(({id,dx,dy})=>({id,dx,dy}))}:{}),...(v.lk?{lk:v.lk}:{}),...(v.rk?{rk:v.rk}:{})};
  return {px:S.px||null,mx:S.mx||{},gen:S.gen||null,name:S.name,spacing:S.spacing,strength:S.strength,kern:S.kern,gkern:S.gkern||{},groups:S.groups||{},parts:S.parts||{},text:S.text,example:!!S.example,t:S.t,names:S.names||{},fea:S.fea||'',feaAuto:S.feaAuto!==false,ps:S.ps||[],fmt:S.fmt||{},mono:S.mono||0,spaceW:S.spaceW||0,sets:S.sets||[],csets:S.csets||[],ctx:S.ctx||{},glyphs:g}}
async function flush(){
  let okLocal=!saveBlocked;if(okLocal)try{localStorage.setItem(LOCAL_KEY,JSON.stringify(serial()))}catch(e){okLocal=false}
  if(!okLocal){setStatus('Speichern im Browser fehlgeschlagen (Speicher voll?). Bitte „Projekt sichern (.json)“ unter Schrift & Export nutzen.');if(!db){dirty.clear();return}}
  else if(!db){setStatus('Auf diesem Gerät gespeichert');dirty.clear();return}
  if(saving){schedule();return}saving=true;const keys=[...dirty];dirty.clear();
  try{for(const k of keys){
      if(k==='meta')await db.doc(`data/users/${uid}/meta`).set({name:S.name,spacing:S.spacing,strength:S.strength,kern:JSON.stringify(S.kern),gkern:JSON.stringify(S.gkern||{}),groups:JSON.stringify(S.groups||{}),parts:JSON.stringify(S.parts||{}),text:S.text,example:!!S.example,t:S.t,names:JSON.stringify(S.names||{}),fea:S.fea||'',feaAuto:S.feaAuto!==false,ps:JSON.stringify(S.ps||[]),fmt:JSON.stringify(S.fmt||{}),mono:S.mono||0,spaceW:S.spaceW||0,sets:JSON.stringify(S.sets||[]),csets:JSON.stringify(S.csets||[]),ctx:JSON.stringify(S.ctx||{})});
      else{const ch=k.slice(2),g=S.glyphs[ch];await db.doc(`data/users/${uid}/${gid(ch)}`).set({ch,c:JSON.stringify(g?g.c:[]),k:JSON.stringify(g?g.k||[]:[]),u:JSON.stringify(g&&g.u?g.u.map(({id,dx,dy})=>({id,dx,dy})):[]),l:g?g.l||0:0,r:g?g.r||0:0,lk:g&&g.lk||'',rk:g&&g.rk||'',t:S.t})}}
    setStatus('In deinem Konto gespeichert')}
  catch(e){for(const k of keys)dirty.add(k);setStatus('Speichern fehlgeschlagen, nur lokal');}
  saving=false}
function flushNow(){if(dirty.size){clearTimeout(saveT);flush()}}
addEventListener('pagehide',flushNow);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushNow()});
function setStatus(t){const el=document.getElementById('status');el.textContent=t;el.title=tr(t)}
/* Project files and stored data are untrusted: coerce every field to the type the app expects, so a damaged
   or hostile project can neither break the editor nor put markup into the inspector. */
const toNum=(x,d=0)=>{const n=+x;return typeof x!=='object'&&Number.isFinite(n)?n:d},toStr=(x,d='')=>typeof x==='string'?x:d,
  toObj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},toArr=x=>Array.isArray(x)?x:[],
  numMap=x=>Object.fromEntries(Object.entries(toObj(x)).filter(([,v])=>v!=null).map(([k,v])=>[k,toNum(v)])),
  objMap=(x,f)=>Object.fromEntries(Object.entries(toObj(x)).filter(([,v])=>v&&typeof v==='object').map(([k,v])=>[k,f(v)]));
const cPt=q=>Array.isArray(q)?[toNum(q[0]),toNum(q[1])]:null;   // Bézier handle [x,y] or none
const cContours=x=>toArr(x).filter(c=>c&&Array.isArray(c.p)).map(c=>({...c,z:!!c.z,p:c.p.filter(q=>q&&typeof q==='object').map(q=>({...q,x:toNum(q.x),y:toNum(q.y),s:!!q.s,i:cPt(q.i),o:cPt(q.o)}))}));
const cStrokes=x=>toArr(x).filter(st=>st&&Array.isArray(st.p)).map(st=>({...st,n:toStr(st.n,'pointed'),p:st.p.map(v=>toNum(v)),s:toNum(st.s,20),...('o' in st?{o:toNum(st.o)}:{}),...('q' in st?{q:toNum(st.q)}:{})}));
function fromSerial(o){
  if(!o||typeof o!=='object'||!o.glyphs||typeof o.glyphs!=='object'||Array.isArray(o.glyphs))throw new Error('keine Glyphwerk-Datei');
  const g={};for(const [k,v] of Object.entries(o.glyphs))if(v&&typeof v==='object')g[k]={px:v.px&&typeof v.px==='object'?v.px:null,c:cContours(v.c),k:cStrokes(v.k),
    u:toArr(v.u).filter(u=>u&&typeof u.id==='string').map(u=>({...u,dx:toNum(u.dx),dy:toNum(u.dy)})),l:toNum(v.l),r:toNum(v.r),lk:toStr(v.lk),rk:toStr(v.rk),v:1};
  return {px:o.px&&typeof o.px==='object'?o.px:null,mx:numMap(o.mx),gen:o.gen&&typeof o.gen==='object'?{...o.gen}:null,name:toStr(o.name)||'Meine Schrift',
    spacing:toNum(o.spacing)||60,strength:toNum(o.strength,50),kern:numMap(o.kern),gkern:numMap(o.gkern),groups:objMap(o.groups,v=>({...(v.l!=null?{l:toStr(v.l)}:{}),...(v.r!=null?{r:toStr(v.r)}:{})})),
    parts:objMap(o.parts,v=>({...v,name:toStr(v.name),c:cContours(v.c),k:cStrokes(v.k)})),glyphs:g,text:toStr(o.text)||'HOT AVO nono',example:!!o.example,t:toNum(o.t),
    names:Object.fromEntries(Object.entries(toObj(o.names)).filter(([,v])=>typeof v==='string')),fea:toStr(o.fea),feaAuto:o.feaAuto!==false,
    ps:toArr(o.ps).map(p=>{p=toObj(p);return {...p,...('k' in p?{k:toNum(p.k,1)}:{}),...('tr' in p?{tr:toNum(p.tr)}:{}),...('al' in p?{al:toStr(p.al,'l')}:{})}}),
    fmt:(f=>({...f,...('w' in f?{w:toNum(f.w,9000)}:{}),...('lh' in f?{lh:toNum(f.lh,1.3)}:{})}))(toObj(o.fmt)),mono:toNum(o.mono),spaceW:toNum(o.spaceW),
    sets:toArr(o.sets).filter(x=>typeof x==='string'),csets:toArr(o.csets).filter(x=>x&&typeof x==='object').map(x=>({n:toStr(x.n),c:toStr(x.c),on:x.on!==false})),
    ctx:objMap(o.ctx,v=>({...(v.n!=null?{n:toStr(v.n)}:{}),...(v.p!=null?{p:toStr(v.p)}:{})}))}}
/* A stored project that does not load is kept under glyphwerk.corrupt before anything can overwrite it.
   If even that copy fails, local saving stays off so the damaged data is not replaced. */
let localBad=false;
function loadLocal(){let s=null;try{s=localStorage.getItem(LOCAL_KEY)}catch(e){return null}if(!s)return null;
  try{return fromSerial(JSON.parse(s))}catch(e){localBad=true;try{localStorage.setItem('glyphwerk.corrupt',s)}catch(e2){saveBlocked=true}return null}}
async function initStore(){
  if(!window.claude||!window.claude.use){setStatus(S.example?'Beispiel, nur auf diesem Gerät':'Auf diesem Gerät gespeichert');return}
  try{const [u,d]=await Promise.all([claude.use('user'),claude.use('db')]);
    if(!u||!d){setStatus('Nur auf diesem Gerät');return}
    const id=await u.id();if(!id){setStatus('Nur auf diesem Gerät');return}
    const snapq=await d.collection(`data/users/${id}`).get();db=d;uid=id;
    let meta=null;const gl={};
    const J=(x,d)=>{try{return JSON.parse(x)}catch(e){return d}};
    for(const doc of snapq.docs){const v=doc.data();if(!v)continue;if(doc.id==='meta')meta=v;else if(v.ch)gl[v.ch]={c:J(v.c||'[]',[]),k:J(v.k||'[]',[]),u:J(v.u||'[]',[]),l:v.l,r:v.r,lk:v.lk,rk:v.rk}}
    if(meta&&(meta.t||0)>=(S.t||0)){
      S=fromSerial({...meta,glyphs:gl,...Object.fromEntries(['kern','gkern','groups','parts','names','ps','fmt','sets','csets','ctx'].map(k=>[k,J(meta[k]||'null',null)]))});
      MC.clear();active=Math.min(active,[...S.text].length-1);syncUI();relayout();fit();renderInsp();setStatus('In deinem Konto gespeichert')}
    else if(!S.example){dirty.add('meta');for(const ch of Object.keys(S.glyphs))dirty.add('g:'+ch);flush()}
    else setStatus('Beispiel, wird beim ersten Strich gespeichert')}
  catch(e){setStatus('Nur auf diesem Gerät')}}

