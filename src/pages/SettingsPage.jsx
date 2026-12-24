import { useId, useState } from 'react';
import { db, defaultConfigs } from '../db';
import { PlusCircle, Trash2, Upload, FileSpreadsheet, AlertTriangle, RefreshCcw, KeyRound } from 'lucide-react';
import { fieldName } from '../utils/fields';
import { normalizedName } from '../utils/text';
import { importSummary, parseMembers } from '../utils/memberImport';
import { changePassword, MIN_LOCAL_PASSWORD } from '../utils/localAuth';

const MODULES = { membros:'Secretaria / Membros', tesouraria:'Tesouraria', atividades:'Atividades', atas:'Atas' };
const TYPES = { text:'Texto', date:'Data', number:'Número', tel:'Telefone', textarea:'Texto longo', select:'Lista de opções' };
// Campos que os módulos precisam para funcionar
const protectedFields = ['nome', 'cargo', 'telefone', 'nascimento', 'endereco', 'tipo', 'valor', 'data', 'numero', 'concilio'];

export default function SettingsPage({ currentConfigs, onUpdate }) {
  return <div className="page-container">
    <h2>Configurações do Sistema</h2>
    <p>Gerencie campos, importação e senha de acesso.</p>
    <DataSection fields={currentConfigs.membros}/>
    <FieldsSection currentConfigs={currentConfigs} onUpdate={onUpdate}/>
    <PasswordSection/>
  </div>;
}
function Status({ value }) {
  return value ? <p role={value.error?'alert':'status'} className={value.error?'error':'status'}>{value.text}</p> : null;
}

function DataSection({ fields }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value='';
    if (!file || busy) return;
    setBusy(true); setStatus({text:'Lendo a planilha…'});
    try {
      if (file.size>10*1024*1024) throw new Error('Arquivo acima de 10 MB.');
      const result = parseMembers(await file.arrayBuffer(), fields, await db.membros.toArray());
      if (!result.members.length) throw new Error(result.duplicates ? 'todas as pessoas do arquivo já estão no cadastro.' : 'nenhuma linha com nome foi encontrada.');
      if (!confirm(importSummary(result))) { setStatus({text:'Importação cancelada. Nada foi alterado.'}); return; }
      await db.transaction('rw',db.membros,()=>db.membros.bulkAdd(result.members));
      setStatus({text:`${result.members.length} ${result.members.length===1?'membro importado':'membros importados'}.`});
    } catch(error) { setStatus({text:'Importação não concluída: '+error.message, error:true}); }
    finally { setBusy(false); }
  }
  async function clearMembers() {
    if (prompt('Ação irreversível: faça backup antes. Digite APAGAR MEMBROS para confirmar a exclusão de todos os membros.') !== 'APAGAR MEMBROS') return;
    try {
      await db.transaction('rw', db.membros, db.ebdAlunos, async () => {
        await db.membros.clear();
        await db.ebdAlunos.filter(r=>r.membroId!==undefined).modify(r=>{ delete r.membroId; });
      });
      setStatus({text:'Cadastro de membros limpo. Matrículas EBD foram preservadas.'});
    } catch(error) { setStatus({text:'Não foi possível limpar: '+error.message, error:true}); }
  }
  return <div className="section-box" style={{borderLeft: '4px solid #28664e'}}>
    <h3><FileSpreadsheet size={20}/> Gestão de Dados</h3>
    <p className="muted">Importe membros de uma planilha (XLSX, XLS ou CSV). A primeira aba precisa ter uma coluna de nome. Datas podem vir como 10/05/1980.</p>
    <div style={{marginTop: 15, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap'}}>
      <label className="btn-save file-button"><Upload size={16}/> Carregar Excel
        <input type="file" className="visually-hidden" accept=".xlsx,.xls,.csv" onChange={upload} disabled={busy} />
      </label>
      <button type="button" onClick={clearMembers} className="btn-delete" style={{padding:'10px 15px'}}><AlertTriangle size={16}/> Limpar Base Membros</button>
    </div>
    <Status value={status}/>
  </div>;
}

function FieldsSection({ currentConfigs, onUpdate }) {
  const id = useId();
  const [module, setModule] = useState('membros');
  const [draft, setDraft] = useState({ label: '', type: 'text', options: '' });
  const [status, setStatus] = useState(null);
  const fields = currentConfigs[module] || [];
  const isFixed = f => protectedFields.includes(f.name) || defaultConfigs[module]?.some(d=>d.name===f.name&&d.required);
  const run = async (action, text) => {
    try { await action(); await onUpdate(); setStatus({text}); return true; }
    catch (error) { setStatus({text:'Não foi possível salvar: '+error.message, error:true}); return false; }
  };
  async function add(e) {
    e.preventDefault();
    const label = draft.label.trim();
    const name = fieldName(label, fields.map(f=>f.name));
    if (!name) return setStatus({text:'Dê um nome ao campo.', error:true});
    if (fields.some(f=>normalizedName(f.label)===normalizedName(label))) return setStatus({text:`Já existe um campo "${label}" neste módulo.`, error:true});
    const options = draft.type==='select' ? [...new Set(draft.options.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean))] : [];
    if (draft.type==='select' && !options.length) return setStatus({text:'Escreva as opções da lista, separadas por vírgula.', error:true});
    if (await run(()=>db.configuracoes.put({ id: module, fields: [...fields, {name, label, type:draft.type, required:false, options}] }), `Campo "${label}" adicionado.`)) setDraft({ label: '', type: 'text', options:'' });
  }
  function remove(field) {
    if (!confirm(`Remover o campo "${field.label}"? O que já foi preenchido continua guardado, mas deixa de aparecer no formulário.`)) return;
    run(()=>db.configuracoes.put({ id: module, fields: fields.filter(f=>f.name!==field.name) }), `Campo "${field.label}" removido do formulário.`);
  }
  function reset() {
    const custom = fields.filter(f=>!defaultConfigs[module].some(d=>d.name===f.name)).map(f=>f.label);
    if (!confirm(`Restaurar os campos originais de "${MODULES[module]}"?${custom.length?`\n\nEstes campos criados por você sairão do formulário: ${custom.join(', ')}. O que já foi preenchido neles continua guardado.`:''}`)) return;
    run(()=>db.configuracoes.delete(module), 'Campos originais restaurados.');
  }
  return <>
    <div className="section-box">
      <label htmlFor={id+'m'}>Módulo para editar campos:</label>
      <div style={{display: 'flex', gap: 10, flexWrap:'wrap'}}>
        <select id={id+'m'} value={module} onChange={e => { setModule(e.target.value); setStatus(null); }} style={{flex: '1 1 200px'}}>
          {Object.entries(MODULES).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" onClick={reset} className="btn-neutral"><RefreshCcw size={16}/> Restaurar Padrão</button>
      </div>
      <Status value={status}/>
    </div>
    <div className="section-box" style={{borderLeft: '4px solid var(--primary)'}}>
      <h3>Adicionar Novo Campo</h3>
      <form onSubmit={add} style={{display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap:'wrap'}}>
        <label style={{flex: '1 1 220px'}}>Nome (Ex: Data Batismo)<input value={draft.label} maxLength={80} onChange={e => setDraft({...draft, label: e.target.value})} /></label>
        <label style={{flex: '0 1 170px'}}>Tipo<select value={draft.type} onChange={e => setDraft({...draft, type: e.target.value})}>{Object.entries(TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        {draft.type==='select' && <label style={{flex: '1 1 100%'}}>Opções, separadas por vírgula<input value={draft.options} onChange={e => setDraft({...draft, options: e.target.value})} placeholder="Ex: Batismo, Transferência, Profissão de fé" /></label>}
        <button className="btn-save" style={{marginBottom:8}}><PlusCircle size={16}/> Adicionar</button>
      </form>
    </div>
    <div className="section-box">
      <h3>Campos Atuais em "{MODULES[module]}"</h3>
      <div className="table-responsive"><table>
        <thead><tr><th>Nome</th><th>Tipo</th><th>Ação</th></tr></thead>
        <tbody>
          {fields.map(f => <tr key={f.name}><td>{f.label}</td><td>{TYPES[f.type]||f.type}</td><td>
            {isFixed(f) ? <small className="muted">Padrão (fixo)</small> : <button type="button" onClick={() => remove(f)} className="btn-delete icon-button" aria-label={'Remover campo '+f.label}><Trash2 size={14}/></button>}
          </td></tr>)}
          {!fields.length && <tr><td colSpan="3">Nenhum campo configurado. Use "Restaurar Padrão" acima.</td></tr>}
        </tbody>
      </table></div>
    </div>
  </>;
}

function PasswordSection() {
  const [values, setValues] = useState({ current:'', next:'', again:'' });
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = (key,label,auto) => <label key={key}>{label}<input type="password" required autoComplete={auto} value={values[key]} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))}/></label>;
  async function submit(e) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setStatus(null);
    try { await changePassword(values.current, values.next, values.again); setValues({ current:'', next:'', again:'' }); setStatus({text:'Senha trocada. Use a senha nova na próxima vez.'}); }
    catch (error) { setStatus({text:error.message, error:true}); }
    finally { setBusy(false); }
  }
  return <div className="section-box">
    <h3><KeyRound size={20}/> Trocar a senha de acesso</h3>
    <p className="muted">Pelo menos {MIN_LOCAL_PASSWORD} caracteres. Os backups já feitos continuam abrindo com a senha própria de cada um.</p>
    <form onSubmit={submit}>
      <div className="field-grid">{input('current','Senha atual','current-password')}{input('next','Senha nova','new-password')}{input('again','Repita a senha nova','new-password')}</div>
      <button className="btn-save" disabled={busy}>{busy?'Aguarde…':'Trocar senha'}</button>
    </form>
    <Status value={status}/>
  </div>;
}
