import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
/** Mostra listas longas aos poucos. Na impressão, todas as linhas aparecem. */
const PAGE = 100;
function usePrinting() {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const on = () => flushSync(() => setPrinting(true)), off = () => setPrinting(false);
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); };
  }, []);
  return printing;
}
export default function Paged({ rows, children, label = 'registros' }) {
  const [limit, setLimit] = useState(PAGE);
  const printing = usePrinting();
  const visible = printing ? rows : rows.slice(0, limit);
  return <>
    {children(visible)}
    {rows.length > visible.length && <div className="paged-more no-print">
      <span>Mostrando {visible.length} de {rows.length} {label}.</span>
      <button type="button" className="btn-neutral" onClick={() => setLimit(n => n + PAGE)}>Mostrar mais {Math.min(PAGE, rows.length - visible.length)}</button>
      <button type="button" className="btn-neutral" onClick={() => setLimit(Infinity)}>Mostrar todos</button>
    </div>}
  </>;
}
