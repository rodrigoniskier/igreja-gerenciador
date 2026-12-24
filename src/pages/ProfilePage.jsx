import { useState } from 'react';
import { useUnsaved } from '../utils/unsaved';
import { defaultProfile, normalizeProfile, imageFromFile, textColor } from '../utils/profile';
const texts = [['nome','Nome da igreja'],['subtitulo','Subtítulo / denominação (opcional)'],['gmail','E-mail Google para backup'],['endereco','Endereço para atas'],['concilio','Nome do órgão / conselho'],['secretario','Responsável pela secretaria'],['cidade','Cidade e UF']];
const colors = [['primary','Botões e destaque'],['secondary','Cor do menu'],['accent','Detalhes'],['background','Fundo']];
export default function ProfilePage({profile, onSave, onboarding=false}) {
  const [draft, setDraft] = useState(()=>normalizeProfile(profile));
  const [saved, setSaved] = useState(draft);
  useUnsaved(!onboarding && Object.keys(draft).some(k=>draft[k]!==saved[k]));
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const change = (k,v)=>setDraft(d=>({...d,[k]:v}));
  const photo = async (k,e) => {
    const f=e.target.files?.[0]; e.target.value=''; if(!f)return;
    try{setBusy(true);change(k,await imageFromFile(f,k==='logo'?480:1600));setMessage('Imagem pronta para salvar.');}
    catch(err){setMessage(err.message);}finally{setBusy(false);}
  };
  const submit = async e=>{
    e.preventDefault(); setBusy(true);
    try {const next=normalizeProfile(draft); await onSave(next); setDraft(next); setSaved(next); setMessage('Identidade visual salva.');}
    catch(err){setMessage('Não foi possível salvar: '+err.message);}
    finally{setBusy(false);}
  };
  return <section className="page-container"><div className="page-heading"><span className="eyebrow">Gestão Igreja · Configuração</span><h2>{onboarding?'Configure sua igreja':'Identidade e aparência'}</h2><p>Personalize sem alterar o código. O e-mail identifica a conta de destino; não é uma autenticação Google.</p></div>
    <form onSubmit={submit}>
      <div className="section-box"><h3>Dados institucionais</h3><div className="field-grid">{texts.map(([key,label])=><label key={key}>{label}<input type={key==='gmail'?'email':'text'} required={key==='nome'||(onboarding&&key==='gmail')} value={draft[key]} onChange={e=>change(key,e.target.value)} maxLength={key==='gmail'?254:600}/></label>)}</div><small>Use o e-mail de uma conta autorizada pela liderança. Não informe sua senha do Google.</small></div>
      <div className="section-box"><h3>Marca e capa</h3><div className="field-grid">{[['logo','Logotipo'],['banner','Banner da página inicial']].map(([key,label])=><div key={key}><label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>photo(key,e)}/></label>{draft[key]&&<><img className={'brand-preview '+key} src={draft[key]} alt={'Prévia '+label}/><button className="btn-neutral" type="button" onClick={()=>change(key,'')}>Remover imagem</button></>}</div>)}</div></div>
      <div className="section-box"><h3>Paleta e disposição</h3><div className="field-grid">{colors.map(([key,label])=><label key={key}>{label}<input type="color" value={draft[key]} onChange={e=>change(key,e.target.value)}/></label>)}
      <label>Posição do menu<select aria-label="Posição do menu" value={draft.layout} onChange={e=>change('layout',e.target.value)}><option value="sidebar">Barra lateral</option><option value="top">Barra superior</option></select></label>
      <label>Espaçamento<select aria-label="Espaçamento" value={draft.density} onChange={e=>change('density',e.target.value)}><option value="normal">Confortável</option><option value="compact">Compacto</option></select></label>
      </div><div className="theme-sample" style={{background:draft.background}}><div style={{background:draft.secondary,color:textColor(draft.secondary)}}>{draft.nome}</div><div style={{background:draft.primary,color:textColor(draft.primary)}}>Exemplo de botão</div><div style={{background:draft.accent,color:textColor(draft.accent)}}>Destaque</div></div><button type="button" className="btn-neutral" onClick={()=>setDraft(d=>({...d,...Object.fromEntries([...colors.map(([k])=>k),'layout','density'].map(k=>[k,defaultProfile[k]]))}))}>Repor paleta padrão</button></div>
      <button type="submit" className="btn-save" disabled={busy}>{onboarding?'Salvar e começar':'Salvar personalização'}</button> <span role="status" className="status">{message}</span>
    </form></section>;
}
