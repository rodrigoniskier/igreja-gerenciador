import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptBackup, decryptBackup, isEncryptedBackup, PBKDF2_ITERATIONS } from '../src/utils/backupCrypto.js';
import { TABLE_NAMES, LEGACY_TABLES, parseBackupText, prepareRestore, restoreBackup, snapshotBackup } from '../src/utils/backupData.js';

const pw = 'segredo-de-teste-321!';
const sampleTables = () => Object.fromEntries(TABLE_NAMES.map(name => [name, []]));
function sample() {
  const tables = sampleTables();
  tables.membros.push({ id: 1, nome: 'Pessoa fictícia', cargo: 'Membro' });
  tables.configuracoes.push({ id: 'profile', gmail: 'igreja@example.invalid', cor: '#345678', logo: 'data:image/png;base64,AA==' });
  tables.ebdClasses.push({ id: 1, nome: 'Classe A', ativa: true });
  tables.ebdAlunos.push({ id: 2, classeId: 1, nome: 'Aluno fictício', ativo: true });
  tables.ebdAulas.push({ id: 3, classeId: 1, data: '2026-12-20', matriculadosIds: [2], presentesIds: [2] });
  tables.orcamentos.push({ id: '2027', ano: 2027 });
  return { version: 2, createdAt: '2026-12-24T12:00:00Z', tables };
}
test('backup completo inclui 10 tabelas e identidade visual; criptografa sem expor dados', async () => {
  const source = sample();
  const raw = await encryptBackup(source, pw);
  assert.ok(!raw.includes('Pessoa fictícia'));
  assert.ok(!raw.includes('igreja@example.invalid'));
  assert.ok(!raw.includes(pw));
  const envelope = parseBackupText(raw);
  assert.equal(isEncryptedBackup(envelope), true);
  assert.equal(envelope.iterations, PBKDF2_ITERATIONS);
  assert.deepEqual(await decryptBackup(envelope, pw), source);
  assert.equal(prepareRestore(source, false).counts.length, 10);
});
test('cada criptografia tem salt/iv próprios; senha errada e alteração de bytes são rejeitadas', async () => {
  const raw1 = JSON.parse(await encryptBackup(sample(), pw));
  const raw2 = JSON.parse(await encryptBackup(sample(), pw));
  assert.notEqual(raw1.salt, raw2.salt);
  assert.notEqual(raw1.iv, raw2.iv);
  await assert.rejects(decryptBackup(raw1, 'senha incorreta'), /senha incorreta|alterado/);
  raw1.ciphertext = (raw1.ciphertext[0] === 'A' ? 'B' : 'A') + raw1.ciphertext.slice(1);
  await assert.rejects(decryptBackup(raw1, pw), /senha incorreta|alterado/);
  await assert.rejects(decryptBackup({ ...raw2, iterations: 1 }, pw), /não suportado/);
  await assert.rejects(encryptBackup(sample(), 'curta'), /12 caracteres/);
});
test('rejeita backup incompleto, IDs repetidos, tabela desconhecida, presença inconsistente e campos reservados', () => {
  const missing = sample(); delete missing.tables.atas;
  assert.throws(() => prepareRestore(missing, false), /incompleto/);
  const duplicate = sample(); duplicate.tables.membros.push({ id: 1, nome: 'Duplicata' });
  assert.throws(() => prepareRestore(duplicate, false), /duplicado/);
  const unknown = sample(); unknown.tables.fantasma = [];
  assert.throws(() => prepareRestore(unknown, false), /incompleto/);
  const invalidPresence = sample(); invalidPresence.tables.ebdAulas[0].presentesIds = [999];
  assert.throws(() => prepareRestore(invalidPresence, false), /presença inconsistente/);
  const dangerous = sample(); dangerous.tables.membros.push(JSON.parse('{"id":99,"__proto__":{"p":1}}'));
  assert.throws(() => prepareRestore(dangerous, false), /reservado/);
  assert.throws(() => prepareRestore({ membros: [] }, true), /tabelas/);
  assert.throws(() => parseBackupText('{'), /JSON inválido/);
});
test('backup antigo substitui só suas cinco tabelas e mantém as demais', () => {
  const legacy = Object.fromEntries(LEGACY_TABLES.map(name => [name, []]));
  const preview = prepareRestore(legacy, true);
  assert.deepEqual(preview.included, LEGACY_TABLES);
  assert.deepEqual(preview.preserved, TABLE_NAMES.filter(name => !LEGACY_TABLES.includes(name)));
});
test('snapshot e restauração validam antes de substituir, usam uma transação e mantêm legado ausente', async () => {
  const state = sampleTables();
  state.configuracoes.push({ id: 'config', value: 'preservado' });
  state.membros.push({ id: 1, nome: 'Atual' });
  const calls = [];
  const fakeDb = {
    table(name) {
      return {
        name,
        async toArray() { return structuredClone(state[name]); },
        async clear() { calls.push('clear:' + name); state[name] = []; },
        async bulkAdd(records) { state[name] = structuredClone(records); },
      };
    },
    async transaction(mode, tables, fn) {
      calls.push(mode + ':' + tables.map(table => table.name).join(','));
      const copy = structuredClone(state);
      try { await fn(); }
      catch (err) { Object.assign(state, copy); throw err; }
    },
  };
  assert.equal((await snapshotBackup(fakeDb)).tables.configuracoes[0].value, 'preservado');
  const legacy = Object.fromEntries(LEGACY_TABLES.map(name => [name, []]));
  legacy.membros.push({ id: 2, nome: 'Restaurado' });
  await restoreBackup(fakeDb, prepareRestore(legacy, true));
  assert.equal(state.configuracoes[0].value, 'preservado');
  assert.equal(state.membros[0].nome, 'Restaurado');
  const before = calls.length;
  const malformed = sample(); malformed.tables.membros = [null];
  await assert.rejects(restoreBackup(fakeDb, { payload: malformed, legacy: false }), /Registro inválido/);
  assert.equal(calls.length, before);
});
