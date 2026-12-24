import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseBrDate, safeFilename, cleanText, dateLabel } from '../src/utils/text.js';
import { fieldName, sanitizeFields } from '../src/utils/fields.js';
import { parseMembers, importSummary } from '../src/utils/memberImport.js';
import { buildWorkbook, recordRows, XLSX_CELL_LIMIT } from '../src/utils/sheet.js';
import { moneyInput, moneyField, summarize, budgetComparison, makeBudget, matchCategory, categoryNames, plannedCents, validateEntry } from '../src/utils/treasury.js';
import { makeLesson } from '../src/utils/ebd.js';
import { ataText, flow } from '../src/utils/DocxGenerator.js';
import { prepareRestore, TABLE_NAMES, snapshotBackup } from '../src/utils/backupData.js';
import { defaultConfigs } from '../src/db.js';

const fields = defaultConfigs.membros;
const book = rows => { const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'P'); return XLSX.write(wb,{type:'array',bookType:'xlsx'}); };
const utf8 = s => new TextEncoder().encode(s);

test('datas digitadas no costume brasileiro', () => {
  const now = new Date(2026,11,24);
  for (const [a,b] of [['10/05/1980','1980-05-10'],['1/2/99','1999-02-01'],['1.2.05','2005-02-01'],['25-12-1979','1979-12-25'],['1980-05-10T00:00:00','1980-05-10'],['31/02/2020',null],['05/13/2020',null],['maio',null],['',null]]) assert.equal(parseBrDate(a,now),b,a);
  assert.equal(dateLabel('2026-01-02'),'02/01/2026'); assert.equal(dateLabel('texto'),'texto');
});
test('valores em reais como as pessoas escrevem', () => {
  for (const [a,b] of [['1.234,56',123456],['R$ 1.500',150000],['1.234.567,8',123456780],['12,5',1250],['12.50',1250],['1500',150000],['0,00',null],['-5',null],['1.23,45',null],['1,234.56',null],['12.3456',null],['',null],['abc',null]]) assert.equal(moneyInput(a),b,a);
  assert.equal(moneyField('1234.50'),'1234,50'); assert.equal(moneyField('abc'),'abc');
  assert.equal(moneyInput(moneyField('1234.50')),123450);
  assert.equal(validateEntry({data:'2026-01-01',tipo:'Receita',categoria:'a  b',valor:'1.234,56'}).valor,'1234.56');
  assert.equal(makeLesson({classeId:1,data:'2026-01-04',matriculadosIds:[],presentesIds:[],oferta:'1.234,50'}).oferta,1234.5);
});
test('valor antigo gravado com três casas continua inválido, sem virar milhar', () => {
  const r = summarize([{id:1,tipo:'Receita',valor:'1.500',data:'2026-01-01',categoria:'A'}]);
  assert.equal(r.invalid.length,1); assert.equal(r.income,0);
});
test('mesma categoria com grafias diferentes soma junto e usa a grafia mais comum', () => {
  const rec=(id,categoria,valor='10')=>({id,tipo:'Despesa',valor,data:'2026-01-01',categoria});
  const list=[rec(1,'energia'),rec(2,'Energia'),rec(3,' Energia '),rec(4,'ÁGUA')];
  const r=summarize(list);
  assert.deepEqual(r.groups.map(g=>[g.name,g.cents,g.count]),[['ÁGUA',1000,1],['Energia',3000,3]]);
  assert.equal(summarize(list,{cat:'Energia'}).expense,3000);
  assert.deepEqual(categoryNames(list),['ÁGUA','Energia']);
  assert.equal(matchCategory(' agua',categoryNames(list)),'ÁGUA');
});
test('vários anos não misturam janeiros', () => {
  const rec=(id,data)=>({id,tipo:'Receita',valor:'10',data,categoria:'A'});
  assert.deepEqual(summarize([rec(1,'2025-01-05'),rec(2,'2026-01-05')]).timeline.map(t=>[t.name,t.receita]),[['Jan/2025',1000],['Jan/2026',1000]]);
  assert.equal(summarize([rec(1,'2026-01-05')]).timeline.length,12);
});
test('orçamento salvo na 2.0 com duas grafias continua abrindo e cada linha recebe o seu realizado', () => {
  const row=name=>({kind:'despesa',name,historical:1000,growth:'0',adjustment:'0.00',assumption:''});
  const c=budgetComparison({ano:2027,rows:[row('Energia'),row('energia')]},[{id:1,tipo:'Despesa',valor:'7',data:'2027-01-01',categoria:'energia'},{id:2,tipo:'Despesa',valor:'5',data:'2027-01-01',categoria:'Energia'},{id:3,tipo:'Despesa',valor:'1',data:'2027-01-01',categoria:'ENERGIA'}]);
  assert.deepEqual(c.rows.map(r=>r.actual),[600,700]); assert.equal(c.rows.length,2);
  const sum=c.rows.reduce((a,r)=>a+r.actual,0); assert.equal(sum,c.report.expense);
});
test('percentual do orçamento é exato em centavos (comparado com conta inteira)', () => {
  for(let i=1;i<200000;i+=7){ const g=(i%20000)/100-50; const h=i*13;
    const exact=Number((BigInt(h)*BigInt(10000+Math.round(g*100))+5000n)/10000n);
    assert.equal(plannedCents({kind:'receita',name:'A',historical:h,growth:g.toFixed(2),adjustment:'0'}),exact); }
  // Casos em que a conta com ponto flutuante da 2.0 dava um centavo a menos.
  for (const [historical,growth,expected] of [[4915625,'-13.68',4243168],[2686750,'66.20',4465379],[2030625,'82.96',3715232]]) assert.equal(plannedCents({kind:'receita',name:'A',historical,growth,adjustment:'0'}),expected);
  assert.equal(plannedCents({kind:'receita',name:'A',historical:0,growth:'0',adjustment:'1.500,00'}),150000);
});
test('orçamento e lançamentos fecham em massa de dados aleatória', () => {
  let seed=7; const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return seed%n;};
  const recs=Array.from({length:4000},(_,i)=>({id:i+1,tipo:rnd(2)?'Receita':'Despesa',valor:((rnd(9000000)+1)/100).toFixed(2),data:`2026-${String(rnd(12)+1).padStart(2,'0')}-${String(rnd(28)+1).padStart(2,'0')}`,categoria:'C'+rnd(15)}));
  let inc=0,exp=0; for(const r of recs){const c=Math.round(Number(r.valor)*100); if(r.tipo==='Receita')inc+=c;else exp+=c;}
  const s=summarize(recs); assert.equal(s.income,inc); assert.equal(s.expense,exp);
  assert.equal(s.months.reduce((a,m)=>a+m.saldo,0),inc-exp);
  assert.equal(s.groups.reduce((a,g)=>a+(g.kind==='receita'?g.cents:-g.cents),0),inc-exp);
  const b=budgetComparison(makeBudget(recs,2026),recs); assert.equal(b.plannedNet,inc-exp);
});
test('importação: CSV brasileiro em UTF-8 e Windows-1252, dia/mês e zero inicial do telefone', () => {
  const csv='Nome Completo;Data Nascimento;Telefone;Cargo\nJoão da Conceição;10/05/1980;083999998888;diacono\n';
  for (const bytes of [utf8(csv),utf8('\ufeff'+csv),Uint8Array.from(csv,c=>c.charCodeAt(0))]) {
    const {members}=parseMembers(bytes,fields);
    assert.deepEqual(members,[{nome:'João da Conceição',cargo:'Diácono',nascimento:'1980-05-10',telefone:'083999998888'}]);
  }
  assert.equal(parseMembers(utf8('nome,telefone\nAna,1\n'),fields).members[0].nome,'Ana');
});
test('importação: título antes do cabeçalho, nomes de coluna parecidos, datas reais e colunas fora do cadastro', () => {
  const serial=(Date.UTC(1980,4,10)-Date.UTC(1899,11,30))/86400000;
  const r=parseMembers(book([['Relação de membros'],[],['Nome','Data de Nascimento','Função','Celular','Batismo','Nome da mãe'],['Ana',{t:'n',v:serial,z:'dd/mm/yyyy'},'Pastor',83999998888,'2001','M'],['Bia','10/05/1980','Evangelista','','',''],['','','','83','2002',''],['Caio','sem data','','','','']]),fields);
  assert.equal(r.members[0].nascimento,'1980-05-10'); assert.equal(r.members[0].telefone,'83999998888');
  assert.equal(r.members[1].nascimento,'1980-05-10'); assert.equal(r.members[1].cargo,'Evangelista'); assert.equal(r.members[2].cargo,'Membro');
  assert.deepEqual(r.ignored,['Batismo','Nome da mãe']); assert.equal(r.unnamed,1); assert.deepEqual(r.badDates,[{row:7,value:'sem data'}]);
  assert.match(importSummary(r),/Batismo/);
  assert.throws(()=>parseMembers(book([['x','y'],[1,2]]),fields),/coluna de nome/);
});
test('importação: repetidos não entram duas vezes; homônimos com outra data entram', () => {
  const r=parseMembers(utf8('nome;nascimento\nANA LIMA;10/05/1980\nAna Lima;11/05/1980\nana lima;11/05/1980\nBia;\n'),fields,[{nome:'Ana Lima',nascimento:'1980-05-10'},{nome:'Bia',nascimento:'1990-01-01'}]);
  assert.deepEqual(r.members.map(m=>m.nascimento),['1980-05-11']); assert.equal(r.duplicates,3);
});
test('Excel: textos perigosos não viram fórmula, datas são datas, texto enorme não derruba e ida e volta preserva', () => {
  const rows=recordRows([{id:1,nome:'=1+1',cargo:'@SUM(1)',nascimento:'1980-05-10',telefone:'083\u0001',endereco:'x'.repeat(40000),antigo:'guardado'}],fields);
  const wb=XLSX.read(XLSX.write(buildWorkbook([['A/B:[c]?*muito comprido demais para o Excel aceitar',rows]]),{type:'array',bookType:'xlsx',compression:true}),{type:'array',cellNF:true});
  const ws=Object.values(wb.Sheets)[0];
  assert.equal(Object.values(ws).filter(c=>c?.f).length,0); assert.equal(ws.B2.v,'=1+1'); assert.equal(ws.D2.w,'10/05/1980');
  assert.equal(ws.F2.v.length,XLSX_CELL_LIMIT); assert.equal(ws.E2.v,'083'); assert.equal(ws.G1.v,'antigo'); assert.ok(wb.SheetNames[0].length<=31);
  const back=parseMembers(XLSX.write(buildWorkbook([['Membros',rows]]),{type:'array',bookType:'xlsx'}),fields);
  assert.equal(back.members[0].nascimento,'1980-05-10'); assert.equal(back.members[0].nome,'=1+1');
});
test('campos personalizados: rótulos comuns funcionam e configuração antiga repetida é aproveitada', () => {
  assert.equal(fieldName('E-mail'),'e_mail'); assert.equal(fieldName('2º telefone'),'campo_2_telefone'); assert.equal(fieldName('Nº RG'),'n_rg'); assert.equal(fieldName('ID'),'campo_id'); assert.equal(fieldName('Situação (ativo)?'),'situacao_ativo'); assert.equal(fieldName('??'),''); assert.equal(fieldName('Nome',['nome']),'nome_2');
  const legacy=[{name:'nome',label:'Nome',type:'text'},{name:'telefone',label:'T',type:'tel'},{name:'telefone',label:'T2',type:'tel'},{name:'id',label:'ID',type:'text'},{name:'x',type:'estranho'},null];
  assert.deepEqual(sanitizeFields(legacy).map(f=>[f.name,f.label,f.type]),[['nome','Nome','text'],['telefone','T','tel'],['x','x','text']]);
});
test('backup funciona mesmo com configuração antiga defeituosa', async () => {
  const state=Object.fromEntries(TABLE_NAMES.map(n=>[n,[]]));
  state.configuracoes=[{id:'membros',fields:[{name:'nome',label:'Nome',type:'text'},{name:'nome',label:'Nome',type:'text'},{name:'id',label:'ID',type:'text'}]}];
  const fake={table:n=>({name:n,toArray:async()=>structuredClone(state[n])}),transaction:async(m,t,fn)=>fn()};
  const payload=await snapshotBackup(fake);
  assert.equal(payload.tables.configuracoes[0].fields.length,1);
  assert.equal(prepareRestore(payload,false).counts.find(c=>c.name==='configuracoes').count,1);
});
test('ata: sem "undefined", sem ponto dobrado, sem caracteres que corrompem o Word', () => {
  const t=ataText({numero:'017/2026',concilio:'Conselho',pauta:'01 - Contas\n02 - Obras.',deliberacoes:'Aprovado.\u000bOk\u0001fim.',oracao_inicio:'Maria'});
  const all=Object.values(t).join(' ');
  assert.ok(!/undefined|null/.test(all)); assert.ok(!/\.\./.test(all)); assert.match(all,/01 - Contas; 02 - Obras\./); assert.match(all,/oração por Maria/); assert.match(all,/às __________/);
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[\u0000-\u001f]/.test(all)); assert.equal(flow('a\nb'),'a; b');
  assert.equal(safeFilename('017/2026'),'017-2026'); assert.equal(safeFilename('///','x'),'x'); assert.equal(cleanText('😀\ud800a'),'😀a');
});
