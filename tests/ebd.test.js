import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLesson,lessonReport,filterReport,aggregateReport,personReport,validDay,normalizedName} from '../src/utils/ebd.js';
const sample={classeId:1,data:'2026-01-04',tema:'Lição',matriculadosIds:[10,11],presentesIds:[10],visitantes:'2',biblias:'3',oferta:'10,50',classeNome:'Adultos',nomes:{10:'Aluno A',11:'Aluno B'}};
test('validates real dates and normalizes class names',()=>{
  assert.equal(validDay('2026-02-30'),false);
  assert.equal(validDay('2024-02-29'),true);
  assert.equal(normalizedName('  CrianÇas   II '),'criancas ii');
});
test('lesson snapshot only stores enrolled records and exact monetary input',()=>{
  const a=makeLesson(sample);
  assert.equal(a.oferta,10.5);assert.deepEqual(a.matriculadosIds,[10,11]);
  assert.deepEqual(a.presentesIds,[10]);assert.equal(a.visitantes,2);
});
test('blocks duplicates, outsiders, negative amounts, fractional counts/dates',()=>{
  [
    {matriculadosIds:[10,10]}, {presentesIds:[99]}, {presentesIds:[10,10]},
    {oferta:-1}, {oferta:'12.3456'}, {visitantes:'1.5'}, {biblias:-1},
    {data:'2026-02-30'}, {data:'2999-01-01'}, {classeId:0}
  ].forEach(change=>assert.throws(()=>makeLesson({...sample,...change})));
});
test('legacy remains distinct, missing values are not zero or invented',()=>{
  const rows=lessonReport([{id:1,...makeLesson(sample)}],[{id:1,classe:'Adultos',data:'2026-01-04',presentes:'9'}]);
  assert.equal(rows.length,2);
  const legacy=rows.find(r=>r.source==='legado');
  assert.equal(legacy.visitantes,null);assert.equal(legacy.matriculados,null);
  assert.equal(legacy.oferta,null);assert.equal(legacy.presentes,9);
  const totals=aggregateReport(rows);
  assert.equal(totals.nominalPresent,1);assert.equal(totals.rate,50);
  assert.equal(totals.legacyPresent,9);assert.equal(totals.legacyIncomplete,1);
});
test('filters individual class ID and legacy label independently, inclusive dates',()=>{
  const rows=lessonReport([{id:1,...makeLesson(sample)}],[{id:1,classe:'Adultos',data:'2026-01-04',presentes:'9'}]);
  assert.equal(filterReport(rows,{classKey:'new:1',from:'2026-01-04',to:'2026-01-04'}).length,1);
  assert.equal(filterReport(rows,{source:'legado',classKey:'old:Adultos'}).length,1);
  assert.equal(filterReport(rows,{from:'2026-01-05'}).length,0);
});
test('attendance denominator uses actual roster snapshot, visitors never counted as students',()=>{
  const a={id:1,...makeLesson(sample)}, b={id:2,...makeLesson({...sample,data:'2026-01-11',matriculadosIds:[10,12],presentesIds:[10,12],nomes:{10:'Aluno A',12:'Aluno C'}})};
  const rows=lessonReport([a,b],[]);
  const stats=personReport([a,b],[],rows);
  assert.equal(stats.find(r=>r.id===10).aulas,2);
  assert.equal(stats.find(r=>r.id===11).aulas,1);
  assert.equal(stats.find(r=>r.id===11).frequencia,0);
  assert.equal(stats.find(r=>r.id===12).frequencia,100);
  assert.equal(aggregateReport(rows).rate,75);
});
