/** Funções puras de texto e data usadas em todos os módulos. */
export function normalizedName(value) {
  return String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
}
export const byName = (a,b) => String(a?.nome??'').localeCompare(String(b?.nome??''),'pt-BR');

/** Remove caracteres de controle que corrompem DOCX e XLSX (mantém tabulação e quebras de linha). */
export function cleanText(value) {
  // eslint-disable-next-line no-control-regex
  return String(value ?? '').replace(/\r\n?/g,'\n').replace(/[\u000b\u000c\u2028\u2029]/g,'\n').replace(/[\u0000-\u0008\u000e-\u001f\ufffe\uffff]/g,'')
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, pair => pair.length===2 ? pair : '');
}
export function safeFilename(value, fallback='arquivo') {
  const text = cleanText(value).replace(/[\\/:*?"<>|\n\t]+/g,'-').replace(/\s+/g,' ').replace(/^[.\s-]+|[.\s-]+$/g,'').slice(0,120);
  return text || fallback;
}
export function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0,10) === value;
}
export const dateLabel = value => isIsoDate(value) ? value.split('-').reverse().join('/') : String(value||'');
export const localDay = (d = new Date()) => [String(d.getFullYear()).padStart(4,'0'), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
export const localStamp = (d = new Date()) => localDay(d)+'-'+[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,'0')).join('');

/** "10/05/1980", "1.2.99", "1980-05-10" → "1980-05-10"; dia/mês/ano, como no Brasil. Null se não reconhecer. */
export function parseBrDate(value, today = new Date()) {
  const s = String(value ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  const br = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s.*)?$/);
  let y,m,d;
  if (iso) [,y,m,d]=iso; else if (br) [,d,m,y]=br; else return null;
  if (y.length===2) { const century=Math.floor(today.getFullYear()/100)*100; const n=century+Number(y); y=String(n>today.getFullYear()?n-100:n); }
  const out=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
  return isIsoDate(out) ? out : null;
}
