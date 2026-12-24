/** Lembra a data do último backup gerado neste navegador. Não confirma que o arquivo chegou ao Drive. */
const KEY = 'gestao-igreja-ultimo-backup';
export const REMIND_AFTER_DAYS = 7;
export function markBackup(now = new Date()) {
  try { localStorage.setItem(KEY, now.toISOString()); } catch { /* o lembrete é só uma ajuda */ }
}
export function daysSinceBackup(now = new Date()) {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { return null; }
  const time = Date.parse(saved ?? '');
  return Number.isNaN(time) ? null : Math.max(0, Math.floor((now - time) / 86400000));
}
export function lastBackupLabel(now = new Date()) {
  const days = daysSinceBackup(now);
  if (days === null) return 'Nenhum backup foi gerado neste navegador desde a versão 2.1.';
  return days === 0 ? 'Último backup gerado neste navegador: há menos de um dia.' : `Último backup gerado neste navegador: há ${days} ${days === 1 ? 'dia' : 'dias'}.`;
}
