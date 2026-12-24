import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { FileSpreadsheet, Printer, Pencil, Trash2, Plus, Save } from 'lucide-react';
import {
  DIRECTIONS, cents, direction, money, moneyField, moneyInput, categoryNames, matchCategory, summarize,
  makeBudget, budgetComparison, validateEntry
} from '../utils/treasury.js';
import Paged from '../components/Paged';
import { dateLabel, localDay, normalizedName } from '../utils/text';
import { saveSheets } from '../utils/sheet';
import { useUnsaved } from '../utils/unsaved';

const nowYear = new Date().getFullYear();
const initialEntry = () => ({data:localDay(),tipo:'Receita',categoria:'',valor:'',descricao:''});
const scenarios = { referencia:'Referência', conservador:'Conservador', expansao:'Expansão' };
const grid = {display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,190px),1fr))',gap:'14px'};
const flex = {display:'flex',gap:'10px',flexWrap:'wrap',alignItems:'center'};
const btn = {padding:'9px 13px',textTransform:'none',boxShadow:'none'};
const muted = {color:'#64748b',fontSize:'.9rem'};
const cellInput = {minWidth:100,padding:'8px'};
const known = ['data','tipo','categoria','valor','descricao','id'];
const moneyCell = val => cents(val) === null ? String(val ?? '—') : money(cents(val));
const values = r => [r.data, r.tipo, r.categoria, r.descricao, cents(r.valor)===null?String(r.valor??''):cents(r.valor)/100];
const exportBook = (name, make) => { const sheets=[]; make((title,rows)=>sheets.push([title,rows])); saveSheets(name,sheets); };
const none = [];
const percent = value => Number(String(value).replace(',','.'));
const signedMoney = value => { const text=String(value??'').trim(), n=moneyInput(text.replace(/^-/,'')||'0',true)??0; return (text.startsWith('-')?-n:n)/100; };

function StatCards({items}) {
  return <div style={{...grid,margin:'14px 0'}}>{items.map(([label,value])=><div className="section-box" key={label} style={{margin:0,padding:'16px'}}><small style={muted}>{label}</small><div style={{fontSize:'1.35rem',fontWeight:700,overflowWrap:'anywhere'}}>{money(value)}</div></div>)}</div>;
}

function EntriesTable({records,onEdit,onDelete,busy}) {
  const [search,setSearch]=useState('');
  const term=normalizedName(search);
  const rows=useMemo(()=>{
    const sorted=[...records].sort((a,b)=>String(b.data).localeCompare(String(a.data))||b.id-a.id);
    return term?sorted.filter(r=>normalizedName([dateLabel(r.data),r.tipo,r.categoria,r.descricao,moneyField(r.valor)].join(' ')).includes(term)):sorted;
  },[records,term]);
  return <>
    {records.length>10 && <label>Buscar lançamento<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Descrição, categoria, data ou valor"/></label>}
    <Paged key={term} rows={rows} label="lançamentos">{visible=><div className="table-responsive"><table><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Valor</th><th>Ações</th></tr></thead>
      <tbody>{visible.map(r=><tr key={r.id}><td>{dateLabel(r.data)}</td><td>{r.tipo}</td><td>{r.categoria}</td><td>{r.descricao}</td><td>{moneyCell(r.valor)}</td><td><div style={flex}><button type="button" style={btn} onClick={()=>onEdit(r)} aria-label={'Editar lançamento '+r.id}><Pencil size={16}/></button><button type="button" className="btn-delete" disabled={busy} aria-label={'Excluir lançamento '+r.id} onClick={()=>onDelete(r.id)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div>}</Paged>
    {!rows.length && <p>{records.length?'Nenhum lançamento encontrado.':'Nenhum lançamento registrado.'}</p>}
  </>;
}

export default function TreasuryPage({fields=none}) {
  const loadedRecords = useLiveQuery(()=>db.tesouraria.toArray(),[]);
  const records = loadedRecords ?? none;
  const budgets = useLiveQuery(()=>db.orcamentos.toArray(),[]) ?? none;
  const [tab,setTab] = useState('reports');
  const [form,setForm] = useState(initialEntry);
  const [formStart,setFormStart] = useState(form);
  const [filter,setFilter] = useState({from:`${nowYear}-01-01`,to:`${nowYear}-12-31`,kind:'',cat:''});
  const [note,setNote] = useState('');
  const [baseYear,setBaseYear] = useState(nowYear);
  const [scenario,setScenario] = useState('referencia');
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [draftStart,setDraftStart] = useState(null);
  const draftTouched = dirty && draft!==draftStart;
  const formDirty = form!==formStart && Object.keys(form).some(k=>String(form[k]??'')!==String(formStart[k]??''));
  useUnsaved(formDirty || draftTouched);
  const report = useMemo(()=>summarize(records,filter),[records,filter]);
  const includedByDate = useMemo(()=>[...report.included].sort((a,b)=>a.data.localeCompare(b.data)||a.id-b.id),[report]);
  const rangeError = filter.from && filter.to && filter.from > filter.to;
  const cats = useMemo(()=>categoryNames(records),[records]);
  const types = useMemo(()=>[...new Set(['Receita','Despesa',...records.map(r=>r.tipo),...(fields.find(x=>x.name==='tipo')?.options??[])].filter(direction))],[records,fields]);
  const extraFields = useMemo(()=>fields.filter(f=>!known.includes(f.name)),[fields]);
  const {comparison,budgetError} = useMemo(()=>{
    if(!draft) return {comparison:null,budgetError:''};
    try { return {comparison:budgetComparison(draft,records),budgetError:''}; } catch(e){ return {comparison:null,budgetError:e.message}; }
  },[draft,records]);
  const resetForm = () => { const next=initialEntry(); setForm(next); setFormStart(next); };
  const setField = (key,value) => setForm(f=>({...f,[key]:value}));
  async function saveEntry(e) {
    e.preventDefault();if(busy)return;setNote('');setBusy(true);
    try {
      const item=validateEntry(form);
      // Na edição vale a grafia digitada, para que se possa corrigir o nome da categoria.
      if(item.id===undefined)item.categoria=matchCategory(item.categoria,cats);
      if(item.id!==undefined){
        if(!await db.tesouraria.get(item.id))throw Error('Este lançamento foi excluído em outra aba.');
        await db.tesouraria.update(item.id,item);
      } else await db.tesouraria.add(item);
      const label=`${DIRECTIONS[direction(item.tipo)]} de ${moneyCell(item.valor)} em ${dateLabel(item.data)}`;
      resetForm();setNote(`Lançamento salvo. ${label}.`);
    } catch(err){setNote(err.message);} finally{setBusy(false);}
  }
  async function deleteEntry(id) {
    const r=records.find(x=>x.id===id);
    if(!confirm(`Excluir definitivamente este lançamento?${r?`\n${dateLabel(r.data)} · ${r.categoria||''} · ${moneyCell(r.valor)}`:''}`))return;
    setBusy(true);try { await db.tesouraria.delete(id);if(form.id===id)resetForm();setNote('Lançamento excluído.'); }
    catch(err){setNote(err.message);} finally{setBusy(false);}
  }
  function editEntry(r) {
    if(formDirty && !confirm('Descartar o que foi digitado no formulário?'))return;
    const next={...r,valor:moneyField(r.valor)};
    setForm(next);setFormStart(next);setTab('entries');setNote('Edite e salve o lançamento.');window.scrollTo({top:0,behavior:'smooth'});
  }
  function exportReport() {
    if(rangeError)return;
    exportBook('Tesouraria-relatorio-'+localDay(), addSheet=>{
      addSheet('Resumo',[
        ['Período inicial',filter.from||'Sem limite'],['Período final',filter.to||'Sem limite'],['Natureza',filter.kind||'Todas'],['Categoria',filter.cat||'Todas'],
        ['Receitas (R$)',report.income/100],['Despesas (R$)',report.expense/100],['Resultado dos lançamentos (R$)',report.net/100],
        ['Lançamentos válidos',report.included.length],['Inconsistências excluídas',report.invalid.length]
      ]);
      addSheet('Por categoria',[['Natureza','Categoria','Total (R$)','Lançamentos'],...report.groups.map(g=>[DIRECTIONS[g.kind],g.name,g.cents/100,g.count])]);
      addSheet('Por mês',[['Mês','Receitas (R$)','Despesas (R$)','Resultado (R$)'],...report.timeline.map(m=>[m.name,m.receita/100,m.despesa/100,m.saldo/100])]);
      addSheet('Lançamentos',[['Data','Tipo','Categoria','Descrição','Valor (R$)',...extraFields.map(f=>f.label)],...includedByDate.map(r=>[...values(r),...extraFields.map(f=>String(r[f.name]??''))])]);
      if(report.invalid.length) addSheet('Revisar',[['ID','Data','Tipo','Categoria','Valor original'],...report.invalid.map(r=>[r.id,String(r.data??''),String(r.tipo??''),String(r.categoria??''),String(r.valor??'')])]);
    });
  }
  function prepareBudget() {
    if(draftTouched && !confirm('Descartar as alterações não salvas?'))return;
    setNote('');
    try {
      const year=Number(baseYear);
      if(!baseYear)throw Error('Informe o ano-base.');
      const saved=budgets.find(b=>b.id===`${year+1}-${scenario}`);
      const next=saved?structuredClone(saved):makeBudget(records,year,scenario);
      setDraft(next);setDraftStart(next);
      setDirty(!saved);
    }catch(e){setNote(e.message);}
  }
  function regenerateBudget() {
    if(!draft || !confirm('Recalcular a base histórica? As premissas e categorias manuais deste rascunho serão substituídas. O orçamento salvo só muda quando você salvar.'))return;
    try {setDraft(makeBudget(records,draft.baseYear,draft.scenario));setDirty(true);}catch(e){setNote(e.message);}
  }
  function rowChange(index,key,value) {
    setDraft(d=>({...d,rows:d.rows.map((r,i)=>i===index?{...r,[key]:value}:r)}));setDirty(true);
  }
  async function saveBudget() {
    if(!draft || budgetError || !comparison)return;
    setBusy(true);try {
      await db.orcamentos.put({...draft,updatedAt:new Date().toISOString()});
      setDirty(false);setNote('Orçamento salvo neste dispositivo.');
    }catch(e){setNote(e.message);}finally{setBusy(false);}
  }
  async function removeBudget() {
    if(!draft || !confirm(`Excluir o orçamento ${draft.ano} (${scenarios[draft.scenario]||draft.scenario})? Os lançamentos não são alterados.`))return;
    setBusy(true);try { await db.orcamentos.delete(draft.id);setDraft(null);setDirty(false);setNote('Orçamento excluído.'); }
    catch(e){setNote(e.message);}finally{setBusy(false);}
  }
  function openBudget(b) {
    if(draftTouched && !confirm('Descartar as alterações não salvas?'))return;
    setNote('');setBaseYear(b.baseYear);setScenario(b.scenario);const next=structuredClone(b);setDraft(next);setDraftStart(next);setDirty(false);
  }
  function budgetExport() {
    if(!comparison || budgetError)return;
    exportBook(`Orcamento-${draft.ano}-${draft.scenario}`,addSheet=>{
      addSheet('Premissas',[
        ['Ano-base',draft.baseYear],['Ano planejado',draft.ano],['Cenário',scenarios[draft.scenario]],
        ['Meses com lançamentos válidos na base',draft.baseMonths],['Lançamentos da base',draft.baseRecords],['Inconsistências excluídas',draft.baseInvalid],
        ['Premissas gerais',draft.note||''],['Fórmula','Histórico × (1 + variação percentual/100) + ajuste nominal; não anualiza dados incompletos.'],
        ['Receitas planejadas (R$)',comparison.plannedIncome/100],['Despesas planejadas (R$)',comparison.plannedExpense/100],['Resultado planejado (R$)',comparison.plannedNet/100],
        ['Receitas realizadas registradas (R$)',comparison.report.income/100],['Despesas realizadas registradas (R$)',comparison.report.expense/100],['Resultado realizado (R$)',comparison.report.net/100]
      ]);
      addSheet('Orçamento',[['Natureza','Categoria','Histórico (R$)','Variação (%)','Ajuste (R$)','Justificativa','Planejado (R$)','Realizado registrado (R$)','Diferença realizado - planejado (R$)','Não previsto'],
      ...comparison.rows.map(r=>[DIRECTIONS[r.kind],r.name,r.historical/100,r.unplanned?'':percent(r.growth),r.unplanned?'':signedMoney(r.adjustment),r.assumption||'',r.planned/100,r.actual/100,r.variance/100,r.unplanned?'Sim':'Não'])]);
    });
  }

  const tabButton = (id,label) => <button type="button" style={{...btn,background:tab===id?'var(--primary,#1e3a8a)':'#e2e8f0',color:tab===id?'var(--on-primary,#fff)':'#334155'}} onClick={()=>{setTab(id);setNote('');}} aria-pressed={tab===id}>{label}</button>;

  return <div className="page-container treasury-page">
    <style>{`
      .treasury-page .table-responsive table {min-width:620px}
      .treasury-page .treasury-budget table {min-width:1000px}
      @media print{
        .treasury-page button,.treasury-page .treasury-no-print,.sidebar,nav,footer{display:none !important}
        .treasury-page { max-width:none !important; }
        .treasury-page .table-responsive{overflow:visible;box-shadow:none}
        .treasury-page table,.treasury-page .treasury-budget table{min-width:0 !important;font-size:9pt}
        .treasury-page td,.treasury-page th{padding:5px}
        .treasury-page .section-box{box-shadow:none}
        .treasury-page .treasury-screen{display:none !important}
        .treasury-page .treasury-print{display:block !important}
        .content{padding:0!important;background:white!important;overflow:visible!important}
        .app-layout{display:block!important}
      }`}</style>
    <h2>Tesouraria</h2>
    <p style={muted}>Controle de entradas, saídas e planejamento. Os resultados refletem apenas os lançamentos registrados, não uma conciliação bancária ou demonstração contábil oficial.</p>
    <div className="treasury-no-print" style={{...flex,marginBottom:18}}>
      {tabButton('reports','Relatórios')}{tabButton('entries','Lançamentos')}{tabButton('budget','Orçamento')}
    </div>
    {note && <p role="status" className="treasury-no-print" style={{padding:12,border:'1px solid #cbd5e1',borderRadius:8}}>{note}</p>}
    {tab==='entries' && <>
      <div className="section-box">
        <h3>{form.id===undefined?'Novo lançamento':`Editar lançamento #${form.id}`}</h3>
        <form onSubmit={saveEntry}>
          <div style={grid}>
            <label>Data<input required type="date" value={form.data||''} onChange={e=>setField('data',e.target.value)} /></label>
            <label>Natureza<select aria-label="Natureza" required value={form.tipo||''} onChange={e=>setField('tipo',e.target.value)}>
              {!types.includes(form.tipo) && <option value={form.tipo}>{form.tipo||'Selecione (registro antigo)'}</option>}
              {types.map(t=><option key={t}>{t}</option>)}
            </select></label>
            <label>Categoria<input list="treasury-categories" required value={form.categoria||''} onChange={e=>setField('categoria',e.target.value)} maxLength={150} /></label>
            <datalist id="treasury-categories">{cats.map(c=><option key={c} value={c}/>)}</datalist>
            <label>Valor (R$)<input required inputMode="decimal" placeholder="0,00" value={form.valor??''} onChange={e=>setField('valor',e.target.value)} /></label>
          </div>
          <label>Descrição<textarea rows={2} value={form.descricao||''} onChange={e=>setField('descricao',e.target.value)} /></label>
          <div style={grid}>{extraFields.map(f=><label key={f.name}>{f.label}{
            f.type==='textarea'?<textarea value={form[f.name]??''} onChange={e=>setField(f.name,e.target.value)} required={f.required} />:
            f.type==='select'?<select value={form[f.name]??''} onChange={e=>setField(f.name,e.target.value)} required={f.required}><option value="">Selecione</option>{(f.options||[]).map(o=><option key={o}>{o}</option>)}</select>:
            <input type={['number','date','tel','email'].includes(f.type)?f.type:'text'} value={form[f.name]??''} onChange={e=>setField(f.name,e.target.value)} required={f.required} />
          }</label>)}</div>
          <div style={flex}><button className="btn-save" disabled={busy}><Save size={16}/> Salvar lançamento</button>{form.id!==undefined && <button type="button" onClick={resetForm}>Cancelar</button>}</div>
        </form>
      </div>
      <div className="section-box">
        <h3>Todos os lançamentos ({records.length})</h3>
        <EntriesTable records={records} onEdit={editEntry} onDelete={deleteEntry} busy={busy}/>
      </div>
    </>}
    {tab==='reports' && <>
      <div className="section-box treasury-no-print">
        <h3>Período e filtros</h3>
        <div style={grid}>
          <label>De<input type="date" value={filter.from} onChange={e=>setFilter(f=>({...f,from:e.target.value}))}/></label>
          <label>Até<input type="date" value={filter.to} onChange={e=>setFilter(f=>({...f,to:e.target.value}))}/></label>
          <label>Natureza<select aria-label="Natureza" value={filter.kind} onChange={e=>setFilter(f=>({...f,kind:e.target.value}))}><option value="">Todas</option><option value="receita">Receitas</option><option value="despesa">Despesas</option></select></label>
          <label>Categoria<select aria-label="Categoria" value={filter.cat} onChange={e=>setFilter(f=>({...f,cat:e.target.value}))}><option value="">Todas</option>{cats.map(c=><option key={c}>{c}</option>)}</select></label>
        </div>
        <div style={flex}><button type="button" onClick={()=>setFilter({from:'',to:'',kind:'',cat:''})} style={btn}>Todos os períodos</button><button type="button" className="btn-excel" style={btn} disabled={!!rangeError} onClick={exportReport}><FileSpreadsheet size={16}/> Excel</button><button type="button" style={btn} disabled={!!rangeError} onClick={()=>window.print()}><Printer size={16}/> Imprimir / PDF</button></div>
      </div>
      {rangeError?<p role="alert">A data inicial deve ser anterior ou igual à final.</p>:<>
        <p>Relatório: {dateLabel(filter.from)||'início'} a {dateLabel(filter.to)||'fim'} · {DIRECTIONS[filter.kind]||'Todas as naturezas'} · {filter.cat||'Todas as categorias'}</p>
        <StatCards items={[['Receitas',report.income],['Despesas',report.expense],['Resultado do período',report.net]]} />
        <p style={muted}>{loadedRecords?`${report.included.length} lançamentos válidos`:'Carregando lançamentos…'} · {report.monthsRecorded} mês(es) com registros.</p>
        {loadedRecords && !report.included.length && <p>Não há registros válidos neste recorte. Valores zerados não comprovam ausência de movimentação.</p>}
        {report.invalid.length>0 && <div className="section-box"><h3>Registros a revisar ({report.invalid.length})</h3><p>Excluídos das somas por data, natureza ou valor inválido; registros sem data válida não puderam ser filtrados pelo período.</p>
          <div className="table-responsive"><table><thead><tr><th>ID</th><th>Data / tipo</th><th>Valor original</th><th className="treasury-no-print">Correção</th></tr></thead><tbody>{report.invalid.map(r=><tr key={r.id}><td>{r.id}</td><td>{dateLabel(r.data)||'—'} / {r.tipo||'—'}</td><td>{String(r.valor??'—')}</td><td className="treasury-no-print"><button type="button" onClick={()=>editEntry(r)} style={btn}>Editar</button></td></tr>)}</tbody></table></div>
        </div>}
        <div className="section-box"><h3>Demonstrativo mensal</h3>
          <div className="table-responsive"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>{report.timeline.map(m=><tr key={m.number}><td>{m.name}</td><td>{money(m.receita)}</td><td>{money(m.despesa)}</td><td>{money(m.saldo)}</td></tr>)}</tbody></table></div>
        </div>
        <div className="section-box"><h3>Totais por categoria</h3><div className="table-responsive"><table><thead><tr><th>Natureza</th><th>Categoria</th><th>Registros</th><th>Total</th></tr></thead><tbody>{report.groups.map(g=><tr key={g.key}><td>{DIRECTIONS[g.kind]}</td><td>{g.name}</td><td>{g.count}</td><td>{money(g.cents)}</td></tr>)}</tbody></table></div></div>
        <div className="section-box"><h3>Lançamentos do relatório</h3><Paged rows={includedByDate} label="lançamentos">{rows=><div className="table-responsive"><table><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{dateLabel(r.data)}</td><td>{r.tipo}</td><td>{r.categoria}</td><td>{r.descricao}</td><td>{moneyCell(r.valor)}</td></tr>)}</tbody></table></div>}</Paged></div>
      </>}
    </>}
    {tab==='budget' && <>
      <div className="section-box treasury-no-print"><h3>Planejar o próximo exercício</h3>
        <p>Selecione o ano-base e um cenário independente. Cada cenário começa com o histórico sem crescimento; informe premissas realistas para cada categoria.</p>
        <div style={grid}><label>Ano-base<input type="number" min={1900} max={9998} value={baseYear} onChange={e=>setBaseYear(e.target.value)}/></label>
          <label>Cenário<select aria-label="Cenário" value={scenario} onChange={e=>setScenario(e.target.value)}>{Object.entries(scenarios).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
        <button type="button" className="btn-save" onClick={prepareBudget}>Abrir orçamento de {Number(baseYear)+1}</button>
        {budgets.length>0 && <div style={{...flex,marginTop:14}}><span style={muted}>Orçamentos salvos:</span>{[...budgets].sort((a,b)=>b.ano-a.ano).map(b=><button type="button" className="btn-neutral" style={btn} key={b.id} onClick={()=>openBudget(b)}>{b.ano} · {scenarios[b.scenario]||b.scenario}</button>)}</div>}
      </div>
      {draft && <>
        <div className="section-box">
          <h3>Orçamento {draft.ano} · {scenarios[draft.scenario]} {dirty?'(não salvo)':''}</h3>
          <p>Base {draft.baseYear}: {draft.baseMonths}/12 meses com registros, {draft.baseRecords} lançamentos válidos, {draft.baseInvalid||0} inconsistências excluídas. A base é preservada como fotografia dos valores ao criar o cenário.</p>
          {draft.baseMonths<12 && <p role="alert" style={{padding:12,background:'#fef3c7',borderRadius:8}}>Histórico incompleto ou sem registros em alguns meses. Não há anualização automática; ajuste as projeções explicitamente e valide a cobertura antes de aprovar.</p>}
          <p style={muted}>Planejado = histórico × (1 + variação % / 100) + ajuste fixo em reais. Valores positivos nas duas naturezas. Ajuste negativo reduz o total; diferença realizado menos planejado não é automaticamente boa ou ruim.</p>
          <label className="treasury-screen">Premissas gerais<textarea rows={2} value={draft.note||''} onChange={e=>{setDraft(d=>({...d,note:e.target.value}));setDirty(true);}} /></label>
          <p className="treasury-print" style={{display:'none'}}>Premissas gerais: {draft.note||'Não informadas'}</p>
          <div className="treasury-no-print" style={{...flex,marginBottom:12}}><button type="button" style={btn} onClick={()=>{setDraft(d=>({...d,rows:[...d.rows,{kind:'despesa',name:'',historical:0,growth:'0',adjustment:'0.00',assumption:''}]}));setDirty(true);}}><Plus size={16}/> Categoria manual</button><button type="button" style={btn} onClick={regenerateBudget}>Recalcular histórico</button></div>
          <div className="table-responsive treasury-budget treasury-screen"><table><thead><tr><th>Natureza / categoria</th><th>Histórico</th><th>Variação %</th><th>Ajuste R$</th><th>Justificativa</th><th>Planejado</th><th></th></tr></thead>
            <tbody>{draft.rows.map((r,i)=><tr key={i}><td>{r.historical===0?<><select style={cellInput} aria-label={'Natureza '+(i+1)} value={r.kind} onChange={e=>rowChange(i,'kind',e.target.value)}><option value="receita">Receita</option><option value="despesa">Despesa</option></select><input style={cellInput} aria-label={'Categoria '+(i+1)} value={r.name} onChange={e=>rowChange(i,'name',e.target.value)} /></>:<>{DIRECTIONS[r.kind]}<br/>{r.name}</>}</td><td>{money(r.historical)}</td>
            <td><input style={cellInput} inputMode="decimal" aria-label={'Variação '+r.name} value={r.growth} onChange={e=>rowChange(i,'growth',e.target.value)} /></td>
            <td><input style={cellInput} inputMode="decimal" aria-label={'Ajuste '+r.name} value={r.adjustment} onChange={e=>rowChange(i,'adjustment',e.target.value)} /></td>
            <td><input style={{...cellInput,minWidth:160}} aria-label={'Justificativa '+r.name} value={r.assumption||''} onChange={e=>rowChange(i,'assumption',e.target.value)} /></td>
            <td>{comparison?money(comparison.rows[i].planned):'—'}</td><td>{r.historical===0 && <button type="button" className="btn-delete" aria-label={'Remover categoria '+r.name} onClick={()=>{setDraft(d=>({...d,rows:d.rows.filter((_,j)=>j!==i)}));setDirty(true);}}><Trash2 size={14}/></button>}</td></tr>)}</tbody></table></div>
          {!draft.rows.length && <p>Sem categorias no histórico. Adicione categorias manuais e ajustes nominais para construir um orçamento do zero.</p>}
          {budgetError && <p role="alert">{budgetError}</p>}
          <div className="treasury-no-print" style={{...flex,marginTop:12}}>
            <button type="button" className="btn-save" disabled={!comparison||busy} onClick={saveBudget}><Save size={16}/> Salvar orçamento</button>
            <button type="button" className="btn-excel" disabled={!comparison} onClick={budgetExport}><FileSpreadsheet size={16}/> Excel</button>
            <button type="button" disabled={!comparison} onClick={()=>window.print()}><Printer size={16}/> Imprimir / PDF</button>
            {budgets.some(b=>b.id===draft.id) && <button type="button" className="btn-delete" style={btn} disabled={busy} onClick={removeBudget}><Trash2 size={16}/> Excluir orçamento</button>}
          </div>
        </div>
        {comparison && <>
          <StatCards items={[['Receitas planejadas',comparison.plannedIncome],['Despesas planejadas',comparison.plannedExpense],['Resultado planejado',comparison.plannedNet]]} />
          <div className="section-box"><h3>Acompanhamento de {draft.ano}</h3>
            <p>Realizado: lançamentos válidos registrados em todo o exercício, inclusive futuros se registrados. {comparison.report.included.length} lançamentos · {comparison.report.monthsRecorded}/12 meses com registros · {comparison.report.invalid.length} inconsistências excluídas. Planejado é anual, sem rateio mensal.</p>
            <StatCards items={[['Receitas realizadas registradas',comparison.report.income],['Despesas realizadas registradas',comparison.report.expense],['Resultado dos lançamentos',comparison.report.net]]}/>
            <div className="table-responsive"><table><thead><tr><th>Natureza / categoria</th><th>Histórico</th><th>Planejado anual</th><th>Realizado registrado</th><th>Diferença</th><th>Premissa</th></tr></thead>
            <tbody>{comparison.rows.map(r=><tr key={r.key}><td>{DIRECTIONS[r.kind]} · {r.name}{r.unplanned?' (não prevista)':''}</td><td>{money(r.historical)}</td><td>{money(r.planned)}</td><td>{money(r.actual)}</td><td>{money(r.variance)}</td><td>{r.unplanned?'—':`${r.growth}% + ajuste ${r.adjustment} · ${r.assumption||'Sem justificativa'}`}</td></tr>)}</tbody></table></div>
          </div>
        </>}
      </>}
    </>}
  </div>;
}
