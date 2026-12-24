// Execute com o Vite já iniciado e Playwright/Chromium disponíveis:
// BACKUP_TEST_URL=http://127.0.0.1:5195/tests/backup-browser.html node tests/backup-browser-check.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
try {
  await page.goto(process.env.BACKUP_TEST_URL || 'http://127.0.0.1:5195/tests/backup-browser.html');
  await page.getByRole('heading', { name: 'Backup e recuperação' }).waitFor();
  await page.evaluate(async () => {
    await globalThis.fixtureDb.membros.add({ id: 1, nome: 'Pessoa fictícia teste' });
    await globalThis.fixtureDb.configuracoes.put({ id: 'perfil-visual-v2', profile: { gmail: 'conta.teste@example.invalid', logo: 'data:image/png;base64,AA==' } });
  });
  const pw = 'Senha-teste-ficticia-123';
  await page.locator('#backup-secret').fill(pw);
  await page.locator('#backup-secret-repeat').fill(pw);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Baixar backup protegido' }).click(),
  ]);
  const path = await download.path();
  assert.ok(path);
  const encrypted = await fs.readFile(path, 'utf8');
  assert.equal(JSON.parse(encrypted).algorithm, 'AES-256-GCM');
  assert.ok(!encrypted.includes('Pessoa fictícia teste'));
  await page.evaluate(async () => { await globalThis.fixtureDb.membros.update(1, { nome: 'Alterado' }); await globalThis.fixtureDb.configuracoes.put({ id: 'perfil-visual-v2', profile: { gmail: 'modificada@example.invalid' } }); });
  await page.locator('#backup-file').setInputFiles({ name: 'teste.igreja.json', mimeType: 'application/json', buffer: Buffer.from(encrypted) });
  await page.locator('#backup-restore-secret').fill('senha-errada');
  await page.getByRole('button', { name: 'Descriptografar e conferir' }).click();
  await page.getByRole('alert').filter({ hasText: /senha incorreta/ }).waitFor();
  await page.locator('#backup-restore-secret').fill(pw);
  await page.getByRole('button', { name: 'Descriptografar e conferir' }).click();
  await page.getByRole('heading', { name: 'Prévia de substituição' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Restaurar e substituir dados' }).isEnabled(), false);
  await page.locator('#restore-confirm').fill('SUBSTITUIR');
  await page.getByRole('button', { name: 'Restaurar e substituir dados' }).click();
  await page.getByRole('status').filter({ hasText: /Restauração concluída/ }).waitFor();
  assert.equal(await page.evaluate(async () => (await globalThis.fixtureDb.membros.get(1)).nome), 'Pessoa fictícia teste');
  assert.equal(await page.evaluate(() => globalThis.restored), true);
  assert.equal(await page.evaluate(async () => (await globalThis.fixtureDb.configuracoes.get('perfil-visual-v2')).profile.gmail), 'conta.teste@example.invalid');
  const legacy = { membros: [{id: 9, nome: 'Legado fictício'}], tesouraria: [], atividades: [], atas: [], ebd: [], date: '2026-12-23T12:00:00Z' };
  await page.locator('#backup-file').setInputFiles({ name: 'legado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
  await page.getByRole('button', { name: 'Validar backup legado' }).click();
  await page.getByRole('heading', { name: 'Prévia de substituição' }).waitFor();
  await page.getByText(/Dados que permanecerão:/).waitFor();
  await page.locator('#restore-confirm').fill('SUBSTITUIR');
  await page.getByRole('button', { name: 'Restaurar e substituir dados' }).click();
  await page.getByRole('status').filter({ hasText: /Restauração concluída/ }).waitFor();
  assert.equal(await page.evaluate(async () => (await globalThis.fixtureDb.membros.get(9)).nome), 'Legado fictício');
  assert.equal(await page.evaluate(async () => (await globalThis.fixtureDb.configuracoes.get('perfil-visual-v2')).profile.gmail), 'conta.teste@example.invalid');
  console.log('PASS: fluxo real Chromium/Dexie: download cifrado, senha incorreta, prévia, confirmação, restauração e legado preservando configurações.');
} finally {
  await context.close();
  await browser.close();
}
