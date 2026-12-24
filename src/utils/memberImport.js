import * as XLSX from 'xlsx';
import { cleanText, normalizedName, parseBrDate } from './text.js';
/** Leitura de planilhas de membros (XLSX, XLS, CSV), sem interface nem banco. */
export const MAX_IMPORT_ROWS = 10000;
const key = v => normalizedName(v).replace(/[^a-z0-9]+/g,' ').trim();
const ALIASES = {
  nome: k => ['nome','nome completo','nome do membro','membro','nome membro'].includes(k),
  nascimento: k => /\bnascimento\b|\bnasc\b|\baniversario\b/.test(k),
  telefone: k => /\b(telefone|celular|whatsapp|fone)\b/.test(k),
  endereco: k => /\bendereco\b/.test(k),
  cargo: k => /\b(cargo|funcao|oficio)\b/.test(k),
};
const isDateFormat = z => /[dmy]/i.test(String(z||'').replace(/"[^"]*"|\\.|\[[^\]]*\]/g,''));

/** CSV do Excel brasileiro costuma vir em Windows-1252; os demais em UTF-8. */
export function decodeCsv(bytes) {
  try { return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
function openSheet(buffer) {
  const bytes = new Uint8Array(buffer);
  const isZip = bytes[0]===0x50 && bytes[1]===0x4b, isXls = bytes[0]===0xd0 && bytes[1]===0xcf;
  // raw: não deixa a biblioteca adivinhar datas (mês/dia dos EUA) nem apagar o zero inicial de telefones.
  const book = isZip||isXls ? XLSX.read(bytes,{type:'array',cellNF:true}) : XLSX.read(decodeCsv(bytes),{type:'string',raw:true});
  if (!book.SheetNames.length) throw new Error('Não há planilhas no arquivo.');
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.['!ref']) throw new Error('A planilha está vazia.');
  return {sheet, date1904:Boolean(book.Workbook?.WBProps?.date1904)};
}
function serialToIso(serial, date1904) {
  if (!(serial>0) || serial>2958465) return null;
  return new Date(Date.UTC(1899,11,30)+(Math.floor(serial)+(date1904?1462:0))*86400000).toISOString().slice(0,10);
}
function matchColumns(headers, fields) {
  const taken=new Map();
  const free=i=>![...taken.values()].includes(i);
  for (const f of fields) {
    const i=headers.findIndex((h,i)=>h && free(i) && (h===key(f.label)||h===key(f.name)));
    if (i>=0) taken.set(f.name,i);
  }
  for (const f of fields) {
    if (taken.has(f.name) || !ALIASES[f.name]) continue;
    const i=headers.findIndex((h,i)=>h && free(i) && ALIASES[f.name](h));
    if (i>=0) taken.set(f.name,i);
  }
  return taken;
}
export function parseMembers(buffer, allFields, existing=[]) {
  const {sheet,date1904} = openSheet(buffer);
  const fields = allFields.filter(f=>!['id','__proto__','prototype','constructor'].includes(f.name));
  const range = XLSX.utils.decode_range(sheet['!ref']);
  const at = (r,c)=>sheet[XLSX.utils.encode_cell({r,c})];
  const text = c => c===undefined||c.v===undefined||c.v===null||c.t==='e' ? '' : c.t==='n'&&isDateFormat(c.z) ? String(c.w??c.v) : String(c.v);
  // O cabeçalho pode vir depois de um título; procura nas primeiras linhas a que tem a coluna de nome.
  let headerRow=-1, columns, headers;
  for (let r=range.s.r; r<=Math.min(range.e.r,range.s.r+14) && headerRow<0; r++) {
    headers=[];
    for (let c=range.s.c;c<=range.e.c;c++) headers[c]=key(text(at(r,c)));
    columns=matchColumns(headers,fields);
    if (columns.has('nome')) headerRow=r;
  }
  if (headerRow<0) throw new Error('Não encontrei a coluna de nome. Use um cabeçalho como "Nome completo".');
  if (range.e.r-headerRow>MAX_IMPORT_ROWS*2) throw new Error('Planilha acima de 10.000 linhas.');
  const used=new Set(columns.values());
  const ignored=headers.map((h,c)=>h&&h!=='id'&&!used.has(c)?cleanText(text(at(headerRow,c))).trim():'').filter(Boolean);
  const identity=m=>normalizedName(m.nome);
  const known=new Map();
  for (const m of existing) { const k=identity(m); if(k) known.set(k,[...(known.get(k)||[]),m.nascimento||'']); }
  const members=[], badDates=[]; let unnamed=0, duplicates=0;
  for (let r=headerRow+1;r<=range.e.r;r++) {
    const out={}; let filled=false;
    for (const f of fields) {
      if (!columns.has(f.name)) continue;
      const c=at(r,columns.get(f.name));
      let value=cleanText(text(c)).trim();
      if (value) filled=true;
      if (f.type==='date' && value) {
        const iso=c.t==='n' ? serialToIso(c.v,date1904) : parseBrDate(value);
        if (!iso) badDates.push({row:r+1,value});
        value=iso||'';
      } else if (f.type==='select' && value) {
        value=(f.options||[]).find(o=>normalizedName(o)===normalizedName(value))||value;
      } else if (f.type==='number' && value && c.t!=='n') {
        const n=value.includes(',')?value.replace(/\./g,'').replace(',','.'):value;
        value=Number.isFinite(Number(n))?n:'';
      }
      out[f.name]=value.slice(0,3000);
    }
    if (!out.nome) { if(filled) unnamed++; continue; }
    if (!out.cargo && fields.some(f=>f.name==='cargo')) out.cargo='Membro';
    // Mesmo nome e mesma data (ou data ausente em um dos lados) é a mesma pessoa; homônimos com datas diferentes entram.
    const k=identity(out), births=known.get(k), birth=out.nascimento||'';
    if (births && births.some(b=>!b||!birth||b===birth)) { duplicates++; continue; }
    known.set(k,[...(births||[]),birth]);
    members.push(out);
    if (members.length>MAX_IMPORT_ROWS) throw new Error('Planilha acima de 10.000 linhas.');
  }
  return {members, ignored, badDates, unnamed, duplicates};
}
export function importSummary({members,ignored,badDates,unnamed,duplicates}) {
  const lines=[`Importar ${members.length} ${members.length===1?'membro':'membros'}?`];
  if (duplicates) lines.push(`${duplicates} já ${duplicates===1?'existe':'existem'} no cadastro ou se ${duplicates===1?'repete':'repetem'} no arquivo e não ${duplicates===1?'será importado':'serão importados'}.`);
  if (unnamed) lines.push(`${unnamed} ${unnamed===1?'linha sem nome será ignorada':'linhas sem nome serão ignoradas'}.`);
  if (badDates.length) lines.push(`${badDates.length} ${badDates.length===1?'data não reconhecida ficará':'datas não reconhecidas ficarão'} em branco (linhas ${badDates.slice(0,8).map(b=>b.row).join(', ')}${badDates.length>8?'…':''}).`);
  if (ignored.length) lines.push(`Colunas que não serão importadas: ${ignored.slice(0,12).join(', ')}. Para trazê-las, cancele e crie antes um campo com o mesmo nome.`);
  return lines.join('\n\n');
}
