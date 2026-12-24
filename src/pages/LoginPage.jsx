import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AUTH_KEY, makeVerifier, readVerifier, verifyPassword } from '../utils/localAuth';
export default function LoginPage({onLogin}) {
  const [mode]=useState(()=>{try{return localStorage.getItem(AUTH_KEY)?'verify':localStorage.getItem('app_password')!==null?'legacy':'new';}catch{return 'unavailable';}});
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const first=mode==='new';
  const handle=async e=>{
    e.preventDefault();if(busy)return;setBusy(true);setError('');
    try{
      if(mode==='unavailable')throw new Error('Armazenamento local indisponível. Abra o arquivo em um navegador compatível fora do modo privado.');
      if(first){
        if(password.length<12||!password.trim())throw new Error('Use pelo menos 12 caracteres.');
        if(password!==confirm)throw new Error('As senhas não coincidem.');
        localStorage.setItem(AUTH_KEY,JSON.stringify(await makeVerifier(password)));
      }else if(mode==='legacy'){
        if(password!==localStorage.getItem('app_password')) throw new Error('Senha incorreta.');
        localStorage.setItem(AUTH_KEY,JSON.stringify(await makeVerifier(password)));
        localStorage.removeItem('app_password');
      }else if(!await verifyPassword(password,readVerifier()))throw new Error('Senha incorreta.');
      setPassword('');onLogin();
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  };
  return <div className="login-shell"><div className="login-brand"><ShieldCheck size={40}/><span>GESTÃO IGREJA</span><h1>Organização a serviço da comunidade.</h1><p>Secretaria, Escola Bíblica Dominical e planejamento financeiro em um só lugar.</p><small>Versão portátil · Dados no dispositivo</small></div>
    <div className="login-form"><h2>{first?'Crie a senha local':'Acesse o sistema'}</h2><p>{first?'Defina uma senha de acesso para este navegador. Ela não é sua senha do Google.':'Digite a senha local cadastrada.'}</p>
    <form onSubmit={handle}><label>Senha local<input autoFocus type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete={first?'new-password':'current-password'}/></label>{first&&<label>Confirme a senha<input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={12} required autoComplete="new-password"/></label>}
      <button className="btn-save" type="submit" disabled={busy}>{busy?'Aguarde…':first?'Criar senha e continuar':'Entrar'}</button>
    </form>{error&&<p role="alert" className="error">{error}</p>}<p className="security-note">Esta senha bloqueia a interface; não criptografa o banco local nem protege contra alguém com acesso ao perfil do navegador. Use conta de computador restrita, disco criptografado e backups criptografados. Guarde sua senha; não há recuperação automática.</p></div>
  </div>;
}
