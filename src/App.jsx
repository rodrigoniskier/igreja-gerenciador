import { useState, useEffect, useMemo, useCallback } from 'react';
import { HashRouter as Router, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import ModulePage from './pages/ModulePage';
import BackupPage from './pages/BackupPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';
import MembersModule from './pages/MembersModule';
import ProfilePage from './pages/ProfilePage';
import EbdPage from './pages/EbdPage';
import TreasuryPage from './pages/TreasuryPage';
import ErrorBoundary from './components/ErrorBoundary';
import { db, defaultConfigs } from './db';
import { sanitizeFields } from './utils/fields';
import { confirmLeave, useCloseWarning } from './utils/unsaved';
import { daysSinceBackup, lastBackupLabel, REMIND_AFTER_DAYS } from './utils/backupReminder';
import { PROFILE_KEY, normalizeProfile, defaultProfile, textColor } from './utils/profile';
import { Users, Wallet, Calendar, BookOpen, Book, Cloud, Settings, LogOut, Home, Palette, ArrowRight } from 'lucide-react';

const navs = [
  ['/','Visão geral',Home,'Acompanhe os recursos da sua igreja.'],
  ['/membros','Secretaria',Users,'Cadastros e relatórios de membros.'],
  ['/tesouraria','Tesouraria',Wallet,'Movimentações, relatórios e orçamento.'],
  ['/ebd','Escola Bíblica Dominical',BookOpen,'Classes, alunos e frequência.'],
  ['/atividades','Atividades',Calendar,'Eventos e responsáveis.'],
  ['/atas','Livro de atas',Book,'Registros e minutas em Word.'],
  ['/identidade','Identidade visual',Palette,'Personalize sua igreja.'],
  ['/configuracoes','Campos e importação',Settings,'Adapte os formulários.'],
  ['/backup','Backup e restauração',Cloud,'Proteja e transporte suas informações.']
];

const guard = e => { if (!confirmLeave()) e.preventDefault(); };
function PageBoundary({children}) {
  const {pathname} = useLocation();
  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>;
}
// O NavLink da biblioteca não reconhece a página atual em arquivos abertos do disco C: no Firefox.
function MenuLink({to,children}) {
  const active = useLocation().pathname === to;
  return <Link to={to} onClick={guard} className={'nav-item'+(active?' active':'')} aria-current={active?'page':undefined}>{children}</Link>;
}
function Dashboard({profile}) {
  const counts=useLiveQuery(async()=>{
    const [membros,classes,aulas,tesouraria,atividades]=await Promise.all([db.membros.count(),db.ebdClasses.count(),db.ebdAulas.count(),db.tesouraria.count(),db.atividades.count()]);
    return {membros,classes,aulas,tesouraria,atividades};
  },[]);
  const days=daysSinceBackup();
  const remind=counts&&counts.membros+counts.aulas+counts.tesouraria+counts.atividades>0&&(days===null||days>=REMIND_AFTER_DAYS);
  return <div className="page-container">{remind&&<div className="backup-reminder" role="status"><span>{lastBackupLabel()} Os dados ficam só neste navegador.</span><Link className="text-link" to="/backup">Fazer backup agora</Link></div>}<div className="hero" style={profile.banner?{backgroundImage:'linear-gradient(90deg,rgba(10,25,35,.91),rgba(10,25,35,.45)), url('+profile.banner+')'}:{}}>
      <p className="eyebrow">Painel administrativo · Gestão Igreja</p><h2>{profile.nome}</h2><p>{profile.subtitulo||'Organize, acompanhe e planeje.'}</p><Link className="hero-link" to="/ebd">Acessar Escola Bíblica <ArrowRight size={17}/></Link></div>
    <div className="metric-grid">{[['Membros',counts?.membros,Users],['Classes EBD',counts?.classes,BookOpen],['Aulas registradas',counts?.aulas,Calendar],['Lançamentos',counts?.tesouraria,Wallet]].map(([label,count,Icon])=><div className="metric-card" key={label}><Icon size={22}/><small>{label}</small><strong>{count??'—'}</strong></div>)}</div>
    <h3>O que você deseja fazer?</h3><div className="home-grid">{navs.slice(1).map(([to,label,Icon,description])=><Link className="home-card" to={to} key={to}><Icon size={24}/><div><strong>{label}</strong><p>{description}</p></div><ArrowRight size={16}/></Link>)}</div>
    <div className="section-box" style={{marginTop:22}}><h3>Proteja o trabalho da comunidade</h3><p>Crie backups criptografados periodicamente e verifique a restauração em um perfil separado. As informações deste painel ficam no navegador; não são sincronizadas automaticamente.</p><Link className="text-link" to="/backup">Ir para backup e restauração</Link></div>
  </div>;
}
export default function App(){
  const [auth,setAuth]=useState(false);
  const [configs,setConfigs]=useState(defaultConfigs);
  const [profile,setProfile]=useState(defaultProfile);
  const [configured,setConfigured]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const loadConfigs=useCallback(async()=>{
    try{
      await db.open();
      const saved=await db.configuracoes.toArray();
      const newConfigs={...defaultConfigs};
      for(const row of saved)if(Object.hasOwn(defaultConfigs,row.id)&&Array.isArray(row.fields))newConfigs[row.id]=sanitizeFields(row.fields);
      const identity=saved.find(row=>row.id===PROFILE_KEY);
      setProfile(normalizeProfile(identity?.profile));
      setConfigured(Boolean(identity?.profile));
      setConfigs(newConfigs);setError('');
    }catch(e){setError('O banco local não pôde ser aberto. Verifique se o navegador permite IndexedDB para arquivos locais. '+e.message);}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{loadConfigs();},[loadConfigs]);
  useCloseWarning();
  // Pede ao navegador para não descartar o banco quando faltar espaço; se ele recusar, nada muda.
  useEffect(()=>{navigator.storage?.persist?.().catch(()=>{});},[]);
  const saveProfile=async next=>{
    const p=normalizeProfile(next);
    await db.configuracoes.put({id:PROFILE_KEY,profile:p});
    setProfile(p);setConfigured(true);
  };
  const fieldsForMinutes=useMemo(()=>configs.atas.map(field=>{
    const map={concilio:profile.concilio||profile.nome,local:profile.endereco,assinatura_secretario:profile.secretario,cidade_data:profile.cidade?profile.cidade+', ':''};
    return Object.hasOwn(map,field.name)?{...field,defaultValue:map[field.name]}:field;
  }),[configs.atas,profile]);
  const theme={'--primary':profile.primary,'--on-primary':textColor(profile.primary),'--nav-bg':profile.secondary,'--on-nav':textColor(profile.secondary),'--accent':profile.accent,'--on-accent':textColor(profile.accent),'--bg-app':profile.background};
  if(!auth)return <LoginPage onLogin={()=>setAuth(true)}/>;
  if(loading)return <div className="section-box">Carregando…</div>;
  if(error)return <div className="section-box"><p role="alert">{error}</p><button onClick={loadConfigs} className="btn-save">Tentar novamente</button></div>;
  if(!configured)return <main className="setup-screen" style={theme}><ProfilePage profile={profile} onSave={saveProfile} onboarding/></main>;
  return <Router><div className={'app-layout layout-'+profile.layout+' density-'+profile.density} style={theme}>
    <aside className="sidebar">
      <Link to="/" className="brand" onClick={guard}>{profile.logo?<img src={profile.logo} alt="Logotipo da igreja"/>:<span className="brand-icon"><BookOpen size={25}/></span>}<div><strong>{profile.nome}</strong><small>Gestão Igreja</small></div></Link>
      <nav aria-label="Menu principal">{navs.map(([to,label,Icon])=><MenuLink key={to} to={to}><Icon size={19}/><span>{label}</span></MenuLink>)}</nav>
      <div className="spacer"/><button className="logout" onClick={()=>{if(confirmLeave())setAuth(false);}}><LogOut size={16}/> Bloquear</button>
    </aside>
    <main className="content"><div className="main-content"><PageBoundary><Routes>
      <Route path="/" element={<Dashboard profile={profile}/>}/>
      <Route path="/membros" element={<MembersModule fields={configs.membros}/>}/>
      <Route path="/tesouraria" element={<TreasuryPage fields={configs.tesouraria}/>}/>
      <Route path="/atividades" element={<ModulePage key="atividades" title="Atividades" tableName="atividades" fields={configs.atividades}/>}/>
      <Route path="/atas" element={<ModulePage key="atas" title="Livro de atas · minutas para revisão" tableName="atas" fields={fieldsForMinutes}/>}/>
      <Route path="/ebd" element={<EbdPage/>}/>
      <Route path="/identidade" element={<ProfilePage profile={profile} onSave={saveProfile}/>}/>
      <Route path="/configuracoes" element={<SettingsPage currentConfigs={configs} onUpdate={loadConfigs}/>}/>
      <Route path="/backup" element={<BackupPage profile={profile} onRestore={loadConfigs}/>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes></PageBoundary></div><footer>Gestão Igreja · versão portátil 2.1 · Desenvolvido por Rodrigo Niskier Ferreira Barbosa<br/><span>Dados mantidos neste navegador. Faça backup antes de trocar de computador.</span></footer></main>
  </div></Router>;
}
