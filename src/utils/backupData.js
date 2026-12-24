import { sanitizeFields } from './fields.js';
import { BACKUP_VERSION, MAX_BACKUP_BYTES } from './backupCrypto.js';

export const TABLE_NAMES = Object.freeze([
  'membros', 'tesouraria', 'atividades', 'atas', 'ebd', 'configuracoes',
  'ebdClasses', 'ebdAlunos', 'ebdAulas', 'orcamentos',
]);
export const LEGACY_TABLES = Object.freeze(['membros', 'tesouraria', 'atividades', 'atas', 'ebd']);

const tableSet = new Set(TABLE_NAMES);
const stringIds = new Set(['configuracoes', 'orcamentos']);
const deniedKeys = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_TOTAL_ROWS = 200000;
const MAX_DEPTH = 16;
function fail(message) { throw new Error(message); }
function plain(value) { return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype; }

function validateJsonValue(value, level = 0) {
  if (level > MAX_DEPTH) fail('Estrutura do backup profunda demais.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) {
    for (const item of value) validateJsonValue(item, level + 1);
    return;
  }
  if (!plain(value)) fail('O backup contém um valor não suportado.');
  for (const key of Object.keys(value)) {
    if (deniedKeys.has(key)) fail('Campo reservado encontrado no backup.');
    validateJsonValue(value[key], level + 1);
  }
}

function validateRecords(tables) {
  let total = 0;
  for (const [name, records] of Object.entries(tables)) {
    if (!tableSet.has(name) || !Array.isArray(records)) fail('Tabela inválida: ' + name);
    total += records.length;
    if (total > MAX_TOTAL_ROWS) fail('Quantidade de registros acima do limite de segurança.');
    const ids = new Set();
    for (const record of records) {
      if (!plain(record)) fail('Registro inválido em ' + name);
      validateJsonValue(record);
      const { id } = record;
      const valid = stringIds.has(name) ? typeof id === 'string' && id.trim().length > 0 && id.length <= 500
                                        : Number.isSafeInteger(id) && id > 0;
      if (!valid || ids.has(id)) fail('Identificador inválido ou duplicado em ' + name);
      ids.add(id);
      if (name === 'configuracoes') {
        if (id === 'perfil-visual-v2' && !plain(record.profile)) fail('Perfil visual inválido no backup.');
        if (LEGACY_TABLES.includes(id) && !Array.isArray(record.fields)) fail('Configuração do formulário inválida: ' + id);
      }

    }
  }
}

/** Campos repetidos ou incompletos, aceitos pela versão original, não podem impedir o backup nem a restauração. */
function repairConfigs(tables) {
  if (!Array.isArray(tables.configuracoes)) return tables;
  return {...tables, configuracoes: tables.configuracoes.map(r => plain(r) && Array.isArray(r.fields) ? {...r, fields: sanitizeFields(r.fields)} : r)};
}

export async function snapshotBackup(db) {
  const tables = {};
  await db.transaction('r', TABLE_NAMES.map(name => db.table(name)), async () => {
    for (const name of TABLE_NAMES) tables[name] = await db.table(name).toArray();
  });
  // Serialize first, normalizing undefined/date values from existing IndexedDB.
  // Runtime records are persisted exactly as represented in JSON, not as code.
  return prepareRestore(JSON.parse(JSON.stringify({ version: BACKUP_VERSION, createdAt: new Date().toISOString(), tables })), false).payload;
}

export function parseBackupText(text) {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_BYTES) fail('Arquivo grande demais.');
  try {
    const value = JSON.parse(text);
    if (!plain(value)) fail('Estrutura inválida.');
    return value;
  } catch {
    fail('Arquivo JSON inválido ou corrompido.');
  }
}

export function prepareRestore(data, legacy) {
  if (!plain(data)) fail('Estrutura de backup inválida.');
  let tables;
  let createdAt;
  if (legacy) {
    // Only recognize the actual legacy layout, not arbitrary JSON.
    if (!LEGACY_TABLES.every(name => Object.hasOwn(data, name))) fail('O arquivo não contém todas as tabelas do backup legado.');
    const accepted = new Set([...TABLE_NAMES, 'date']);
    if (Object.keys(data).some(key => !accepted.has(key))) fail('Campos desconhecidos no backup legado.');
    tables = {};
    for (const name of TABLE_NAMES) if (Object.hasOwn(data, name)) tables[name] = data[name];
    createdAt = typeof data.date === 'string' ? data.date : null;
  } else {
    if (data.version !== BACKUP_VERSION || !plain(data.tables) ||
        !TABLE_NAMES.every(name => Object.hasOwn(data.tables, name)) ||
        Object.keys(data.tables).length !== TABLE_NAMES.length) fail('Backup incompleto ou de versão incompatível.');
    tables = data.tables;
    createdAt = data.createdAt;
    if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))) fail('Data de criação do backup inválida.');
  }
  tables = repairConfigs(tables);
  validateRecords(tables);
  // Validate relations in the new EBD tables if all three are present.
  if (tables.ebdClasses && tables.ebdAlunos && tables.ebdAulas) {
    const classes = new Set(tables.ebdClasses.map(r => r.id));
    const classDates = new Set();
    for (const student of tables.ebdAlunos) {
      if (!classes.has(student.classeId)) fail('Aluno associado a uma classe inexistente.');
    }
    for (const lesson of tables.ebdAulas) {
      if (!classes.has(lesson.classeId) || typeof lesson.data !== 'string' || !lesson.data) fail('Aula sem classe ou data válida.');
      const key = JSON.stringify([lesson.classeId, lesson.data]);
      if (classDates.has(key)) fail('Aulas duplicadas para a mesma classe e data.');
      classDates.add(key);
      if (!Array.isArray(lesson.matriculadosIds) || !Array.isArray(lesson.presentesIds)) fail('Lista de presença inválida.');
      const enrolled = new Set(lesson.matriculadosIds);
      if (enrolled.size !== lesson.matriculadosIds.length || new Set(lesson.presentesIds).size !== lesson.presentesIds.length ||
          lesson.matriculadosIds.some(id => !Number.isSafeInteger(id) || id <= 0) ||
          lesson.presentesIds.some(id => !enrolled.has(id))) fail('Lista de presença inconsistente.');
      // Snapshots may legitimately contain former students no longer in the active listing.
    }
  }
  const included = TABLE_NAMES.filter(name => Object.hasOwn(tables, name));
  return {
    payload: { version: BACKUP_VERSION, createdAt, tables },
    legacy,
    included,
    preserved: TABLE_NAMES.filter(name => !included.includes(name)),
    counts: included.map(name => ({ name, count: tables[name].length })),
  };
}

export async function restoreBackup(db, candidate) {
  // Revalidate just before touching the database; all replacements use one transaction.
  const normalized = candidate.legacy
    ? prepareRestore({ ...candidate.payload.tables, date: candidate.payload.createdAt }, true)
    : prepareRestore(candidate.payload, false);
  const tables = normalized.included.map(name => db.table(name));
  await db.transaction('rw', tables, async () => {
    for (const name of normalized.included) {
      const table = db.table(name);
      const records = normalized.payload.tables[name];
      await table.clear();
      if (records.length) await table.bulkAdd(records);
    }
  });
}
