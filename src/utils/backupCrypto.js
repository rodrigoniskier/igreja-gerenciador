// Backup portátil: toda a criptografia ocorre no dispositivo, sem upload.
export const BACKUP_FORMAT = 'gestao-igreja-backup';
export const BACKUP_VERSION = 2;
export const PBKDF2_ITERATIONS = 600000;
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;
export const MIN_PASSWORD_LENGTH = 12;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

function webCrypto() {
  const crypto = globalThis.crypto;
  if (!crypto?.subtle || !crypto.getRandomValues) {
    throw new Error('Criptografia indisponível neste navegador. Abra o aplicativo em um navegador moderno e seguro.');
  }
  return crypto;
}

function bytesToBase64(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 0x4000) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x4000)));
  }
  return btoa(chunks.join(''));
}

function base64ToBytes(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0 || value.length > MAX_BACKUP_BYTES * 1.4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('Arquivo de backup inválido ou grande demais.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const aad = encoder.encode(BACKUP_FORMAT + ':' + BACKUP_VERSION + ':PBKDF2-SHA256:AES-256-GCM');

async function deriveKey(password, salt) {
  const { subtle } = webCrypto();
  const raw = encoder.encode(password);
  try {
    const material = await subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
    return await subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  } finally {
    raw.fill(0);
  }
}

export function isEncryptedBackup(value) {
  return value?.format === BACKUP_FORMAT;
}

export async function encryptBackup(payload, password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || !password.trim()) throw new Error('Escolha uma senha de backup com pelo menos 12 caracteres.');
  const crypto = webCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(payload));
  if (plaintext.byteLength > MAX_BACKUP_BYTES * 0.70) throw new Error('Backup grande demais; reduza os arquivos de imagem ou divida o acervo.');
  try {
    const key = await deriveKey(password, salt);
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
      key,
      plaintext,
    ));
    return JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      algorithm: 'AES-256-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(ciphertext),
    });
  } finally {
    plaintext.fill(0);
  }
}

export async function decryptBackup(envelope, password) {
  if (typeof password !== 'string' || !password) throw new Error('Informe a senha deste backup.');
  if (!isEncryptedBackup(envelope) || envelope.version !== BACKUP_VERSION ||
      envelope.kdf !== 'PBKDF2-SHA256' || envelope.iterations !== PBKDF2_ITERATIONS ||
      envelope.algorithm !== 'AES-256-GCM') throw new Error('Formato, algoritmo ou versão de backup não suportado.');
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17) throw new Error('Cabeçalho do backup inválido.');
  const key = await deriveKey(password, salt);
  let plaintext;
  try {
    plaintext = new Uint8Array(await webCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
      key,
      ciphertext,
    ));
    return JSON.parse(decoder.decode(plaintext));
  } catch {
    throw new Error('Não foi possível abrir o backup: senha incorreta ou arquivo alterado/danificado.');
  } finally {
    plaintext?.fill(0);
  }
}
