/** Pure EBD domain functions. Dates are local calendar days (YYYY-MM-DD). */
import { moneyInput } from './treasury.js';
import { localDay, normalizedName, isIsoDate } from './text.js';
export { localDay, normalizedName };
export const validDay = isIsoDate;
function nonNegative(value, integer = false, label = 'Valor') {
  const raw = String(value ?? '').trim().replace(',', '.');
  const n = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 999999999 || (integer && !Number.isInteger(n))) throw new Error(label + ' inválido.');
  if (!integer && Math.abs(n*100-Math.round(n*100)) > 0.00001) throw new Error(label + ': use até duas casas decimais.');
  return integer ? n : Math.round(n*100)/100;
}
export function makeLesson({classeId, data, tema, matriculadosIds, presentesIds, visitantes, biblias, oferta, classeNome, nomes}) {
  if (!Number.isSafeInteger(classeId) || classeId <= 0) throw new Error('Selecione uma classe válida.');
  if (!validDay(data) || data > localDay()) throw new Error('Informe uma data de aula válida, até hoje.');
  for (const ids of [matriculadosIds, presentesIds]) {
    if (!Array.isArray(ids) || !ids.every(id => Number.isSafeInteger(id) && id>0)) throw new Error('Lista de alunos inválida.');
    if (new Set(ids).size !== ids.length) throw new Error('Lista de alunos com duplicidade.');
  }
  if (!presentesIds.every(id => matriculadosIds.includes(id))) throw new Error('Presente não incluído na matrícula desta aula.');
  return {classeId, data, tema: String(tema ?? '').trim(), classeNome: String(classeNome ?? ''), nomes: Object.fromEntries(matriculadosIds.map(id=>[id,String(nomes?.[id]??'')])), matriculadosIds:[...matriculadosIds], presentesIds:[...presentesIds], visitantes:nonNegative(visitantes,true,'Número de visitantes'), biblias:nonNegative(biblias,true,'Número de Bíblias'), oferta:offering(oferta)};
}
function offering(value) {
  const n = moneyInput(String(value ?? '').trim()||'0', true);
  if (n === null) throw new Error('Oferta inválida: use um valor como 1.234,56, sem sinal negativo.');
  return n/100;
}
function knownNonnegative(value, integer = false) {
  if(value === null || value === undefined || String(value).trim()==='') return null;
  try {return nonNegative(value,integer);} catch {return null;}
}
export function lessonReport(aulas=[], legacy=[], classes=[]) {
  const lookup = new Map(classes.map(c => [c.id,c.nome]));
  return [
    ...aulas.map(a=>{
      const matriculados = new Set(a.matriculadosIds ?? []);
      const presentes = new Set((a.presentesIds ?? []).filter(id=>matriculados.has(id)));
      const visitantes=knownNonnegative(a.visitantes,true);
      return { source:'nominal',id:a.id,classeId:a.classeId,classe:a.classeNome||lookup.get(a.classeId)||'Classe não localizada',data:a.data,tema:a.tema||'',matriculados:matriculados.size,presentes:presentes.size,visitantes,biblias:knownNonnegative(a.biblias,true),oferta:knownNonnegative(a.oferta)};
    }),
    ...legacy.map(a => ({
      source:'legado',id:a.id,classe:a.classe||'Sem classe',data:a.data||'',tema:a.tema||'',
      matriculados:knownNonnegative(a.matriculados,true),
      presentes:knownNonnegative(a.presentes,true),
      visitantes:null,biblias:knownNonnegative(a.biblias,true),oferta:knownNonnegative(a.oferta)
    }))
  ].sort((a,b)=>String(b.data).localeCompare(String(a.data))||String(a.classe).localeCompare(String(b.classe),'pt-BR'));
}
export function filterReport(rows,{source='all',classKey='',from='',to=''}={}) {
  return rows.filter(row => (source==='all'||row.source===source)
    && (!classKey || classKey === (row.source==='nominal'?'new:'+row.classeId:'old:'+row.classe))
    && (!from || row.data >= from) && (!to||row.data <= to));
}
export function aggregateReport(rows) {
  // No combined headcount, because historical aggregate may include visitors, and may overlap with nominal records.
  const nominal = rows.filter(r => r.source==='nominal');
  const legacy = rows.filter(r => r.source==='legado');
  const sum = (items,key) => items.reduce((acc,r)=>acc+(r[key]??0),0);
  const nominalEnrolled = sum(nominal,'matriculados');
  const nominalPresent = sum(nominal,'presentes');
  return {
    lessons:nominal.length, legacyLessons:legacy.length, nominalEnrolled,nominalPresent,
    rate:nominalEnrolled ? nominalPresent/nominalEnrolled*100:null,
    visitors:sum(nominal,'visitantes'), offerings:Math.round(sum(nominal,'oferta')*100)/100,
    legacyPresent:sum(legacy,'presentes'), legacyOfferings:Math.round(sum(legacy,'oferta')*100)/100,
    legacyIncomplete:legacy.filter(r=> r.presentes===null||r.oferta===null||!validDay(r.data)).length
  };
}
export function personReport(aulas, alunos, selectedRows) {
  const selected = new Set(selectedRows.filter(r=>r.source==='nominal').map(r=>r.id));
  const lookup = new Map(alunos.map(a=>[a.id,a.nome]));
  const result=new Map();
  for (const lesson of aulas) {
    if (!selected.has(lesson.id)) continue;
    const present=new Set(lesson.presentesIds??[]);
    for (const id of new Set(lesson.matriculadosIds??[])) {
      const key=lesson.classeId+':'+id;
      const row=result.get(key)||{id,classe:lesson.classeNome||'',nome:lookup.get(id)||lesson.nomes?.[id]||'Aluno #' + id,aulas:0,presencas:0};
      row.aulas++;
      if (present.has(id)) row.presencas++;
      result.set(key,row);
    }
  }
  return [...result.values()].map(r=>({...r,ausencias:r.aulas-r.presencas,frequencia:r.presencas/r.aulas*100})).sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt-BR'));
}
