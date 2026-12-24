import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2, FileSpreadsheet, FileText, Pencil } from 'lucide-react';
import { db } from '../db';
import DynamicForm from '../components/DynamicForm';
import Paged from '../components/Paged';
import { dateLabel, localDay, normalizedName } from '../utils/text';
import { confirmLeave } from '../utils/unsaved';
import { recordRows, saveSheets } from '../utils/sheet';
import { generateAtaDocx } from '../utils/DocxGenerator';

const heading = rec => rec.nome || rec.titulo || (rec.numero ? `Ata ${rec.numero}` : '') || rec.descricao || `Registro ${rec.id}`;
const detail = rec => [dateLabel(rec.data) || rec.data_extenso, rec.lider, rec.concilio].filter(Boolean).join(' · ');

export default function ModulePage({ title, tableName, fields }) {
  const loaded = useLiveQuery(() => db.table(tableName).toArray(), [tableName]);
  const [editing, setEditing] = useState(null);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const isMinutes = tableName === 'atas';
  // Mais recentes primeiro: por data quando houver, senão pela ordem de cadastro.
  const records = useMemo(() => [...(loaded||[])].sort((a,b)=>String(b.data||'').localeCompare(String(a.data||''))||b.id-a.id), [loaded]);
  const term = normalizedName(search);
  const filtered = useMemo(() => term ? records.filter(r=>normalizedName(Object.values(r).join(' ')).includes(term)) : records, [records, term]);

  async function save(data) {
    if (editing) {
      if (!await db.table(tableName).get(editing.id)) throw new Error('este registro foi excluído em outra aba.');
      await db.table(tableName).update(editing.id, data);
      setMessage('Registro atualizado.'); setEditing(null);
    } else {
      if (isMinutes && records.some(r=>normalizedName(r.numero)===normalizedName(data.numero)&&normalizedName(r.concilio)===normalizedName(data.concilio)) &&
        !confirm(`Já existe a ata nº ${data.numero} deste órgão. Salvar mesmo assim?`)) return;
      await db.table(tableName).add(data);
      setMessage('Registro salvo.'); setRevision(v=>v+1);
    }
  }
  function edit(record) {
    if (!confirmLeave()) return;
    setEditing(record); setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function remove(record) {
    if (!confirm(`Apagar "${heading(record)}" permanentemente?`)) return;
    try {
      await db.table(tableName).delete(record.id);
      if (editing?.id === record.id) setEditing(null);
      setMessage('Registro apagado.');
    } catch (error) { setMessage('Não foi possível apagar: ' + error.message); }
  }
  async function download(record) {
    try { await generateAtaDocx(record); } catch (error) { setMessage('Não foi possível gerar o documento: ' + error.message); }
  }

  return <div className="page-container">
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap:'wrap', gap:8}}>
      <h2>{title}</h2>
      {editing && <span style={{background: '#fef3c7', color: '#92400e', padding: '5px 10px', borderRadius: 4, fontWeight: 'bold'}}>Editando registro #{editing.id}</span>}
    </div>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="section-box" style={{ borderLeft: editing ? '5px solid #f59e0b' : '5px solid var(--primary)' }}>
      <h3>{editing ? 'Editar registro' : 'Novo registro'}</h3>
      <DynamicForm key={revision} fields={fields} onSubmit={save} initialData={editing} onCancel={()=>{ if (confirmLeave()) setEditing(null); }} />
    </div>
    <div className="action-bar">
      <h3>Registros ({records.length})</h3>
      {isMinutes ? <small className="muted">Use o botão DOCX para baixar a minuta; revise e aprove antes de usar.</small>
        : <button type="button" disabled={!records.length} onClick={()=>saveSheets(`${title}_${localDay()}`,[[title,recordRows(records,fields)]])} className="btn-excel"><FileSpreadsheet size={16} /> Baixar Relatório Excel</button>}
    </div>
    {records.length > 10 && <label className="no-print">Buscar nos registros<input type="search" value={search} onChange={e=>setSearch(e.target.value)} /></label>}
    <Paged key={term} rows={filtered}>{rows=><div className="table-responsive">
      <table>
        <thead><tr><th>ID</th><th>Resumo / Nome</th><th className="no-print">Ações</th></tr></thead>
        <tbody>
          {rows.map(rec => <tr key={rec.id} style={{background: editing?.id === rec.id ? '#fffbeb' : 'transparent'}}>
            <td width="50">{rec.id}</td>
            <td><div style={{fontWeight: 'bold'}}>{heading(rec)}</div><div className="muted">{detail(rec)}</div></td>
            <td className="no-print"><div style={{display:'flex',gap:8}}>
              {isMinutes && <button type="button" onClick={()=>download(rec)} className="btn-save icon-button" title="Baixar DOCX" aria-label={'Baixar DOCX de '+heading(rec)}><FileText size={16}/></button>}
              <button type="button" onClick={()=>edit(rec)} className="btn-neutral icon-button" title="Editar" aria-label={'Editar '+heading(rec)}><Pencil size={16}/></button>
              <button type="button" onClick={()=>remove(rec)} className="btn-delete icon-button" title="Excluir" aria-label={'Excluir '+heading(rec)}><Trash2 size={16}/></button>
            </div></td>
          </tr>)}
          {loaded && !filtered.length && <tr><td colSpan="3">{records.length ? 'Nenhum registro encontrado.' : 'Nenhum registro cadastrado.'}</td></tr>}
        </tbody>
      </table>
    </div>}</Paged>
  </div>;
}
