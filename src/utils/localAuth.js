export const AUTH_KEY='gestao-igreja-gate-v2';
const ITER=310000;
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from((s.match(/../g)||[]).map(x=>parseInt(x,16)));
async function hash(password,salt) {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador não disponibiliza criptografia neste contexto. Use a versão atual do Chrome, Edge ou Firefox.');
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITER},k,256));
}
export async function makeVerifier(password){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  return {v:2,salt:hex(salt),hash:await hash(password,salt)};
}
export async function verifyPassword(password,rec){
  if(rec?.v!==2||!/^([0-9a-f]{32})$/.test(rec.salt)||!/^([0-9a-f]{64})$/.test(rec.hash)) return false;
  const actual=await hash(password,unhex(rec.salt));
  let diff=0; for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^rec.hash.charCodeAt(i);
  return diff===0;
}
export const MIN_LOCAL_PASSWORD=12;
export function readVerifier(){
  const saved=localStorage.getItem(AUTH_KEY);
  if(!saved)return null;
  try{return JSON.parse(saved);}catch{return {};}
}
/** Troca a senha local; exige a atual. Os dados e os backups já feitos não mudam. */
export async function changePassword(current,next,confirmation){
  if(!await verifyPassword(current,readVerifier()))throw new Error('A senha atual não confere.');
  if(next.length<MIN_LOCAL_PASSWORD||!next.trim())throw new Error('A senha nova precisa ter pelo menos 12 caracteres.');
  if(next!==confirmation)throw new Error('A confirmação não é igual à senha nova.');
  if(next===current)throw new Error('A senha nova é igual à atual.');
  localStorage.setItem(AUTH_KEY,JSON.stringify(await makeVerifier(next)));
}
