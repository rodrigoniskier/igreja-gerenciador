import * as XLSX from 'xlsx';
import { saveAs } from './download.js';
import { cleanText, isIsoDate, safeFilename } from './text.js';
/** Exportação Excel única para todos os módulos. Textos nunca viram fórmula; datas saem como datas de verdade. */
export const XLSX_CELL_LIMIT = 32767;
const CUT = ' […texto cortado: limite do Excel]';
const EPOCH = Date.UTC(1899,11,30);

function cell(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  const text = cleanText(typeof value === 'object' ? JSON.stringify(value) : value);
  // Antes de 01/03/1900 o calendário do Excel é irregular; nesse caso a data fica como texto.
  if (isIsoDate(text) && text >= '1900-03-01') return {t:'n', v:(Date.parse(text+'T00:00:00Z')-EPOCH)/86400000, z:'dd/mm/yyyy'};
  return text.length > XLSX_CELL_LIMIT ? text.slice(0, XLSX_CELL_LIMIT-CUT.length)+CUT : text;
}
export function buildWorkbook(sheets) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of sheets) {
    const sheet = XLSX.utils.aoa_to_sheet(rows.map(row => row.map(cell)));
    const columns = Math.max(0, ...rows.slice(0,200).map(r=>r.length));
    sheet['!cols'] = Array.from({length:columns},(_,i)=>({wch:Math.min(50,Math.max(10,...rows.slice(0,200).map(r=>isIsoDate(r[i])?11:String(r[i]??'').length+2)))}));
    XLSX.utils.book_append_sheet(book, sheet, cleanText(name).replace(/[[\]:*?/\\\n]/g,' ').slice(0,31) || 'Dados');
  }
  return book;
}
export function saveSheets(name, sheets) {
  const data = XLSX.write(buildWorkbook(sheets), {bookType:'xlsx', type:'array', compression:true});
  saveAs(new Blob([data], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), safeFilename(name)+'.xlsx');
}
/** Linhas com os nomes dos campos do formulário; campos antigos que saíram do formulário também são exportados. */
export function recordRows(records, fields, {withId=true, extras=true}={}) {
  const known = new Set(['id', ...fields.map(f=>f.name)]);
  const extra = extras ? [...new Set(records.flatMap(r=>Object.keys(r)))].filter(k=>!known.has(k)) : [];
  return [
    [...(withId?['ID']:[]), ...fields.map(f=>f.label), ...extra],
    ...records.map(r=>[...(withId?[r.id]:[]), ...fields.map(f=>r[f.name]), ...extra.map(k=>r[k])]),
  ];
}
