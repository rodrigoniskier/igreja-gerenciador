// Abre o HTML portátil de verdade em jsdom, com IndexedDB simulado. Testa comportamento, não aparência.
import fs from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
import FDBFactory from 'fake-indexeddb/lib/FDBFactory';
import * as F from 'fake-indexeddb';
import {performance} from 'node:perf_hooks';
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nodeBlob=globalThis.Blob, nodeFile=globalThis.File;
export function newStore(){return {idb:new FDBFactory(),ls:{}};}
export async function boot(html,store=newStore(),opt={}){
  let src=fs.readFileSync(html,'utf8');
  const m=src.match(/<script type="module"[^>]*>([\s\S]*?)<\/script>/);
  const js=m[1];
  const shell=src.replace(m[0],()=>'');
  const errors=[],http=[],dialogs=[],downloads=[];
  const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errors.push(e.message);});vc.on('error',(...a)=>errors.push(a.map(String).join(' ').slice(0,500)));
  const dom=new JSDOM(shell,{url:opt.url||'https://local.test/app.html',pretendToBeVisual:true,virtualConsole:vc,runScripts:undefined});
  const w=dom.window;
  // jsdom não oferece localStorage em file://, mas os navegadores oferecem: usa um equivalente em memória.
  const memory=new Map();const storage={getItem:k=>memory.has(k)?memory.get(k):null,setItem:(k,v)=>{memory.set(k,String(v));},removeItem:k=>{memory.delete(k);}};
  Object.defineProperty(w,'localStorage',{value:storage,configurable:true});
  for(const [k,v] of Object.entries(store.ls))w.localStorage.setItem(k,v);
  const g=globalThis;
  const names=['document','navigator','location','history','localStorage','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLIFrameElement','Element','Node','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver','getComputedStyle','DOMParser','PopStateEvent','HashChangeEvent','requestAnimationFrame','cancelAnimationFrame','HTMLFormElement','DocumentFragment','Text','SVGElement','HTMLAnchorElement'];
  for(const n of names)Object.defineProperty(g,n,{value:n==='getComputedStyle'||n.includes('AnimationFrame')?w[n].bind(w):w[n],configurable:true,writable:true});
  Object.defineProperty(g,'window',{value:g,configurable:true,writable:true});
  Object.defineProperty(g,'self',{value:g,configurable:true,writable:true});
  g.addEventListener=w.addEventListener.bind(w);g.removeEventListener=w.removeEventListener.bind(w);g.dispatchEvent=w.dispatchEvent.bind(w);
  delete g.BroadcastChannel; // o do Node não aceita os eventos do jsdom; só serve entre abas
  g.scrollTo=()=>{};g.print=()=>{dialogs.push(['print']);w.dispatchEvent(new w.Event('beforeprint'));opt.onPrint?.(w);w.dispatchEvent(new w.Event('afterprint'));};
  g.alert=t=>{dialogs.push(['alert',String(t)]);};
  g.confirm=t=>{dialogs.push(['confirm',String(t)]);return opt.confirm?opt.confirm(t):true;};
  g.prompt=t=>{dialogs.push(['prompt',String(t)]);return opt.prompt?opt.prompt(t):'';};
  g.fetch=(...a)=>{http.push(String(a[0]));return Promise.reject(Error('offline'));};
  for(const k of ['IDBKeyRange','IDBDatabase','IDBTransaction','IDBRequest','IDBObjectStore','IDBIndex','IDBCursor','IDBOpenDBRequest','IDBVersionChangeEvent','IDBCursorWithValue'])g[k]=F[k];
  g.indexedDB=store.idb;
  g.URL.createObjectURL=b=>{const u='blob:x'+downloads.length+'-'+Math.random();(boot.blobs??=new Map()).set(u,b);return u;};
  g.URL.revokeObjectURL=()=>{};
  // captura de download por âncora
  w.HTMLAnchorElement.prototype.click=function(){this.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));};
  w.document.addEventListener('click',e=>{const a=e.target.closest?.('a');if(a?.download!==undefined&&boot.blobs?.has(a.href)){downloads.push({name:a.getAttribute('download'),blob:boot.blobs.get(a.href)});e.preventDefault();}},true);
  const origDisp=w.HTMLAnchorElement.prototype.dispatchEvent;
  w.HTMLAnchorElement.prototype.dispatchEvent=function(e){if(!this.isConnected&&boot.blobs?.has(this.href)){downloads.push({name:this.getAttribute('download'),blob:boot.blobs.get(this.href)});return true;}return origDisp.call(this,e);};
  const uncaught=e=>{errors.push('UNCAUGHT '+(e?.stack||e));};
  process.removeAllListeners('uncaughtException');process.removeAllListeners('unhandledRejection');
  process.on('uncaughtException',uncaught);process.on('unhandledRejection',uncaught);
  g.reportError=uncaught;
  const t0=performance.now();
  const file=`/tmp/gi-bundle-${process.pid}-${boot.n=(boot.n||0)+1}.mjs`;fs.writeFileSync(file,js);
  await import('file://'+file);fs.unlinkSync(file);
  const evalMs=performance.now()-t0;
  const d=w.document;
  const norm=s=>(s||'').replace(/\s+/g,' ').trim();
  const app={w,d,errors,http,dialogs,downloads,store,evalMs,js,
    text:()=>norm(d.getElementById('root').textContent),
    async until(fn,ms=8000,what=''){const t=Date.now();for(;;){let r;try{r=fn();}catch{}if(r)return r;if(Date.now()-t>ms)throw Error('timeout '+what+' '+fn+' :: '+app.text().slice(0,300));await sleep(10);}},
    btn(name,root=d){return [...root.querySelectorAll('button')].find(b=>norm(b.textContent)===name||b.getAttribute('aria-label')===name||b.title===name);},
    link(name){return [...d.querySelectorAll('nav a, a')].find(a=>norm(a.textContent)===name);},
    click(el){if(!el)throw Error('elemento ausente');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));},
    field(label,root=d){for(const l of root.querySelectorAll('label')){const t=norm([...l.childNodes].filter(n=>n.nodeType===3||n.tagName==='SPAN').map(n=>n.textContent).join(''))||norm(l.textContent);if(t===label||norm(l.textContent)===label){return l.htmlFor?d.getElementById(l.htmlFor):l.querySelector('input,select,textarea')||l.parentElement.querySelector('input,select,textarea');}}return root.querySelector(`[aria-label="${label}"]`)||root.querySelector(`[placeholder="${label}"]`);},
    set(el,v){if(!el)throw Error('campo ausente');const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));},
    files(el,list){Object.defineProperty(el,'files',{value:list,configurable:true});const p=Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value');Object.defineProperty(el,'value',{get:()=>'',set(){},configurable:true});el.dispatchEvent(new w.Event('change',{bubbles:true}));},
    submit(form){const ok=form.checkValidity();if(ok)form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));return ok;},
    async table(name){return new Promise((res,rej)=>{const r=store.idb.open('IgrejaGestaoDB');r.onsuccess=()=>{const db=r.result;const q=db.transaction(name).objectStore(name).getAll();q.onsuccess=()=>{db.close();res(q.result);};q.onerror=()=>rej(q.error);};r.onerror=()=>rej(r.error);});},
    async put(name,rows){return new Promise((res,rej)=>{const r=store.idb.open('IgrejaGestaoDB');r.onsuccess=()=>{const db=r.result;const tx=db.transaction(name,'readwrite');for(const x of rows)tx.objectStore(name).put(x);tx.oncomplete=()=>{db.close();res();};tx.onerror=()=>rej(tx.error);};});},
    close(){store.ls=Object.fromEntries(memory);w.document.getElementById('root').remove();}
  };
  return app;
}
export const PASS='Ficticia-apenas-2026';
export async function login(a,first){
  if(first){await a.until(()=>a.field('Confirme a senha'));a.set(a.field('Senha local'),PASS);a.set(a.field('Confirme a senha'),PASS);await sleep(20);a.submit(a.d.querySelector('form'));
    await a.until(()=>a.field('Nome da igreja'),20000);a.set(a.field('Nome da igreja'),'Comunidade fictícia');a.set(a.field('E-mail Google para backup'),'teste@example.org');await sleep(20);a.submit(a.d.querySelector('form'));}
  else{await a.until(()=>a.field('Senha local'));a.set(a.field('Senha local'),PASS);await sleep(20);a.submit(a.d.querySelector('form'));}
  await a.until(()=>a.link('Tesouraria'),20000);
}
export async function go(a,name){
  const link=[...a.d.querySelectorAll('nav[aria-label="Menu principal"] a')].find(x=>x.textContent.trim()===name);
  if(!link)throw Error('menu sem '+name);
  a.click(link);await a.until(()=>link.classList.contains('active')&&a.d.querySelector('.main-content h2')&&!/Carregando/.test(a.d.querySelector('.main-content').textContent),20000,'abrir '+name);await sleep(30);
}
