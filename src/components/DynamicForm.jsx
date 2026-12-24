import { useId, useRef, useState } from 'react';
import { Save, XCircle, RotateCcw } from 'lucide-react';
import { useUnsaved } from '../utils/unsaved';

export default function DynamicForm(props) {
  // Reinicia somente quando outro registro ou outro conjunto de campos é aberto.
  return <RecordForm key={JSON.stringify([props.initialData?.id ?? 'new',props.fields])} {...props} />;
}

const startValues = (fields, initialData) => initialData ? {...initialData}
  : Object.fromEntries(fields.filter(f=>f.defaultValue!==undefined).map(f=>[f.name,f.defaultValue]));

function RecordForm({ fields, onSubmit, initialData, onCancel, saveLabel }) {
  const formId = useId();
  const [start] = useState(() => startValues(fields, initialData));
  const [formData, setFormData] = useState(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const dirty = Object.keys(formData).some(k => String(formData[k]??'') !== String(start[k]??''));
  useUnsaved(dirty && !saving);

  const setValue = (name, value) => setFormData(data => ({ ...data, [name]: value }));
  const handleChange = (e) => { setValue(e.target.name, e.target.value); if (error) setError(''); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (lock.current) return; // clique duplo não grava duas vezes
    const clean = {...formData};
    for (const field of fields) if (typeof clean[field.name]==='string') clean[field.name]=clean[field.name].trim();
    const missing = fields.find(f=>f.required && !String(clean[f.name]??'').trim());
    if (missing) {
      setError(`Preencha o campo "${missing.label}".`);
      document.getElementById(formId+missing.name)?.focus();
      return;
    }
    lock.current = true; setSaving(true); setError('');
    try { await onSubmit(clean); }
    catch (err) { setError('Não foi possível salvar: ' + (err?.message || err)); }
    finally { lock.current = false; setSaving(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="form-card">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
        {fields.map((field) => {
          const value = formData[field.name] ?? '';
          const common = { id: formId+field.name, name: field.name, value, onChange: handleChange, required: field.required };
          const options = field.options || [];
          return (
            <div key={field.name} className="form-group">
              <label htmlFor={common.id} style={{display: 'flex', justifyContent: 'space-between'}}>
                <span>{field.label}</span>
                {field.defaultValue && !initialData && <small style={{color:'#526574', fontWeight:'normal'}}>(Texto padrão carregado)</small>}
              </label>
              {field.type === 'select' ? (
                <select {...common}>
                  <option value="">Selecione...</option>
                  {/* Um valor antigo ou importado que não está na lista continua visível e não se perde ao salvar. */}
                  {value !== '' && !options.includes(value) && <option value={value}>{value} (valor atual)</option>}
                  {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea {...common} placeholder={field.placeholder || ''} rows={field.rows || 4} style={{ resize: 'vertical' }} />
              ) : (
                <input {...common} type={field.type} step={field.type === 'number' ? 'any' : undefined} max={field.type === 'date' ? '9999-12-31' : undefined} placeholder={field.placeholder || ''} />
              )}
            </div>
          );
        })}
      </div>

      {error && <p role="alert" className="error">{error}</p>}
      <div style={{ display: 'flex', gap: '10px', marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '15px' }}>
        <button type="submit" className="btn-save" style={{ flex: 1 }} disabled={saving}>
          {initialData ? <><RotateCcw size={18} /> Atualizar Registro</> : <><Save size={18} /> {saveLabel || 'Salvar Registro'}</>}
        </button>
        {initialData && (
          <button type="button" onClick={onCancel} className="btn-neutral"><XCircle size={18} /> Cancelar</button>
        )}
      </div>
    </form>
  );
}
