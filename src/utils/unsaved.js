import { useEffect, useId } from 'react';
/** Evita perder o que foi digitado ao trocar de página, bloquear ou fechar a aba. */
const pending = new Set();
export const hasUnsaved = () => pending.size > 0;
export const confirmLeave = () => !pending.size || window.confirm('Há informações digitadas que ainda não foram salvas. Sair e perder o que foi digitado?');
export function useUnsaved(dirty) {
  const id = useId();
  useEffect(() => {
    if (dirty) pending.add(id); else pending.delete(id);
    return () => { pending.delete(id); };
  }, [dirty, id]);
}
export function useCloseWarning() {
  useEffect(() => {
    const warn = e => { if (pending.size) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
}
