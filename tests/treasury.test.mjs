import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, direction, summarize, makeBudget, plannedCents, budgetComparison, validateEntry, isDate } from '../src/utils/treasury.js';
const records = [
  {id:1,data:'2025-01-01',tipo:'Entrada (Dízimo)',categoria:'Dízimos',valor:'100.10'},
  {id:2,data:'2025-01-07',tipo:'Saída (Pagamento)',categoria:'Aluguel',valor:'40,20'},
  {id:3,data:'2025-02-28',tipo:'Entrada (Oferta)',categoria:'Ofertas',valor:0.01},
  {id:4,data:'2026-01-15',tipo:'Receita',categoria:'Dízimos',valor:110},
  {id:5,data:'2026-02-01',tipo:'Despesa',categoria:'Nova',valor:1.50},
  {id:6,data:'2025-03-13',tipo:'Desconhecido',categoria:'x',valor:100},
  {id:7,data:'2025-02-30',tipo:'Receita',categoria:'x',valor:100},
];
test('parse centavos e datas sem coerção insegura',()=>{
  assert.equal(cents('0,01'),1);assert.equal(cents('1.10'),110);assert.equal(cents('1.000'),null);assert.equal(cents('-10'),null);
  assert.equal(cents('0'),null);assert.equal(cents('0',true),0);assert.equal(cents('1e3'),null);
  assert.equal(isDate('2024-02-29'),true);assert.equal(isDate('2025-02-29'),false);
});
test('naturezas históricas',()=>{
  assert.equal(direction('Saída (Manutenção)'),'despesa');assert.equal(direction('Entrada (Oferta)'),'receita');assert.equal(direction('x'),null);
});
test('relatório exclui inválidos e soma valores de períodos em centavos',()=>{
  const r=summarize(records,{from:'2025-01-01',to:'2025-12-31'});
  assert.equal(r.income,10011);assert.equal(r.expense,4020);assert.equal(r.net,5991);assert.equal(r.invalid.length,2);
  assert.equal(r.months[0].saldo,5990);assert.equal(r.months[1].saldo,1);assert.equal(r.monthsRecorded,2);
  assert.equal(summarize(records,{kind:'receita',cat:'Dízimos'}).income,21010);
});
test('orçamento não extrapola período incompleto, premissas e comparação anual',()=>{
  const b=makeBudget(records,2025);assert.equal(b.ano,2026);assert.equal(b.baseMonths,2);assert.equal(b.rows.length,3);
  const diz=b.rows.find(x=>x.name==='Dízimos');diz.growth='10';diz.adjustment='-0.11';
  assert.equal(plannedCents(diz),11000);
  const c=budgetComparison(b,records);
  assert.equal(c.rows.find(x=>x.name==='Dízimos').variance,0);assert.equal(c.rows.find(x=>x.name==='Nova').unplanned,true);
  assert.equal(c.plannedIncome,11001);assert.equal(c.plannedExpense,4020);assert.equal(c.report.net,10850);
  assert.throws(()=>plannedCents({...diz,growth:'-101'}));
  assert.throws(()=>plannedCents({...diz,adjustment:'-1000000'}));
  b.rows.push({...diz});assert.throws(()=>budgetComparison(b,records));
});
test('validação de lançamento preserva tipos e valor exato',()=>{
  assert.equal(validateEntry({data:'2026-03-01',tipo:'Entrada (Oferta)',valor:'1,50',categoria:' Ofertas '}).valor,'1.50');
  assert.throws(()=>validateEntry({data:'2026-03-01',tipo:'Outro',valor:'1.5',categoria:'Ofertas'}));
});
