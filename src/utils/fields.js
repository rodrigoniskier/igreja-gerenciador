import { normalizedName } from './text.js';
/** Regras dos campos personalizados dos formulários. */
export const FIELD_TYPES = ['text','date','tel','number','textarea','select','email','url','time','datetime-local','checkbox'];
const reserved = new Set(['id','__proto__','constructor','prototype']);

export function fieldName(label, taken=[]) {
  let name = normalizedName(label).replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60);
  if (!name) return '';
  if (/^\d/.test(name) || reserved.has(name)) name = 'campo_'+name;
  const base=name; let n=2;
  while (taken.includes(name)) name = base+'_'+n++;
  return name;
}

/** A versão original aceitava campos repetidos ou incompletos; mantém o primeiro e descarta só o que não dá para usar. */
export function sanitizeFields(fields) {
  if (!Array.isArray(fields)) return null;
  const seen=new Set(), out=[];
  for (const field of fields) {
    if (!field || typeof field!=='object' || typeof field.name!=='string' || !field.name.trim()) continue;
    if (reserved.has(field.name) || seen.has(field.name)) continue;
    seen.add(field.name);
    const type = FIELD_TYPES.includes(field.type) ? field.type : 'text';
    const next = {...field, type, label: typeof field.label==='string' && field.label.trim() ? field.label : field.name};
    if (type==='select') next.options=(Array.isArray(field.options)?field.options:[]).filter(o=>typeof o==='string');
    out.push(next);
  }
  return out;
}
