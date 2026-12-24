import {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '../db';
import Paged from '../components/Paged';
import {byName} from '../utils/text';
import {moneyField} from '../utils/treasury';
import {saveSheets} from '../utils/sheet';
import {useUnsaved} from '../utils/unsaved';
import {localDay,normalizedName,makeLesson,lessonReport,filterReport,aggregateReport,personReport} from '../utils/ebd';

const cash = value => value == null ? '—' : Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? value.split('-').reverse().join('/') : (value||'—');
const freshClass = () => ({nome:'',professor:''});
const freshStudent = () => ({nome:'',classeId:''});
const freshLesson = () => ({classeId:'',data:localDay(),tema:'',visitantes:'0',biblias:'0',oferta:'0',presentesIds:[]});
const shown = n => n == null ? '—' : n;
const percentage = n => n == null ? '—' : n.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';

function TextField({label, ...props}) {
  return <label>{label}<input {...props}/></label>;
}
function ClassSelect({classes,value,onChange,required=true,includeInactive=false,placeholder='Selecione...'}){
  return <label>Classe<select aria-label="Classe" value={value} onChange={e=>onChange(e.target.value)} required={required}>
    <option value="">{placeholder}</option>
    {classes.filter(c=>includeInactive||c.ativa!==false||String(c.id)===String(value)).map(c=><option key={c.id} value={c.id}>{c.nome}{c.ativa===false?' (arquivada)':''}</option>)}
  </select></label>;
}

const table = rows => rows.length ? [Object.keys(rows[0]), ...rows.map(r=>Object.values(r))] : [['Nenhum registro no período']];
const saveWorkbook = (sheets,name) => saveSheets(name, sheets.map(([title,rows])=>[title,table(rows)]));
const empty = {classes:[],alunos:[],aulas:[],legacy:[]};
const changed = (now,start) => now!==start && JSON.stringify(now)!==JSON.stringify(start);

export default function EbdPage(){
  const dataset=useLiveQuery(async()=>db.transaction('r',db.ebdClasses,db.ebdAlunos,db.ebdAulas,db.ebd,async()=>({
    classes:(await db.ebdClasses.toArray()).sort(byName),
    alunos:(await db.ebdAlunos.toArray()).sort(byName),
    aulas:await db.ebdAulas.toArray(),
    legacy:await db.ebd.toArray()
  })),[],null);
  const [tab,setTab]=useState('relatorio');
  const [classForm,setClassForm]=useState(freshClass);
  const [studentForm,setStudentForm]=useState(freshStudent);
  const [lesson,setLesson]=useState(freshLesson);
  const [starts,setStarts]=useState({classForm,studentForm,lesson});
  const openClass=next=>{setClassForm(next);setStarts(s=>({...s,classForm:next}));};
  const openStudent=next=>{setStudentForm(next);setStarts(s=>({...s,studentForm:next}));};
  const openLesson=next=>{setLesson(next);setStarts(s=>({...s,lesson:next}));};
  useUnsaved(changed(classForm,starts.classForm)||changed(studentForm,starts.studentForm)||changed(lesson,starts.lesson));
  const [studentFilter,setStudentFilter]=useState('');
  const [studentSearch,setStudentSearch]=useState('');
  const [filters,setFilters]=useState({classKey:'',source:'all',from:'',to:''});
  const [status,setStatus]=useState({message:'',error:false});
  const [busy,setBusy]=useState(false);
  const [showPeople,setShowPeople]=useState(false);
  const {classes,alunos,aulas,legacy}=dataset||empty;
  const activeClasses=useMemo(()=>classes.filter(c=>c.ativa!==false),[classes]);
  const classById=useMemo(()=>new Map(classes.map(c=>[c.id,c])),[classes]);
  const activeStudents=useMemo(()=>alunos.filter(a=>a.ativo!==false&&classById.get(a.classeId)&&classById.get(a.classeId).ativa!==false),[alunos,classById]);
  const enrolledCount=useMemo(()=>{const m=new Map();for(const a of alunos)if(a.ativo!==false)m.set(a.classeId,(m.get(a.classeId)||0)+1);return m;},[alunos]);
  const allRows=useMemo(()=>lessonReport(aulas,legacy,classes),[aulas,legacy,classes]);
  const rows=useMemo(()=>filterReport(allRows,filters),[allRows,filters]);
  const totals=useMemo(()=>aggregateReport(rows),[rows]);
  const people=useMemo(()=>showPeople?personReport(aulas,alunos,rows):[],[showPeople,aulas,alunos,rows]);
  const listed=useMemo(()=>{const term=normalizedName(studentSearch);return alunos.filter(a=>(!studentFilter||String(a.classeId)===studentFilter)&&normalizedName(a.nome).includes(term));},[alunos,studentFilter,studentSearch]);
  if(!dataset) return <section className="section-box"><p>Carregando Escola Bíblica...</p></section>;
  const update=(setter,key,value)=>setter(s=>({...s,[key]:value}));
  const action=async(fn,success)=>{
    if(busy)return;
    setBusy(true);setStatus({message:'',error:false});
    try{await fn(); setStatus({message:success,error:false});}
    catch(error){setStatus({message:error?.message || String(error),error:true});}
    finally{setBusy(false);}
  };
  const changeTab=next=>{setTab(next);setStatus({message:'',error:false});setShowPeople(false);};

  function saveClass(e){
    e.preventDefault();
    action(async()=>{
      const nome=classForm.nome.trim(), professor=classForm.professor.trim();
      if(!nome)throw new Error('Informe o nome da classe.');
      await db.transaction('rw',db.ebdClasses,async()=>{
        const all=await db.ebdClasses.toArray();
        if(all.some(c=>c.id!==classForm.id&&normalizedName(c.nome)===normalizedName(nome)))throw new Error('Já existe uma classe com esse nome, inclusive entre as arquivadas.');
        if(classForm.id){if(!await db.ebdClasses.update(classForm.id,{nome,professor}))throw new Error('Classe não localizada.');}
        else await db.ebdClasses.add({nome,professor,ativa:true});
      });
      openClass(freshClass());
    },'Classe salva.');
  }
  function toggleClass(c){
    const reactivate=c.ativa===false;
    if(!reactivate&&!window.confirm('Arquivar a classe? Matrículas e aulas serão preservadas, mas ela não aceitará novas aulas.'))return;
    action(()=>db.ebdClasses.update(c.id,{ativa:reactivate}),reactivate?'Classe reativada.':'Classe arquivada.');
  }
  function deleteClass(c){
    if(!window.confirm('Excluir esta classe sem histórico?'))return;
    action(()=>db.transaction('rw',db.ebdClasses,db.ebdAlunos,db.ebdAulas,async()=>{
      if(await db.ebdAlunos.where('classeId').equals(c.id).count()||await db.ebdAulas.where('classeId').equals(c.id).count())
        throw new Error('A classe tem matrículas ou aulas. Arquive em vez de excluir.');
      await db.ebdClasses.delete(c.id); if(classForm.id===c.id)openClass(freshClass());
    }),'Classe excluída.');
  }
  function saveStudent(e){
    e.preventDefault();
    action(async()=>{
      const nome=studentForm.nome.trim(), classeId=Number(studentForm.classeId);
      if(!nome||!Number.isSafeInteger(classeId)||classeId<=0)throw new Error('Informe nome e classe.');
      await db.transaction('rw', db.ebdClasses,db.ebdAlunos,async()=>{
        const c=await db.ebdClasses.get(classeId);
        if(!c||c.ativa===false)throw new Error('Selecione uma classe ativa.');
        const peers=await db.ebdAlunos.where('classeId').equals(classeId).toArray();
        if(peers.some(a=>a.id!==studentForm.id&&normalizedName(a.nome)===normalizedName(nome)))throw new Error('Já há matrícula com esse nome nesta classe. Confira as matrículas inativas; use um identificador adicional se forem homônimos.');
        if(studentForm.id){if(!await db.ebdAlunos.update(studentForm.id,{nome,classeId}))throw new Error('Matrícula não localizada.');}
        else await db.ebdAlunos.add({nome,classeId,ativo:true});
      });
      openStudent({...freshStudent(),classeId:String(classeId)});
    },'Matrícula salva.');
  }
  function toggleStudent(student){
    action(()=>db.transaction('rw',db.ebdClasses,db.ebdAlunos,async()=>{
      const active=student.ativo===false;
      if(active && (await db.ebdClasses.get(student.classeId))?.ativa===false)throw new Error('Reative a classe primeiro.');
      await db.ebdAlunos.update(student.id,{ativo:active});
    }),student.ativo===false?'Matrícula reativada.':'Matrícula inativada; histórico mantido.');
  }
  function deleteStudent(student){
    if(!window.confirm('Excluir matrícula sem histórico?'))return;
    action(()=>db.transaction('rw',db.ebdAlunos,db.ebdAulas,async()=>{
      const records=await db.ebdAulas.toArray();
      if(records.some(a=>(a.matriculadosIds||[]).includes(student.id)))throw new Error('Há histórico de chamada. Inative a matrícula para preservá-lo.');
      await db.ebdAlunos.delete(student.id);
      if(studentForm.id===student.id)openStudent(freshStudent());
    }),'Matrícula excluída.');
  }

  const chosenClass=classes.find(c=>String(c.id)===String(lesson.classeId));
  const roster=lesson.id?(lesson.matriculadosIds||[]).map(id=>({id,nome:lesson.nomes?.[id]||alunos.find(a=>a.id===id)?.nome||'Aluno #'+id})):alunos.filter(a=>a.classeId===Number(lesson.classeId)&&a.ativo!==false);
  const selectedIds=new Set(lesson.presentesIds);
  const setPresent=(id,checked)=>setLesson(s=>({...s,presentesIds:checked?[...new Set([...s.presentesIds,id])]:s.presentesIds.filter(i=>i!==id)}));
  function editLesson(a){
    if(changed(lesson,starts.lesson)&&!window.confirm('Há uma chamada preenchida e não salva. Descartar?'))return;
    changeTab('chamada');
    openLesson({...a,classeId:String(a.classeId),presentesIds:[...(a.presentesIds||[])],oferta:moneyField(a.oferta??0)});
  }
  function saveLesson(e){
    e.preventDefault();
    if(!lesson.id&&chosenClass&&legacy.some(a=>a.data===lesson.data&&normalizedName(a.classe)===normalizedName(chosenClass.nome))
      &&!window.confirm('Existe registro agregado antigo desta classe/data. A nova chamada ficará separada nos relatórios para evitar somas indevidas. Continuar?'))return;
    action(async()=>{
      await db.transaction('rw',db.ebdClasses,db.ebdAlunos,db.ebdAulas,async()=>{
        const classeId=Number(lesson.classeId);
        const cls=await db.ebdClasses.get(classeId);
        if(!cls)throw new Error('Classe não localizada.');
        if(!lesson.id&&cls.ativa===false)throw new Error('A classe está arquivada.');
        const duplicate=await db.ebdAulas.where('[classeId+data]').equals([classeId,lesson.data]).first();
        if(duplicate&&duplicate.id!==lesson.id)throw new Error('Já existe uma chamada desta classe nesta data. Edite-a no relatório.');
        let snapshot, previous;
        if(lesson.id){
          previous=await db.ebdAulas.get(lesson.id);
          if(!previous||previous.classeId!==classeId||previous.data!==lesson.data)throw new Error('Chamada não localizada ou modificada. Abra-a de novo.');
          snapshot=(previous.matriculadosIds||[]).map(id=>({id,nome:previous.nomes?.[id]||alunos.find(a=>a.id===id)?.nome||'Aluno #'+id}));
        }else{
          snapshot=(await db.ebdAlunos.where('classeId').equals(classeId).toArray()).filter(a=>a.ativo!==false);
          if(snapshot.length!==roster.length||snapshot.some(a=>!roster.some(r=>r.id===a.id)))throw new Error('O cadastro da turma mudou. Confira a chamada e tente novamente.');
        }
        const record=makeLesson({...lesson,classeId,classeNome:previous?.classeNome||cls.nome,matriculadosIds:snapshot.map(a=>a.id),nomes:Object.fromEntries(snapshot.map(a=>[a.id,a.nome]))});
        if(lesson.id)await db.ebdAulas.update(lesson.id,record);
        else await db.ebdAulas.add(record);
      });
      openLesson(freshLesson());setTab('relatorio');
    },'Chamada salva. Consulte o relatório.');
  }
  function deleteLesson(id){
    if(window.confirm('Excluir esta chamada nominal e suas presenças? Faça backup antes.'))action(()=>db.ebdAulas.delete(id),'Chamada excluída.');
  }
  const invalidRange=filters.from&&filters.to&&filters.from>filters.to;
  function exportAggregate(){
    const summary=[
      {'Indicador':'Aulas nominais','Valor':totals.lessons},
      {'Indicador':'Matrículas por aula (soma)','Valor':totals.nominalEnrolled},
      {'Indicador':'Presenças de matriculados (soma)','Valor':totals.nominalPresent},
      {'Indicador':'Taxa nominal (%)','Valor':totals.rate==null?'Não calculada':Math.round(totals.rate*100)/100},
      {'Indicador':'Visitantes (soma)','Valor':totals.visitors},
      {'Indicador':'Ofertas EBD registradas (R$)','Valor':totals.offerings},
      {'Indicador':'Aulas históricas agregadas','Valor':totals.legacyLessons},
      {'Indicador':'Presenças históricas informadas (não somadas às nominais)','Valor':totals.legacyPresent},
      {'Indicador':'Ofertas históricas informadas (R$)','Valor':totals.legacyOfferings},
      {'Indicador':'Registros históricos com lacunas','Valor':totals.legacyIncomplete}
    ];
    const format=r=>({'Data':r.data,'Classe':r.classe,'Tema':r.tema,'Matriculados':r.matriculados??'Não informado','Presentes':r.presentes??'Não informado','Visitantes':r.visitantes??'Não informado','Bíblias':r.biblias??'Não informado','Oferta (R$)':r.oferta??'Não informado'});
    saveWorkbook([['Indicadores',summary],['Chamadas nominais',rows.filter(r=>r.source==='nominal').map(format)],['Histórico agregado',rows.filter(r=>r.source==='legado').map(format)]],'EBD-relatorio-'+localDay());
  }
  function exportPeople(){
    if(!window.confirm('O arquivo conterá nomes e frequência religiosa. Guarde-o em local privado, com acesso restrito. Exportar?'))return;
    saveWorkbook([['Frequência nominal',people.map(p=>({'Aluno':p.nome,'Classe':p.classe,'Aulas elegíveis':p.aulas,'Presenças':p.presencas,'Ausências':p.ausencias,'Frequência (%)':Math.round(p.frequencia*100)/100}))]],'EBD-frequencia-privada-'+localDay());
  }
  function startClass(c){
    if(changed(lesson,starts.lesson)&&!window.confirm('Há uma chamada preenchida e não salva. Descartar?'))return;
    openLesson({...freshLesson(),classeId:String(c.id)});changeTab('chamada');
  }

  return <div className="page-container ebd-page">
    <style>{`
      .ebd-page .ebd-tabs,.ebd-page .ebd-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 16px}
      .ebd-page .ebd-tabs button[aria-current="page"]{background:var(--primary,#2563eb);color:white}
      .ebd-page .ebd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px;align-items:start}
      .ebd-page .ebd-grid label{min-width:0}
      .ebd-page .ebd-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:12px;margin:15px 0}
      .ebd-page .ebd-metric{padding:13px;background:var(--surface,#fff);border:1px solid #cbd5e1;border-radius:10px;overflow-wrap:anywhere}
      .ebd-page .ebd-metric strong{display:block;font-size:1.3rem;margin-top:8px;color:var(--text-main,#334155)}
      .ebd-page .ebd-roster{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px;margin:14px 0}
      .ebd-page .ebd-roster label{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid #cbd5e1;border-radius:6px;overflow-wrap:anywhere}
      .ebd-page input[type=checkbox]{width:20px;height:20px;flex:0 0 20px}
      .ebd-page button{white-space:normal;text-transform:none;font-size:.9rem;min-height:40px;padding:8px 12px;box-shadow:none}
      .ebd-page .ebd-muted{font-size:.9rem;color:var(--text-main,#475569)}
      .ebd-page .ebd-error{color:#9f1239;background:#fff1f2;padding:12px;border-radius:8px}
      .ebd-page .ebd-success{color:#166534;background:#f0fdf4;padding:12px;border-radius:8px}
      .ebd-page .ebd-table td,.ebd-page .ebd-table th{padding:10px;vertical-align:top;overflow-wrap:anywhere}
      .ebd-page .ebd-row-actions{display:flex;gap:5px;flex-wrap:wrap;min-width:135px}
      @media print{.ebd-page .ebd-tabs,.ebd-page .ebd-print-hide,.ebd-page button{display:none!important}.ebd-page .section-box{box-shadow:none}.ebd-page .table-responsive{overflow:visible}.ebd-page{width:100%;max-width:none}}
    `}</style>
    <h2>Escola Bíblica (EBD)</h2>
    <p>Organize classes, matrículas, chamadas e indicadores. Dados históricos agregados permanecem preservados.</p>
    <nav className="ebd-tabs" aria-label="Módulos EBD">
      {[['relatorio','Visão e relatórios'],['classes','Classes'],['alunos','Matrículas'],['chamada','Chamada']].map(([id,label])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>changeTab(id)}>{label}</button>)}
    </nav>
    {status.message&&<p role={status.error?'alert':'status'} className={status.error?'ebd-error':'ebd-success'}>{status.message}</p>}
    {tab==='classes'&&<>
      <section className="section-box">
        <h3>{classForm.id?'Editar classe':'Cadastrar classe'}</h3>
        <form onSubmit={saveClass}>
          <div className="ebd-grid"><TextField label="Nome da classe" value={classForm.nome} onChange={e=>update(setClassForm,'nome',e.target.value)} maxLength={100} required/><TextField label="Professor(a) ou responsável (opcional)" value={classForm.professor} onChange={e=>update(setClassForm,'professor',e.target.value)} maxLength={150}/></div>
          <div className="ebd-actions"><button className="btn-save" disabled={busy}>Salvar classe</button>{classForm.id&&<button type="button" onClick={()=>openClass(freshClass())}>Cancelar</button>}</div>
        </form>
      </section>
      <section className="section-box">
        <h3>Classes ({activeClasses.length} ativas)</h3>
        <div className="table-responsive"><table className="ebd-table"><thead><tr><th>Nome</th><th>Responsável</th><th>Matrículas ativas</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
          {classes.map(c=><tr key={c.id}><td>{c.nome}</td><td>{c.professor||'—'}</td><td>{enrolledCount.get(c.id)||0}</td><td>{c.ativa===false?'Arquivada':'Ativa'}</td><td><div className="ebd-row-actions"><button disabled={busy} onClick={()=>openClass({id:c.id,nome:c.nome,professor:c.professor||''})}>Editar</button><button disabled={busy} onClick={()=>toggleClass(c)}>{c.ativa===false?'Reativar':'Arquivar'}</button>{c.ativa!==false&&<button disabled={busy} className="btn-save" onClick={()=>startClass(c)}>Chamada</button>}<button disabled={busy} className="btn-delete" onClick={()=>deleteClass(c)}>Excluir</button></div></td></tr>)}
          {!classes.length&&<tr><td colSpan="5">Cadastre a primeira classe para começar.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
    {tab==='alunos'&&<>
      <section className="section-box">
        <h3>{studentForm.id?'Editar matrícula':'Nova matrícula'}</h3>
        <p className="ebd-muted">Registre somente nome e classe. Não é necessário guardar documentos, telefone ou data de nascimento.</p>
        {!activeClasses.length?<p>Cadastre ou reative uma classe primeiro. <button onClick={()=>changeTab('classes')}>Classes</button></p>:
        <form onSubmit={saveStudent}>
          <div className="ebd-grid"><TextField label="Nome do aluno" required value={studentForm.nome} onChange={e=>update(setStudentForm,'nome',e.target.value)} maxLength={150}/><ClassSelect classes={classes} value={studentForm.classeId} onChange={v=>update(setStudentForm,'classeId',v)}/></div>
          <div className="ebd-actions"><button className="btn-save" disabled={busy}>Salvar matrícula</button>{studentForm.id&&<button type="button" onClick={()=>openStudent(freshStudent())}>Cancelar</button>}</div>
        </form>}
      </section>
      <section className="section-box">
        <h3>Matrículas ({activeStudents.length} ativas em classes ativas)</h3>
        <div className="ebd-grid"><ClassSelect classes={classes} required={false} includeInactive value={studentFilter} onChange={setStudentFilter} placeholder="Todas as classes"/><TextField label="Buscar pelo nome" value={studentSearch} onChange={e=>setStudentSearch(e.target.value)} type="search"/></div>
        <Paged key={studentFilter+'|'+studentSearch} rows={listed} label="matrículas">{list=><div className="table-responsive"><table className="ebd-table"><thead><tr><th>Nome</th><th>Classe</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
          {list.map(a=><tr key={a.id}><td>{a.nome}</td><td>{classById.get(a.classeId)?.nome||'—'}</td><td>{a.ativo===false?'Inativa':classById.get(a.classeId)?.ativa===false?'Classe arquivada':'Ativa'}</td><td><div className="ebd-row-actions"><button disabled={busy} onClick={()=>openStudent({id:a.id,nome:a.nome,classeId:String(a.classeId)})}>Editar/transferir</button><button disabled={busy} onClick={()=>toggleStudent(a)}>{a.ativo===false?'Reativar':'Inativar'}</button><button disabled={busy} className="btn-delete" onClick={()=>deleteStudent(a)}>Excluir</button></div></td></tr>)}
          {!listed.length&&<tr><td colSpan="4">{alunos.length?'Nenhuma matrícula encontrada.':'Nenhuma matrícula cadastrada.'}</td></tr>}
        </tbody></table></div>}</Paged>
      </section>
    </>}
    {tab==='chamada'&&<section className="section-box">
      <h3>{lesson.id?'Corrigir chamada registrada':'Registrar chamada'}</h3>
      <p className="ebd-muted">{lesson.id?'Classe, data e lista de matriculados originais permanecem fixas para preservar o histórico.':'Uma chamada por classe e dia. A lista de matriculados ativos do momento fica registrada nesta aula.'}</p>
      {!activeClasses.length&&!lesson.id?<p>Cadastre uma classe antes de registrar chamadas. <button onClick={()=>changeTab('classes')}>Classes</button></p>:
      <form onSubmit={saveLesson}>
        <div className="ebd-grid">
          {lesson.id?<p><b>Classe:</b> {chosenClass?.nome||lesson.classeNome} · <b>Data:</b> {dateLabel(lesson.data)}</p>:<>
            <ClassSelect classes={activeClasses} value={lesson.classeId} onChange={v=>setLesson(s=>({...s,classeId:v,presentesIds:[]}))}/>
            <TextField label="Data da aula" required type="date" max={localDay()} value={lesson.data} onChange={e=>update(setLesson,'data',e.target.value)}/>
          </>}
          <TextField label="Tema da lição (opcional)" value={lesson.tema||''} onChange={e=>update(setLesson,'tema',e.target.value)} maxLength={200}/>
        </div>
        {chosenClass&&<fieldset style={{border:'1px solid #cbd5e1',padding:'12px',borderRadius:'8px',minWidth:0}}>
          <legend>Presenças: {roster.filter(a=>selectedIds.has(a.id)).length} / {roster.length}</legend>
          <div className="ebd-actions"><button type="button" onClick={()=>update(setLesson,'presentesIds',roster.map(a=>a.id))}>Marcar todos</button><button type="button" onClick={()=>update(setLesson,'presentesIds',[])}>Desmarcar todos</button></div>
          <div className="ebd-roster">{roster.map(a=><label key={a.id}><input type="checkbox" checked={selectedIds.has(a.id)} onChange={e=>setPresent(a.id,e.target.checked)}/>{a.nome}</label>)}</div>
          {!roster.length&&<p>Nenhum aluno ativo nesta classe. Você pode cadastrar matrículas ou registrar somente visitantes.</p>}
        </fieldset>}
        <div className="ebd-grid" style={{marginTop:16}}>
          <TextField label="Visitantes (sem nome)" type="number" min="0" step="1" value={lesson.visitantes??''} onChange={e=>update(setLesson,'visitantes',e.target.value)}/>
          <TextField label="Quantidade de Bíblias" type="number" min="0" step="1" value={lesson.biblias??''} onChange={e=>update(setLesson,'biblias',e.target.value)}/>
          <TextField label="Oferta recebida na EBD (R$)" inputMode="decimal" placeholder="0,00" value={lesson.oferta??''} onChange={e=>update(setLesson,'oferta',e.target.value)}/>
        </div>
        <p className="ebd-muted">A oferta é um indicador da EBD, não um lançamento automático da tesouraria. Evite dupla contabilização.</p>
        <div className="ebd-actions"><button className="btn-save" disabled={busy||!chosenClass}>Salvar chamada</button><button type="button" onClick={()=>{openLesson(freshLesson());changeTab('relatorio');}}>Cancelar</button></div>
      </form>}
    </section>}
    {tab==='relatorio'&&<>
      <section className="section-box">
        <h3>Visão geral</h3>
        <p>{activeClasses.length} classes ativas · {activeStudents.length} alunos ativos em classes ativas</p>
        {!activeClasses.length&&<div className="ebd-actions"><button className="btn-save" onClick={()=>changeTab('classes')}>Começar: cadastrar classe</button></div>}
        <div className="ebd-grid ebd-print-hide">
          <label>Origem<select value={filters.source} onChange={e=>setFilters(s=>({...s,source:e.target.value,classKey:''}))}><option value="all">Todas (separadas)</option><option value="nominal">Chamadas nominais</option><option value="legado">Histórico agregado</option></select></label>
          <label>Classe<select value={filters.classKey} onChange={e=>update(setFilters,'classKey',e.target.value)}><option value="">Todas</option>{filters.source!=='legado'&&classes.map(c=><option key={'new:'+c.id} value={'new:'+c.id}>{c.nome} (nominal)</option>)}{filters.source!=='nominal'&&[...new Set(legacy.map(a=>a.classe||'Sem classe'))].sort().map(c=><option key={'old:'+c} value={'old:'+c}>{c} (histórico)</option>)}</select></label>
          <TextField label="De" type="date" value={filters.from} onChange={e=>update(setFilters,'from',e.target.value)}/>
          <TextField label="Até" type="date" value={filters.to} onChange={e=>update(setFilters,'to',e.target.value)}/>
        </div>
        {invalidRange&&<p role="alert" className="ebd-error">Data inicial posterior à final.</p>}
        <div className="ebd-actions ebd-print-hide"><button onClick={()=>setFilters({classKey:'',source:'all',from:'',to:''})}>Limpar filtros</button><button className="btn-excel" onClick={exportAggregate} disabled={invalidRange||!rows.length}>Exportar relatório Excel</button><button onClick={()=>window.print()} disabled={invalidRange}>Imprimir / PDF</button></div>
        <h3>Chamadas nominais no período</h3>
        <div className="ebd-summary">
          {[['Aulas',totals.lessons],['Presenças de matriculados',totals.nominalPresent],['Matrículas por aula',totals.nominalEnrolled],['Frequência',percentage(totals.rate)],['Visitantes',totals.visitors],['Ofertas da EBD',cash(totals.offerings)]].map(([name,value])=><div className="ebd-metric" key={name}>{name}<strong>{value}</strong></div>)}
        </div>
        <p className="ebd-muted">Frequência = somatório das presenças de matriculados ÷ somatório das matrículas registradas por aula. Visitantes não entram no cálculo. Os números são ocorrências, não pessoas únicas.</p>
        <h3>Histórico agregado (versão anterior)</h3>
        <div className="ebd-summary">
          {[['Aulas históricas',totals.legacyLessons],['Presentes informados',totals.legacyPresent],['Ofertas informadas',cash(totals.legacyOfferings)]].map(([name,value])=><div className="ebd-metric" key={name}>{name}<strong>{value}</strong></div>)}
        </div>
        <p className="ebd-muted">Não somamos o histórico aos indicadores nominais: não há lista de presenças nem distinção segura de visitantes. {totals.legacyIncomplete>0&&totals.legacyIncomplete+' registros históricos têm dados incompletos ou data inválida.'}</p>
      </section>
      <section className="section-box">
        <h3>Registros do período ({rows.length})</h3>
        <Paged rows={rows}>{list=><div className="table-responsive"><table className="ebd-table"><thead><tr><th>Data / classe</th><th>Tema</th><th>Matriculados</th><th>Presentes</th><th>Visitantes</th><th>Bíblias</th><th>Oferta</th><th className="ebd-print-hide">Ações</th></tr></thead><tbody>
          {list.map(r=><tr key={r.source+':'+r.id}><td>{dateLabel(r.data)}<br/>{r.classe}<br/><small>{r.source==='legado'?'Histórico agregado':'Nominal'}</small></td><td>{r.tema||'—'}</td><td>{shown(r.matriculados)}</td><td>{shown(r.presentes)}</td><td>{shown(r.visitantes)}</td><td>{shown(r.biblias)}</td><td>{cash(r.oferta)}</td><td className="ebd-print-hide">{r.source==='nominal'?<div className="ebd-row-actions"><button onClick={()=>{const a=aulas.find(a=>a.id===r.id);if(a)editLesson(a);}}>Editar</button><button className="btn-delete" disabled={busy} onClick={()=>deleteLesson(r.id)}>Excluir</button></div>:<small>Preservado</small>}</td></tr>)}
          {!rows.length&&<tr><td colSpan="8">Nenhum registro para os filtros atuais.</td></tr>}
        </tbody></table></div>}</Paged>
      </section>
      <section className="section-box">
        <h3>Frequência individual (restrita)</h3>
        <p className="ebd-muted">Mostra apenas chamadas nominais. Cada aluno é avaliado segundo a lista de matrícula registrada em cada aula, inclusive após transferência ou inativação. Evite expor estes dados pessoais que revelam participação religiosa.</p>
        <div className="ebd-actions ebd-print-hide"><button onClick={()=>setShowPeople(v=>!v)}>{showPeople?'Ocultar nomes':'Mostrar nomes'}</button>{showPeople&&<button className="btn-excel" disabled={!people.length||invalidRange} onClick={exportPeople}>Exportar frequência individual (restrito)</button>}</div>
        {showPeople&&<Paged rows={people} label="alunos">{list=><div className="table-responsive"><table className="ebd-table"><thead><tr><th>Nome</th><th>Classe</th><th>Aulas elegíveis</th><th>Presenças</th><th>Ausências</th><th>Frequência</th></tr></thead><tbody>{list.map(p=><tr key={p.id+':'+p.classe}><td>{p.nome}</td><td>{p.classe||'—'}</td><td>{p.aulas}</td><td>{p.presencas}</td><td>{p.ausencias}</td><td>{percentage(p.frequencia)}</td></tr>)}{!people.length&&<tr><td colSpan="6">Sem chamada nominal com alunos neste período.</td></tr>}</tbody></table></div>}</Paged>}
      </section>
    </>}
  </div>;
}
