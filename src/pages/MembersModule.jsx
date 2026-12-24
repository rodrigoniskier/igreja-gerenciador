import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import DynamicForm from '../components/DynamicForm';
import Paged from '../components/Paged';
import { UserPlus, FileText, Search, ArrowLeft, Download } from 'lucide-react';
import { byName, normalizedName } from '../utils/text';
import { confirmLeave } from '../utils/unsaved';
import { recordRows, saveSheets } from '../utils/sheet';

export default function MembersModule({ fields }) {
  const [view, setView] = useState('menu');
  const [editing, setEditing] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [message, setMessage] = useState('');
  const loaded = useLiveQuery(() => db.membros.toArray(), []);
  const members = useMemo(() => (loaded ? [...loaded].sort(byName) : []), [loaded]);
  const show = next => { if (confirmLeave()) { setMessage(''); setView(next); } };
  const open = member => { setEditing(member); setMessage(''); setView('form'); };

  async function save(data) {
    if (editing) {
      if (!await db.membros.get(editing.id)) throw new Error('esta ficha foi excluída em outra aba.');
      await db.membros.update(editing.id, data);
    } else {
      if (members.some(m=>normalizedName(m.nome)===normalizedName(data.nome)) &&
        !confirm(`Já existe um cadastro com o nome "${data.nome}". Cadastrar mesmo assim?`)) return;
      await db.membros.add(data);
    }
    setMessage(editing ? 'Ficha atualizada.' : 'Membro cadastrado.');
    setView('list');
  }
  async function remove() {
    if (!confirm(`Excluir a ficha de "${editing.nome}"? Esta ação não pode ser desfeita.`)) return;
    try { await db.membros.delete(editing.id); setMessage('Ficha excluída.'); setView('list'); }
    catch (error) { setMessage('Não foi possível excluir: ' + error.message); }
  }

  return <div className="page-container">
    {message && <p role="status" className="notice">{message}</p>}
    {view === 'menu' && <Menu onList={()=>show('list')} onNew={()=>open(null)} onReports={()=>show('reports')} />}
    {view === 'list' && <MemberList members={members} loading={!loaded} fields={fields} searchTerm={searchTerm} setSearchTerm={setSearchTerm} onOpen={open} onBack={()=>show('menu')} />}
    {view === 'form' && <div className="module-container">
      <div className="header-action">
        <button type="button" onClick={()=>show(editing?'list':'menu')} className="btn-back"><ArrowLeft size={16}/> Voltar</button>
        <h2>{editing ? `Editando: ${editing.nome||'(sem nome)'}` : 'Novo Cadastro'}</h2>
      </div>
      <DynamicForm fields={fields} initialData={editing} onSubmit={save} onCancel={()=>show('list')} saveLabel="Salvar Novo Membro" />
      {editing && <div style={{marginTop: 20, textAlign: 'right'}}><button type="button" onClick={remove} className="btn-delete" style={{padding:'10px 15px'}}>Excluir Membro</button></div>}
    </div>}
    {view === 'reports' && <Reports members={members} fields={fields} onBack={()=>show('menu')} />}
  </div>;
}

function Menu({ onList, onNew, onReports }) {
  const cards = [[Search,'Pesquisar Membros','Lista completa e busca',onList],[UserPlus,'Adicionar Membro','Cadastrar nova ficha',onNew],[FileText,'Gerar Relatórios','Relatórios Personalizados',onReports]];
  return <div className="dashboard-menu">
    <h2 style={{width: '100%', textAlign: 'center', marginBottom: 30}}>Gestão de Secretaria</h2>
    <div className="menu-grid">{cards.map(([Icon,title,text,action])=><button type="button" key={title} className="menu-card" onClick={action}><Icon size={40}/><h3>{title}</h3><p>{text}</p></button>)}</div>
  </div>;
}

function MemberList({ members, loading, fields, searchTerm, setSearchTerm, onOpen, onBack }) {
  const indexed = useMemo(() => members.map(m => [normalizedName(m.nome), m]), [members]);
  const term = normalizedName(searchTerm);
  const filtered = useMemo(() => indexed.filter(([name]) => name.includes(term)).map(([,m]) => m), [indexed, term]);
  return <div className="module-container">
    <div className="header-action">
      <button type="button" onClick={onBack} className="btn-back"><ArrowLeft size={16}/> Voltar</button>
      <h2>Pesquisar Membros</h2>
    </div>
    <div style={{display:'flex', gap: 10, marginBottom: 20, flexWrap:'wrap'}}>
      <div className="search-box" style={{flex: '1 1 220px', marginBottom: 0}}>
        <Search size={18} color="#64748b"/>
        <input type="search" aria-label="Buscar membro pelo nome" placeholder="Busque por nome..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} autoFocus />
      </div>
      <button type="button" disabled={!members.length} onClick={()=>saveSheets('Lista_Completa_Membros',[['Membros',recordRows(members,fields)]])} className="btn-excel"><Download size={16}/> Baixar Tudo</button>
    </div>
    <p className="muted">{loading ? 'Carregando…' : term ? `${filtered.length} de ${members.length} membros` : `${members.length} membros`}</p>
    <Paged key={term} rows={filtered} label="membros">{rows=><div className="table-responsive">
      <table>
        <thead><tr><th>Nome</th><th>Cargo</th><th>Telefone</th><th>Ação</th></tr></thead>
        <tbody>
          {rows.map(m => <tr key={m.id} onClick={() => onOpen(m)} style={{cursor: 'pointer'}}>
            <td>{m.nome || <span style={{color:'#ad2634'}}>(Sem Nome)</span>}</td><td>{m.cargo}</td><td>{m.telefone}</td>
            <td><button type="button" className="btn-small" aria-label={'Abrir ficha de '+(m.nome||'membro '+m.id)}>Abrir Ficha</button></td>
          </tr>)}
          {!loading && !filtered.length && <tr><td colSpan="4" style={{textAlign: 'center', padding: 20}}>Nenhum membro encontrado.</td></tr>}
        </tbody>
      </table>
    </div>}</Paged>
  </div>;
}

function Reports({ members, fields, onBack }) {
  const [selected, setSelected] = useState(()=>fields.map(f=>f.name));
  const columns = fields.filter(f=>selected.includes(f.name));
  return <div className="module-container">
    <div className="header-action">
      <button type="button" onClick={onBack} className="btn-back"><ArrowLeft size={16}/> Voltar</button>
      <h2>Gerador de Relatórios Personalizados</h2>
    </div>
    <div className="filter-card" style={{maxWidth: '100%'}}>
      <h3>Selecione as informações para o relatório:</h3>
      <div className="check-grid">
        {fields.map(f => <label key={f.name} className="check-card">
          <input type="checkbox" checked={selected.includes(f.name)} onChange={e=>setSelected(s=>e.target.checked?[...s,f.name]:s.filter(k=>k!==f.name))}/><span>{f.label}</span>
        </label>)}
      </div>
      <div style={{borderTop: '1px solid #eee', paddingTop: 20}}>
        <button type="button" disabled={!columns.length||!members.length} onClick={()=>saveSheets('Relatorio_Personalizado',[['Relatório',recordRows(members,columns,{withId:false,extras:false})]])} className="btn-save" style={{width: '100%', padding: 15, fontSize: '1.1rem'}}><Download size={20}/> Baixar Planilha Personalizada</button>
        {!members.length && <p className="muted">Ainda não há membros cadastrados.</p>}
      </div>
    </div>
  </div>;
}
