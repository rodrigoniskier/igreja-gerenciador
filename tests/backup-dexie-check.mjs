// Teste de integração com Dexie real e IndexedDB em memória.
// npm install --no-save fake-indexeddb (opcional) ou aponte FAKE_IDB_REQUIRE para fake-indexeddb/auto.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

createRequire(import.meta.url)(process.env.FAKE_IDB_REQUIRE || 'fake-indexeddb/auto');
const { db } = await import('../src/db.js');
const { TABLE_NAMES, LEGACY_TABLES, prepareRestore, restoreBackup, snapshotBackup } = await import('../src/utils/backupData.js');
const { encryptBackup, decryptBackup } = await import('../src/utils/backupCrypto.js');
const profile = { id: 'perfil-visual-v2', profile: { gmail: 'teste@example.invalid', logo: 'data:image/png;base64,AA==', primary: '#345678' } };
try {
  await db.open();
  const tables = Object.fromEntries(TABLE_NAMES.map(name => [name, []]));
  tables.configuracoes.push(profile);
  tables.membros.push({ id: 1, nome: 'Pessoa fictícia' });
  tables.tesouraria.push({ id: 1, tipo: 'Entrada (Oferta)', valor: 102.50, data: '2026-12-24' });
  tables.atividades.push({ id: 1, nome: 'Atividade teste' });
  tables.atas.push({ id: 1, numero: '10' });
  tables.ebd.push({ id: 1, classe: 'Alice', data: '2026-12-13', presentes: 10 });
  tables.ebdClasses.push({ id: 1, nome: 'Classe teste', ativa: true });
  tables.ebdAlunos.push({ id: 1, classeId: 1, nome: 'Aluno fictício' });
  tables.ebdAulas.push({ id: 1, classeId: 1, data: '2026-12-24', matriculadosIds: [1], presentesIds: [1] });
  tables.orcamentos.push({ id: '2027', ano: 2027 });
  for (const [name, records] of Object.entries(tables)) await db.table(name).bulkAdd(records);
  const snapshot = await snapshotBackup(db);
  assert.deepEqual(snapshot.tables, tables);
  const envelope = JSON.parse(await encryptBackup(snapshot, 'senha-teste-123456'));
  assert.deepEqual(await decryptBackup(envelope, 'senha-teste-123456'), snapshot);
  await db.membros.update(1, { nome: 'Alterado' });
  await db.configuracoes.delete(profile.id);
  await restoreBackup(db, prepareRestore(await decryptBackup(envelope, 'senha-teste-123456'), false));
  assert.deepEqual((await snapshotBackup(db)).tables, tables);
  const legacy = Object.fromEntries(LEGACY_TABLES.map(name => [name, []]));
  legacy.membros.push({ id: 2, nome: 'Legado' });
  await restoreBackup(db, prepareRestore(legacy, true));
  assert.deepEqual(await db.configuracoes.get(profile.id), profile);
  assert.equal((await db.ebdAulas.toArray()).length, 1);
  assert.equal((await db.orcamentos.toArray()).length, 1);
  assert.equal((await db.membros.toArray())[0].nome, 'Legado');
  // Forçar falha REAL do IndexedDB durante a escrita, após clear e outra tabela.
  // O hook de criação provoca falha dentro da transação real do Dexie.
  const target = db.tesouraria;
  const failCreation = () => { throw new Error('Falha injetada no hook Dexie'); };
  target.hook('creating', failCreation);
  let failed = false;
  try { await restoreBackup(db, prepareRestore(snapshot, false)); }
  catch { failed = true; }
  finally { target.hook('creating').unsubscribe(failCreation); }
  assert.equal(failed, true);
  assert.equal((await db.membros.toArray())[0].nome, 'Legado'); // rollback da tabela anterior
  assert.equal((await db.tesouraria.toArray()).length, 0); // rollback do próprio clear/bulkAdd
  assert.deepEqual(await db.configuracoes.get(profile.id), profile);
  console.log('PASS: integração Dexie/IndexedDB em memória, 10 tabelas, perfil, round-trip cifrado, legado e rollback em falha injetada no hook Dexie.');
} finally {
  await db.delete();
}
