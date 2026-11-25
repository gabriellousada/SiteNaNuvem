import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Builder, By, until } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';
import edge from 'selenium-webdriver/edge.js';
import { createDatabase } from '../../backend/src/db/database.js';
import { createApp } from '../../backend/src/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../../dist');

const HEADLESS = process.env.HEADLESS !== 'false';
const BROWSER = (process.env.SELENIUM_BROWSER || 'chrome').toLowerCase();
const TIMEOUT_MS = 12000;

async function startLocalFullStackServer() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('Pasta dist/ não encontrada. Execute "npm run build" antes de rodar os testes E2E.');
  }

  const db = await createDatabase({ memory: true });
  const apiApp = createApp(db);

  // Servidor unificado para E2E: serve /api/* pelo Express + SQLite e demais rotas pelo build React (dist/)
  const hostApp = express();
  hostApp.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
      return apiApp(req, res, next);
    }
    return next();
  });
  hostApp.use(express.static(DIST_DIR));
  hostApp.get('*', (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });

  const server = await new Promise((resolve) => {
    const srv = hostApp.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    }
  };
}

async function createWebDriver() {
  const builder = new Builder();

  if (BROWSER === 'edge') {
    const options = new edge.Options();
    if (HEADLESS) options.addArguments('--headless=new');
    options.addArguments('--window-size=1440,960', '--no-sandbox', '--disable-dev-shm-usage');
    return builder.forBrowser('MicrosoftEdge').setEdgeOptions(options).build();
  }

  const options = new chrome.Options();
  if (HEADLESS) options.addArguments('--headless=new');
  options.addArguments('--window-size=1440,960', '--no-sandbox', '--disable-dev-shm-usage');
  return builder.forBrowser('chrome').setChromeOptions(options).build();
}

async function waitAndClick(driver, locator) {
  const el = await driver.wait(until.elementLocated(locator), TIMEOUT_MS);
  await driver.wait(until.elementIsVisible(el), TIMEOUT_MS);
  await driver.executeScript("arguments[0].scrollIntoView({ block: 'center' });", el);
  await el.click();
  return el;
}

async function waitForTextMatch(driver, locator, regex) {
  const el = await driver.wait(until.elementLocated(locator), TIMEOUT_MS);
  await driver.wait(until.elementIsVisible(el), TIMEOUT_MS);
  await driver.wait(async () => {
    try {
      return regex.test(await el.getText());
    } catch {
      return false;
    }
  }, TIMEOUT_MS);
  return el.getText();
}

describe('Suite E2E com Selenium WebDriver — PDV Cantina Unifor (React + Node.js REST + SQLite)', () => {
  let driver;
  let localServer = null;
  let baseUrl;

  before(async () => {
    if (process.env.E2E_BASE_URL) {
      baseUrl = process.env.E2E_BASE_URL.replace(/\/+$/, '');
    } else {
      localServer = await startLocalFullStackServer();
      baseUrl = localServer.baseUrl;
    }
    driver = await createWebDriver();
  });

  after(async () => {
    if (driver) await driver.quit();
    if (localServer) await localServer.close();
  });

  it('E2E-01: Deve rejeitar login inválido e autenticar com sucesso como Gerente (ADMIN)', async () => {
    await driver.get(baseUrl);

    const emailInput = await driver.wait(until.elementLocated(By.css('input[type="email"]')), TIMEOUT_MS);
    const passInput = await driver.findElement(By.css('input[type="password"]'));

    await emailInput.sendKeys('admin@unifor.br');
    await passInput.sendKeys('senha-incorreta');
    await waitAndClick(driver, By.css('button[type="submit"]'));

    const errBanner = await driver.wait(until.elementLocated(By.css('.toast-banner.error')), TIMEOUT_MS);
    await driver.wait(until.elementIsVisible(errBanner), TIMEOUT_MS);
    await driver.wait(async () => (await errBanner.getText()).trim().length > 0, TIMEOUT_MS);
    const errText = await errBanner.getText();
    assert.match(errText, /inválidos/i);

    // Preenchimento rápido Gerente (ADMIN) e login
    await waitAndClick(driver, By.xpath("//button[contains(., 'Gerente (ADMIN)')]"));
    await waitAndClick(driver, By.css('button[type="submit"]'));

    const roleBadge = await driver.wait(until.elementLocated(By.css('.role-badge.admin')), TIMEOUT_MS);
    assert.equal(await roleBadge.getText(), 'ADMIN');
  });

  it('E2E-02 (Transação 1): Deve adicionar item do cardápio, finalizar venda no PDV e emitir comprovante', async () => {
    // Clicar no primeiro card de produto (Coxinha)
    await waitAndClick(driver, By.css('.product-item-card'));

    const cartRow = await driver.wait(until.elementLocated(By.css('.cart-row')), TIMEOUT_MS);
    assert.ok(await cartRow.isDisplayed());

    // Finalizar venda
    await waitAndClick(driver, By.xpath("//button[contains(., 'Finalizar Venda e Emitir Ficha (T1)')]"));

    const receiptModal = await driver.wait(until.elementLocated(By.css('.receipt-modal')), TIMEOUT_MS);
    const receiptText = await receiptModal.getText();
    assert.match(receiptText, /FICHA #/);
    assert.match(receiptText, /TOTAL PAGO:/);

    await waitAndClick(driver, By.xpath("//button[contains(., 'Fechar Comprovante')]"));
  });

  it('E2E-03 (Transação 2): ADMIN deve cadastrar novo produto no cardápio e vê-lo na tabela', async () => {
    await waitAndClick(driver, By.xpath("//button[contains(., 'Cadastro de Produtos')]"));

    const skuInput = await driver.wait(until.elementLocated(By.css('input[placeholder="Ex: SALG-09"]')), TIMEOUT_MS);
    const nameInput = await driver.findElement(By.css('input[placeholder="Ex: Empada de Camarão Cremoso"]'));
    const priceInput = await driver.findElement(By.css('input[placeholder="9.50"]'));
    const costInput = await driver.findElement(By.css('input[placeholder="4.20"]'));

    await skuInput.sendKeys('SEL-01');
    await nameInput.sendKeys('Bolo de Cenoura Selenium');
    await priceInput.sendKeys('8.50');
    await costInput.sendKeys('3.50');

    await waitAndClick(driver, By.xpath("//button[contains(., 'Cadastrar Produto no Cardápio (T2)')]"));

    const successBanner = await driver.wait(until.elementLocated(By.css('.toast-banner.success')), TIMEOUT_MS);
    assert.match(await successBanner.getText(), /Bolo de Cenoura Selenium/);

    const table = await driver.findElement(By.css('.data-table'));
    assert.match(await table.getText(), /SEL-01/);
  });

  it('E2E-04 (Transação 3): ADMIN deve registrar entrada de reposição de estoque', async () => {
    await waitAndClick(driver, By.xpath("//button[contains(., 'Reposição de Estoque')]"));

    const reasonInput = await driver.wait(
      until.elementLocated(By.css('input[placeholder*="Fornecedor"]')),
      TIMEOUT_MS
    );
    await reasonInput.clear();
    await reasonInput.sendKeys('Lote Reposição E2E Selenium');

    await waitAndClick(driver, By.xpath("//button[contains(., 'Confirmar Movimentação de Estoque (T3)')]"));

    const table = await driver.wait(until.elementLocated(By.css('.data-table')), TIMEOUT_MS);
    await driver.wait(async () => (await table.getText()).includes('Lote Reposição E2E Selenium'), TIMEOUT_MS);
    assert.match(await table.getText(), /Lote Reposição E2E Selenium/);
  });

  it('E2E-05 (Transações 4 e 5): Deve consultar Carteira Unifor e avançar status de pedido na Fila da Cozinha', async () => {
    await waitAndClick(driver, By.xpath("//button[contains(., 'Carteira Aluno / Recarga')]"));
    const walletTable = await driver.wait(until.elementLocated(By.css('.data-table')), TIMEOUT_MS);
    assert.match(await walletTable.getText(), /Gabriel Oliveira/);

    await waitAndClick(driver, By.xpath("//button[contains(., 'Fila de Pedidos & Estorno')]"));
    await waitAndClick(driver, By.xpath("//button[contains(., 'Marcar Pronto')]"));

    const toastText = await waitForTextMatch(driver, By.css('.toast-banner.success'), /Pronto para Retirada/);
    assert.match(toastText, /Pronto para Retirada/);
  });

  it('E2E-06 (Autorização RBAC): OPERADOR deve ver restrição RBAC em T2 e ser bloqueado (HTTP 403)', async () => {
    await waitAndClick(driver, By.xpath("//button[contains(., 'Sair')]"));

    await waitAndClick(driver, By.xpath("//button[contains(., 'Caixa (OPERADOR)')]"));
    await waitAndClick(driver, By.css('button[type="submit"]'));

    const opBadge = await driver.wait(until.elementLocated(By.css('.role-badge.operador')), TIMEOUT_MS);
    assert.equal(await opBadge.getText(), 'OPERADOR');

    await waitAndClick(driver, By.xpath("//button[contains(., 'Cadastro de Produtos')]"));
    const rbacText = await waitForTextMatch(driver, By.css('.rbac-notice'), /exigem perfil ADMIN/i);
    assert.match(rbacText, /exigem perfil ADMIN/i);

    // Tenta enviar formulário como OPERADOR para validar bloqueio 403 do backend
    await driver.findElement(By.css('input[placeholder="Ex: SALG-09"]')).sendKeys('BLK-99');
    await driver.findElement(By.css('input[placeholder="Ex: Empada de Camarão Cremoso"]')).sendKeys('Item Bloqueado');
    await driver.findElement(By.css('input[placeholder="9.50"]')).sendKeys('10');
    await driver.findElement(By.css('input[placeholder="4.20"]')).sendKeys('5');
    await waitAndClick(driver, By.xpath("//button[contains(., 'Cadastrar Produto no Cardápio (T2)')]"));

    const errorText = await waitForTextMatch(driver, By.css('.toast-banner.error'), /Acesso negado/i);
    assert.match(errorText, /Acesso negado/i);
  });
});
