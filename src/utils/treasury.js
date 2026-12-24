// Tesouraria: valores monetários internos sempre em centavos inteiros.
import { normalizedName } from './text.js';
export const DIRECTIONS = { receita: 'Receita', despesa: 'Despesa' };
export const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
export const CATEGORY_FALLBACK = 'Sem categoria';
const MAX_CENTS = 999_999_999_999;

export function direction(tipo) {
  const t = String(tipo ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (/^(entrada|receita)(\s|\(|$)/.test(t)) return 'receita';
  if (/^(saida|despesa)(\s|\(|$)/.test(t)) return 'despesa';
  return null;
}

export function cents(value, allowZero = false) {
  const s = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [integer, decimal=''] = s.split('.');
  const n = Number(integer) * 100 + Number(decimal.padEnd(2,'0'));
  return Number.isSafeInteger(n) && n <= MAX_CENTS && (allowZero ? n >= 0 : n > 0) ? n : null;
}

/** Valor digitado por uma pessoa, no costume brasileiro: "1.234,56", "R$ 1.500", "12,5" ou "12.50". */
export function moneyInput(value, allowZero = false) {
  let s = String(value ?? '').replace(/^\s*R\$/i,'').replace(/[\s\u00a0]/g,'');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g,'');
  return cents(s, allowZero);
}
/** Mostra um valor gravado ("1234.50") como as pessoas escrevem ("1234,50"); o que é inválido aparece como está. */
export function moneyField(value) {
  const n = cents(value, true);
  return n === null ? String(value ?? '') : (n/100).toFixed(2).replace('.',',');
}

export function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === value;
}
export function money(value) { return new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' }).format(value / 100); }
export function currencyInput(value) { return (value / 100).toFixed(2); }
export function category(value) { return String(value ?? '').trim().replace(/\s+/g,' ') || CATEGORY_FALLBACK; }
/** "Energia", "energia" e "ENERGIA " são a mesma categoria. */
export function categoryKey(value) { return normalizedName(category(value)); }
export function groupKey(kind, name) { return JSON.stringify([kind, categoryKey(name)]); }
/** Lista única de categorias, com a grafia mais usada de cada uma. */
export function categoryNames(records) {
  const all = new Map();
  for (const r of records) {
    const name = category(r.categoria), key = categoryKey(name);
    const seen = all.get(key) ?? new Map();
    seen.set(name,(seen.get(name)??0)+1); all.set(key,seen);
  }
  return [...all.values()].map(mostUsed).sort((a,b)=>a.localeCompare(b,'pt-BR'));
}
const mostUsed = seen => [...seen].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'))[0][0];
/** Ao lançar, reaproveita a grafia que já existe. */
export function matchCategory(name, names) { return names.find(n=>categoryKey(n)===categoryKey(name)) ?? category(name); }

export function validateEntry(data) {
  if (!isDate(data.data)) throw Error('Informe uma data válida.');
  if (!direction(data.tipo)) throw Error('Selecione uma natureza: receita ou despesa.');
  const value = moneyInput(data.valor);
  if (value === null) throw Error('Informe um valor maior que zero, com até duas casas decimais. Exemplo: 1.234,56');
  if (!String(data.categoria ?? '').trim()) throw Error('Informe a categoria.');
  return {...data, tipo:String(data.tipo).trim(), data:data.data, valor:currencyInput(value),
    categoria:String(data.categoria).trim(), descricao:String(data.descricao ?? '').trim()};
}

export function summarize(records, filter={}) {
  const months = MONTHS.map((name,i)=>({ name, number:i+1, receita:0, despesa:0, saldo:0 }));
  const groups = new Map();
  const periods = new Map();
  const catKey = filter.cat ? categoryKey(filter.cat) : '';
  const included = [], invalid = [];
  let income=0, expense=0;
  for (const rec of records) {
    const d = isDate(rec.data);
    const kind = direction(rec.tipo);
    const name = category(rec.categoria);
    if (filter.kind && filter.kind !== kind) continue;
    if (catKey && catKey !== categoryKey(name)) continue;
    if (d && ((filter.from && rec.data < filter.from) || (filter.to && rec.data > filter.to))) continue;
    const value = cents(rec.valor);
    if (!d || !kind || value === null) {
      invalid.push(rec);
      continue;
    }
    included.push(rec);
    if(kind==='receita') income += value;
    else expense += value;
    const key = groupKey(kind,name);
    const group = groups.get(key) ?? { key, kind, name, cents:0, count:0, spellings:new Map(), byName:new Map() };
    group.cents += value; group.count++; groups.set(key,group);
    group.spellings.set(name,(group.spellings.get(name)??0)+1);
    group.byName.set(name,(group.byName.get(name)??0)+value);
    const month = months[Number(rec.data.slice(5,7))-1];
    month[kind] += value; month.saldo=month.receita-month.despesa;
    const ym = rec.data.slice(0,7);
    const period = periods.get(ym) ?? { receita:0, despesa:0 };
    period[kind] += value; periods.set(ym,period);
  }
  for (const g of groups.values()) { g.name = mostUsed(g.spellings); delete g.spellings; }
  return { included, invalid, income, expense, net:income-expense, months, timeline:timeline(periods,months),
    groups:[...groups.values()].sort((a,b)=>a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name,'pt-BR')),
    monthsRecorded: new Set(included.map(r=>r.data.slice(0,7))).size };
}

/** Um ano só: os 12 meses. Vários anos: cada mês com o seu ano, sem misturar janeiros diferentes. */
function timeline(periods, months) {
  const keys = [...periods.keys()].sort();
  if (new Set(keys.map(k=>k.slice(0,4))).size < 2) return months;
  return keys.map(k=>{
    const p = periods.get(k);
    return { name:`${MONTHS[Number(k.slice(5))-1]}/${k.slice(0,4)}`, number:k, receita:p.receita, despesa:p.despesa, saldo:p.receita-p.despesa };
  });
}

export function annualReport(records, year) {
  return summarize(records,{from:year+'-01-01',to:year+'-12-31'});
}

export function makeBudget(records, baseYear, scenario='referencia') {
  if (!Number.isInteger(baseYear) || baseYear < 1900 || baseYear >= 9999) throw Error('Ano-base inválido.');
  const report = annualReport(records,baseYear);
  return {
    id: `${baseYear + 1}-${scenario}`, ano:baseYear+1, baseYear, scenario, createdAt:new Date().toISOString(),
    baseMonths:report.monthsRecorded, baseRecords:report.included.length, baseInvalid:report.invalid.length,
    note:'', rows:report.groups.map(g=>({ kind:g.kind, name:g.name, historical:g.cents, growth:'0', adjustment:'0.00', assumption:'' }))
  };
}

export function plannedCents(row) {
  if (!Object.hasOwn(DIRECTIONS,row.kind) || !String(row.name ?? '').trim()) throw Error('Natureza e categoria obrigatórias.');
  if (!Number.isSafeInteger(row.historical) || row.historical < 0) throw Error('Valor histórico inválido.');
  const growthText = String(row.growth ?? '').trim().replace(',','.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(growthText)) throw Error('Variação percentual inválida.');
  const rate = Number(growthText);
  if (!Number.isFinite(rate) || rate < -100 || rate > 10000) throw Error('Variação percentual deve estar entre -100% e 10.000%.');
  const input = String(row.adjustment ?? '').trim();
  const adj = moneyInput(input.replace(/^-/,'')||'0',true);
  if (adj === null) throw Error('Ajuste monetário inválido.');
  // Conta em inteiros: ponto flutuante errava 1 centavo em alguns percentuais.
  const factor = BigInt(10000 + Math.round(rate*100));
  const result = Number((BigInt(row.historical)*factor + 5000n)/10000n) + (input.startsWith('-')?-adj:adj);
  if (!Number.isSafeInteger(result) || result < 0 || result > MAX_CENTS) throw Error('Valor planejado fora do intervalo permitido.');
  return result;
}

export function budgetComparison(budget, realized) {
  const report = annualReport(realized,budget.ano);
  const exact = row => JSON.stringify([row.kind, category(row.name)]);
  // Orçamentos salvos na 2.0 podem ter "Energia" e "energia" em linhas separadas; cada uma recebe o que é seu.
  const rowsByKey = new Map(), names = new Set();
  for (const row of budget.rows) {
    if (names.has(exact(row))) throw Error('Há categoria repetida para a mesma natureza.');
    names.add(exact(row));
    const key = groupKey(row.kind,row.name);
    rowsByKey.set(key,[...(rowsByKey.get(key)??[]),row]);
  }
  const actuals = new Map();
  const unplanned = [];
  for (const g of report.groups) {
    const targets = rowsByKey.get(g.key);
    if (!targets) { unplanned.push(g); continue; }
    for (const [name,value] of g.byName) {
      const row = targets.find(r=>category(r.name)===name) ?? targets[0];
      actuals.set(row,(actuals.get(row)??0)+value);
    }
  }
  let plannedIncome=0, plannedExpense=0;
  const rows = budget.rows.map(row=>{
    const planned=plannedCents(row), actual=actuals.get(row)??0;
    if(row.kind==='receita') plannedIncome+=planned; else plannedExpense+=planned;
    return {...row,key:exact(row),planned,actual,variance:actual-planned,unplanned:false };
  });
  for(const g of unplanned) rows.push({kind:g.kind,name:g.name,key:g.key+'*',historical:0,planned:0,actual:g.cents,variance:g.cents,unplanned:true});
  return { rows, report, plannedIncome, plannedExpense, plannedNet:plannedIncome-plannedExpense };
}
