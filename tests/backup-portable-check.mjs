// Teste de ponta a ponta, usando o HTML distribuível aberto por file://.
// CHROMIUM_PATH=/caminho/chromium node tests/backup-portable-check.mjs
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
try {
  await page.goto(pathToFileURL(resolve(process.env.IGREJA_HTML || 'release/Gestao-Igreja-2.0.html')).href);
  await page.getByLabel('Senha local', { exact: true }).fill('senha-local-teste-123');
  await page.getByLabel('Confirme a senha').fill('senha-local-teste-123');
  await page.getByRole('button', { name: 'Criar senha e continuar' }).click();
  await page.getByLabel('Nome da igreja', { exact: true }).fill('Igreja Teste Original');
  await page.getByLabel('E-mail Google para backup').fill('original@example.invalid');
  await page.getByRole('button', { name: 'Salvar e começar' }).click();
  const nav = page.getByRole('navigation', { name: 'Menu principal' });
  await nav.getByRole('link', { name: 'Backup e restauração' }).click();
  const pw = 'backup-portatil-teste-123';
  await page.locator('#backup-secret').fill(pw);
  await page.locator('#backup-secret-repeat').fill(pw);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar backup protegido' }).click()]);
  const encrypted = await fs.readFile(await download.path(), 'utf8');
  assert.equal(JSON.parse(encrypted).algorithm, 'AES-256-GCM');
  assert.ok(!encrypted.includes('original@example.invalid'));
  await nav.getByRole('link', { name: 'Identidade visual' }).click();
  await page.getByLabel('Nome da igreja', { exact: true }).fill('Igreja Modificada');
  await page.getByLabel('E-mail Google para backup').fill('alterado@example.invalid');
  await page.getByRole('button', { name: 'Salvar personalização' }).click();
  await page.getByText('Igreja Modificada', { exact: true }).first().waitFor();
  await nav.getByRole('link', { name: 'Backup e restauração' }).click();
  await page.getByText('alterado@example.invalid', { exact: true }).waitFor();
  await page.locator('#backup-file').setInputFiles({ name: 'teste-backup.json', mimeType: 'application/json', buffer: Buffer.from(encrypted) });
  await page.locator('#backup-restore-secret').fill(pw);
  await page.getByRole('button', { name: 'Descriptografar e conferir' }).click();
  await page.getByRole('heading', { name: 'Prévia de substituição' }).waitFor();
  await page.locator('#restore-confirm').fill('SUBSTITUIR');
  await page.getByRole('button', { name: 'Restaurar e substituir dados' }).click();
  await page.getByText('original@example.invalid', { exact: true }).waitFor();
  await nav.getByRole('link', { name: 'Visão geral' }).click();
  await page.getByRole('heading', { name: 'Igreja Teste Original' }).waitFor();
  console.log('PASS: HTML file://, configuração inicial, backup cifrado real, alteração e restauração da identidade e da conta Gmail em toda a interface.');
} finally {
  await context.close();
  await browser.close();
}
