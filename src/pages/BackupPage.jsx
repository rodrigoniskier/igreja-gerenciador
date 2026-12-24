import { useState } from 'react';
import { db } from '../db';
import { saveAs } from '../utils/download';
import { Download, Upload, LockKeyhole, Cloud, AlertTriangle, ExternalLink } from 'lucide-react';
import { decryptBackup, encryptBackup, isEncryptedBackup, MAX_BACKUP_BYTES, MIN_PASSWORD_LENGTH } from '../utils/backupCrypto.js';
import { localStamp } from '../utils/text';
import { markBackup, lastBackupLabel } from '../utils/backupReminder';
import { parseBackupText, prepareRestore, restoreBackup, snapshotBackup } from '../utils/backupData.js';

const labels = {
  membros: 'Secretaria / membros',
  tesouraria: 'Tesouraria / lançamentos',
  atividades: 'Atividades',
  atas: 'Livro de atas',
  ebd: 'EBD / histórico legado',
  configuracoes: 'Identidade e configurações',
  ebdClasses: 'EBD / classes',
  ebdAlunos: 'EBD / alunos',
  ebdAulas: 'EBD / aulas e presenças',
  orcamentos: 'Orçamentos',
};
const backupName = () => 'Gestao-Igreja-' + localStamp() + '.igreja.json';

export default function BackupPage({ profile, onRestore }) {
  const gmail = String(profile?.gmail || profile?.email || '').trim();
  const driveUrl = 'https://drive.google.com/drive/my-drive' + (gmail ? '?authuser=' + encodeURIComponent(gmail) : '');
  const canPick = typeof globalThis.showSaveFilePicker === 'function';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const announce = (message, error = false) => setStatus({ message, error });
  const resetImport = () => { setSelected(null); setPreview(null); setRestorePassword(''); setConfirmation(''); };

  async function exportBackup(mode) {
    if (busy) return;
    if (password.length < MIN_PASSWORD_LENGTH || !password.trim() || password !== confirmPassword) {
      announce('Informe uma senha exclusiva de backup com pelo menos 12 caracteres e repita-a corretamente.', true);
      return;
    }
    const filename = backupName();
    setBusy(true); setStatus(null);
    let handle;
    try {
      // This picker must run immediately on the user's click, before slow encryption.
      if (mode === 'folder') {
        handle = await globalThis.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'Backup criptografado da igreja', accept: { 'application/json': ['.json'] } }],
        });
      }
      const payload = await snapshotBackup(db);
      const encrypted = await encryptBackup(payload, password);
      const blob = new Blob([encrypted], { type: 'application/json' });
      if (handle) {
        const writer = await handle.createWritable();
        try { await writer.write(blob); await writer.close(); }
        catch (error) { await writer.abort().catch(() => {}); throw error; }
        markBackup();
        announce('Backup criptografado salvo no arquivo escolhido. Se estiver na pasta do Google Drive, confirme a sincronização no aplicativo ou site do Drive.');
      } else {
        saveAs(blob, filename);
        markBackup();
        announce('Download do backup criptografado solicitado. Confira o arquivo na pasta de downloads e salve-o no Drive cadastrado.');
      }
      setPassword(''); setConfirmPassword('');
    } catch (error) {
      if (error.name === 'AbortError') announce('Salvamento cancelado; seus dados não foram alterados.');
      else announce((error.message || 'Não foi possível criar o backup.') +
        (mode === 'folder' ? ' O arquivo escolhido pode ter ficado vazio; não o use. Você pode baixar o backup e enviá-lo manualmente ao Drive.' : ''), true);
    } finally { setBusy(false); }
  }

  async function chooseFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    resetImport(); setStatus(null); setBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('Arquivo acima do limite de 100 MB.');
      const parsed = parseBackupText(await file.text());
      const legacy = !isEncryptedBackup(parsed);
      if (legacy) prepareRestore(parsed, true); // reject unknown JSON before any preview
      setSelected({ filename: file.name, parsed, legacy });
      announce(legacy ? 'Backup legado sem criptografia encontrado. Confira o aviso abaixo antes de continuar.' : 'Arquivo criptografado selecionado. Informe a senha para conferir o conteúdo.');
    } catch (error) {
      announce(error.message || 'Não foi possível ler o backup.', true);
    } finally { setBusy(false); }
  }

  async function readPreview() {
    if (!selected || busy) return;
    setBusy(true); setStatus(null); setPreview(null); setConfirmation('');
    try {
      const data = selected.legacy ? selected.parsed : await decryptBackup(selected.parsed, restorePassword);
      setPreview(prepareRestore(data, selected.legacy));
      setRestorePassword('');
      announce('Backup validado para prévia. Nenhum dado foi substituído.');
    } catch (error) { announce(error.message || 'Não foi possível validar o backup.', true); }
    finally { setBusy(false); }
  }

  async function applyRestore() {
    if (!preview || confirmation !== 'SUBSTITUIR' || busy) return;
    setBusy(true); setStatus(null);
    try {
      await restoreBackup(db, preview);
    } catch (error) {
      announce('Restauração não concluída. Nenhuma substituição foi confirmada: ' + (error.message || 'erro de armazenamento'), true);
      setBusy(false); return;
    }
    resetImport();
    announce('Restauração concluída. As tabelas selecionadas foram substituídas; você pode voltar aos módulos para conferir os dados.');
    try { await onRestore?.(); }
    catch { announce('Restauração concluída, mas a identidade visual ainda não foi atualizada. Reabra o aplicativo para carregar as configurações restauradas.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="page-container">
      <h2>Backup e recuperação</h2>
      <p>Proteja seus dados, transfira para outro computador e mantenha a recuperação sob seu controle. O arquivo de backup inclui todos os módulos, imagens e configurações, sem depender de um servidor.</p>
      <div className="section-box">
        <h3><LockKeyhole size={20}/> Criar backup criptografado</h3>
        <p><strong>{lastBackupLabel()}</strong></p>
        <p>A senha do backup é independente da senha de acesso. Guarde-a em local seguro: não há recuperação de senha. Os dados são protegidos com AES-256-GCM e a chave é derivada com PBKDF2-SHA256. Isso protege o arquivo exportado; não substitui o bloqueio e a proteção do dispositivo.</p>
        <div className="form-group">
          <label htmlFor="backup-secret">Senha exclusiva do backup (mínimo 12 caracteres)</label>
          <input id="backup-secret" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} value={password} onChange={e => setPassword(e.target.value)} disabled={busy}/>
        </div>
        <div className="form-group">
          <label htmlFor="backup-secret-repeat">Repita a senha do backup</label>
          <input id="backup-secret-repeat" type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={busy}/>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-save" disabled={busy} onClick={() => exportBackup('download')}><Download size={18}/> Baixar backup protegido</button>
          {canPick && <button type="button" className="btn-save" disabled={busy} onClick={() => exportBackup('folder')}><Cloud size={18}/> Salvar em pasta escolhida</button>}
        </div>
      </div>
      <div className="section-box">
        <h3><Cloud size={20}/> Google Drive</h3>
        <p>{gmail ? <>Conta de referência: <strong>{gmail}</strong>.</> : 'Nenhuma conta Gmail foi configurada. Cadastre-a nas configurações da igreja.'}</p>
        <p>O aplicativo funciona offline e não solicita senha do Google. Para salvar na nuvem:</p>
        <ol>
          <li>Em um computador com Google Drive para computador, escolha uma pasta sincronizada usando o botão de salvar, se disponível. Verifique a sincronização.</li>
          <li>Em qualquer sistema, baixe o arquivo protegido, abra o Drive e faça o upload manual. Confira a conta ativa antes de enviar.</li>
          <li>Para restaurar, baixe o arquivo do Drive e selecione-o abaixo. Não compartilhe a pasta ou senha com pessoas não autorizadas.</li>
        </ol>
        <a className="btn-save" style={{ display: 'inline-flex', gap: 8, alignItems: 'center', padding: '10px 16px', borderRadius: 8, textDecoration: 'none' }} href={driveUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Abrir meu Google Drive</a>
        <p><small>O e-mail cadastrado é uma referência, não uma autenticação. Não há conexão automática, autorização OAuth nem confirmação de upload neste arquivo portátil.</small></p>
      </div>
      <div className="section-box" style={{ borderLeft: '4px solid #b45309' }}>
        <h3><Upload size={20}/> Restaurar dados</h3>
        <p>Antes de restaurar, faça um backup do estado atual. Na prévia, confira as tabelas e contagens. A substituição só ocorrerá quando você confirmar expressamente.</p>
        <label htmlFor="backup-file">Selecione um arquivo de backup</label>
        <input id="backup-file" type="file" accept=".json,application/json" disabled={busy} onChange={chooseFile}/>
        {selected && (
          <div style={{ marginTop: '16px' }}>
            <p><strong>Arquivo selecionado:</strong> {selected.filename}</p>
            {selected.legacy ? (
              <div role="note" style={{ padding: 12, background: '#fef3c7', color: '#78350f', borderRadius: 8 }}>
                <AlertTriangle size={18}/> Este é um backup legado sem criptografia. Só prossiga se reconhecer sua origem. Tabelas ausentes serão preservadas; registros antigos podem não conter informações novas, como vínculos ou configurações.
              </div>
            ) : (
              <div className="form-group">
                <label htmlFor="backup-restore-secret">Senha do arquivo de backup</label>
                <input id="backup-restore-secret" type="password" autoComplete="off" value={restorePassword} onChange={e => setRestorePassword(e.target.value)} disabled={busy}/>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              <button className="btn-save" type="button" disabled={busy || (!selected.legacy && !restorePassword)} onClick={readPreview}>{selected.legacy ? 'Validar backup legado' : 'Descriptografar e conferir'}</button>
              <button type="button" disabled={busy} onClick={() => { resetImport(); announce('Seleção cancelada.'); }}>Cancelar</button>
            </div>
          </div>
        )}
        {preview && (
          <div style={{ marginTop: 24 }}>
            <h3>Prévia de substituição</h3>
            {preview.payload.createdAt && <p>Criado em: {Number.isNaN(Date.parse(preview.payload.createdAt)) ? preview.payload.createdAt : new Date(preview.payload.createdAt).toLocaleString('pt-BR')}</p>}
            <div className="table-responsive">
              <table>
                <thead><tr><th>Dados a substituir</th><th>Registros no arquivo</th></tr></thead>
                <tbody>{preview.counts.map(row => <tr key={row.name}><td>{labels[row.name]}</td><td>{row.count}</td></tr>)}</tbody>
              </table>
            </div>
            {preview.preserved.length > 0 && <p><strong>Dados que permanecerão:</strong> {preview.preserved.map(name => labels[name]).join(', ')}.</p>}
            <p style={{ color: '#9a3412', fontWeight: 600 }}>A restauração apaga os registros atuais das tabelas listadas acima, inclusive tabelas vazias no arquivo. Esta operação não mescla dados. Faça um backup antes.</p>
            <label htmlFor="restore-confirm">Digite SUBSTITUIR para confirmar</label>
            <input id="restore-confirm" value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} autoComplete="off"/>
            <button type="button" className="btn-delete" style={{ marginTop: 12, padding: '12px 16px' }} disabled={busy || confirmation !== 'SUBSTITUIR'} onClick={applyRestore}>Restaurar e substituir dados</button>
          </div>
        )}
      </div>
      {busy && <p role="status" aria-live="polite">Processando no dispositivo. Aguarde...</p>}
      {status && <p role={status.error ? 'alert' : 'status'} style={{ background: status.error ? '#fef2f2' : '#ecfdf5', padding: 14, borderRadius: 8, color: status.error ? '#991b1b' : '#065f46', overflowWrap: 'anywhere' }}>{status.message}</p>}
    </div>
  );
}
