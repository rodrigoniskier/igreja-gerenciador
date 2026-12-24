export const PROFILE_KEY = 'perfil-visual-v2';
export const defaultProfile = Object.freeze({ nome:'Minha igreja', gmail:'', subtitulo:'', endereco:'', concilio:'', secretario:'', cidade:'', primary:'#235d69', secondary:'#142b3a', accent:'#edbd63', background:'#f2f5f7', layout:'sidebar', density:'normal', logo:'', banner:'' });
const safeHex = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value||'') ? value : fallback;
const safeImage = value => typeof value === 'string' && value.length < 5_000_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';
export function normalizeProfile(input = {}) {
  const result = {...defaultProfile};
  for (const key of ['nome','gmail','subtitulo','endereco','concilio','secretario','cidade']) {
    if (typeof input[key] === 'string') result[key] = input[key].trim().slice(0, 600);
  }
  result.nome ||= defaultProfile.nome;
  for (const key of ['primary','secondary','accent','background']) result[key] = safeHex(input[key], defaultProfile[key]);
  for (const key of ['logo','banner']) result[key] = safeImage(input[key]);
  result.layout = input.layout === 'top' ? 'top' : 'sidebar';
  result.density = input.density === 'compact' ? 'compact' : 'normal';
  return result;
}
export function textColor(hex) {
  const n = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=0.04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
  const l = .2126*n[0]+.7152*n[1]+.0722*n[2];
  return (l+.05)/.05 >= 1.05/(l+.05) ? '#000000' : '#ffffff';
}
export async function imageFromFile(file, maxWidth = 1600) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8*1024*1024) throw new Error('Escolha uma imagem PNG, JPG ou WebP de até 8 MB.');
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxWidth/image.width, 1500/image.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width*scale));
    canvas.height = Math.max(1, Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    // Safari não gera WebP e devolve PNG; para fotos grandes, usa JPEG.
    let encoded = canvas.toDataURL('image/webp',0.88);
    if (!encoded.startsWith('data:image/webp') && encoded.length > 700_000) {
      const context = canvas.getContext('2d');
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
      encoded = canvas.toDataURL('image/jpeg',0.86);
    }
    if (!safeImage(encoded)) throw new Error('Não foi possível reduzir esta imagem.');
    return encoded;
  } finally { image.close(); }
}
