import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Cadastros e acesso: formas de pagamento, adicionais, financeiro, envio de fotos e login
process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'admin123';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'uploads-'));

const { app } = await import('../index.js');

let server;
let base;
let admin;
let ip = 0;

async function api(path, { method = 'GET', body, token = admin } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.0.${++ip % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  admin = (await api('/auth/login', { method: 'POST', body: { login: 'admin', password: 'admin123' }, token: null })).data.token;
});

after(() => server.close());

test('formas de pagamento: código vazio ou repetido é recusado', async () => {
  const cur = (await api('/settings')).data.payment_methods;
  const vazio = await api('/settings/payment_methods', { method: 'PUT', body: [...cur, { id: '!!!', label: 'Fiado', active: true }] });
  assert.equal(vazio.status, 400);
  const repetido = await api('/settings/payment_methods', { method: 'PUT', body: [...cur, { id: 'PIX', label: 'Pix 2', active: true }] });
  assert.equal(repetido.status, 400);
  assert.match(repetido.data.error, /repetido/);
  assert.equal((await api('/settings/payment_methods', { method: 'PUT', body: [null] })).status, 400);
  const ok = await api('/settings/payment_methods', { method: 'PUT', body: cur });
  assert.equal(ok.status, 200);
});

test('adicionais: mínimo maior que o máximo ou que as opções, e grupo repetido, são recusados', async () => {
  const cats = (await api('/categories')).data;
  const product = (option_groups) => api('/products', { method: 'POST', body: { name: 'Teste grupos', category_id: cats[0].id, variants: [{ price_cents: 1000 }], option_groups } });
  const opts = [{ name: 'A', price_cents: 0 }, { name: 'B', price_cents: 0 }];
  assert.equal((await product([{ name: 'Sabor', min: 3, max: 2, options: opts }])).status, 400);
  assert.equal((await product([{ name: 'Sabor', min: 3, max: 3, options: opts }])).status, 400, 'pede 3 sabores diferentes com só 2 opções');
  assert.equal((await product([{ name: 'Sabor', min: 1, max: 1, options: opts }, { name: 'Sabor', min: 0, max: 1, options: opts }])).status, 400);
  assert.equal((await product([null, { name: 'X', options: [null] }])).status, 201, 'itens vazios são ignorados');
  const ok = await product([{ name: 'Lanches', min: 3, max: 3, repeat: true, options: [...opts, { name: 'A', price_cents: 99 }] }]);
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.deepEqual(ok.data.option_groups[0].options.map((o) => o.name), ['A', 'B'], 'opção repetida no cadastro vira uma só');
  assert.equal((await api('/products', { method: 'POST', body: { name: 'Sem preço', category_id: cats[0].id, variants: [null] } })).status, 400);
});

test('financeiro: categoria inexistente e lançamento inexistente dão erro claro', async () => {
  const r = await api('/finance/entries', { method: 'POST', body: { type: 'despesa', category_id: 9999, description: 'Conta', amount_cents: 1000, due_date: '2026-12-01' } });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Categoria/);
  assert.equal((await api('/finance/entries/9999/pay', { method: 'POST', body: {} })).status, 404);
  assert.equal((await api('/finance/entries/9999', { method: 'PUT', body: { type: 'despesa', description: 'x', amount_cents: 1, due_date: '2026-12-01' } })).status, 404);
});

test('envio de foto: o conteúdo tem de ser a imagem declarada', async () => {
  const fake = await api('/upload', { method: 'POST', body: { data_url: `data:image/png;base64,${Buffer.from('<html><script>alert(1)</script></html>').toString('base64')}` } });
  assert.equal(fake.status, 400);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3c2b0e70000000049454e44ae426082', 'hex');
  const ok = await api('/upload', { method: 'POST', body: { data_url: `data:image/png;base64,${png.toString('base64')}` } });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const file = await fetch(base.replace('/api', '') + ok.data.url);
  assert.equal(file.status, 200);
});

test('login: muitas senhas erradas para o mesmo login, de vários IPs, bloqueiam por um tempo', async () => {
  await api('/users', { method: 'POST', body: { name: 'Alvo', login: 'alvo', role: 'caixa', password: 'certa123' } });
  for (let i = 0; i < 30; i++) {
    const r = await api('/auth/login', { method: 'POST', token: null, body: { login: 'alvo', password: `errada${i}` } });
    assert.equal(r.status, 401);
  }
  const bloqueado = await api('/auth/login', { method: 'POST', token: null, body: { login: 'ALVO', password: 'certa123' } });
  assert.equal(bloqueado.status, 429);
  // outros logins continuam entrando
  assert.equal((await api('/auth/login', { method: 'POST', token: null, body: { login: 'admin', password: 'admin123' } })).status, 200);
  assert.equal((await api('/auth/login', { method: 'POST', token: null, body: { login: 'naoexiste', password: 'x' } })).status, 401);
});

test('cupons: valor, validade e limite de usos coerentes', async () => {
  const coupon = (b) => api('/coupons', { method: 'POST', body: { type: 'fixed', value: 500, ...b } });
  assert.equal((await coupon({ code: 'ZERO', value: 0 })).status, 400, 'desconto fixo de R$ 0');
  assert.equal((await coupon({ code: 'DATAS', starts_at: '2026-12-31', ends_at: '2026-12-01' })).status, 400);
  assert.equal((await coupon({ code: 'NEG', max_uses: -3 })).status, 400, 'limite negativo deixava o cupom sempre esgotado');
  const ok = await coupon({ code: 'ok5', max_uses: '' });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.max_uses, null, 'em branco = ilimitado');
  assert.equal((await api('/coupons/9999', { method: 'PUT', body: { code: 'X', type: 'percent', value: 10 } })).status, 404);
});

test('alterar cadastro que não existe responde 404', async () => {
  assert.equal((await api('/products/9999', { method: 'PATCH', body: { available: 0 } })).status, 404);
  assert.equal((await api('/categories/9999', { method: 'PUT', body: { name: 'X' } })).status, 404);
  assert.equal((await api('/zones/9999', { method: 'PUT', body: { name: 'X' } })).status, 404);
  assert.equal((await api('/ingredients/9999', { method: 'PUT', body: { name: 'X' } })).status, 404);
  assert.equal((await api('/users/9999', { method: 'PUT', body: { name: 'X', login: 'x', role: 'caixa' } })).status, 404);
  assert.equal((await api('/customers/9999', { method: 'PUT', body: { name: 'X' } })).status, 404);
});

test('períodos e datas: data inexistente não derruba o relatório e período invertido é avisado', async () => {
  assert.equal((await api('/reports/summary?to=2026-13-01')).status, 200, 'mês 13 vira o padrão (antes: erro interno)');
  assert.equal((await api('/couriers/report?to=2026-99-99')).status, 200);
  const invertido = await api('/reports/summary?from=2026-12-31&to=2026-01-01');
  assert.equal(invertido.status, 400);
  assert.match(invertido.data.error, /data inicial/);
  assert.equal((await api('/finance/cashflow?from=0001-01-01&to=9999-12-31')).status, 400, 'fluxo de caixa dia a dia tem limite de período');
  assert.equal((await api('/finance/cashflow?from=2025-01-01&to=2026-12-31')).status, 200);
  const conta = await api('/finance/entries', { method: 'POST', body: { type: 'despesa', description: 'x', amount_cents: 100, due_date: '2026-02-31' } });
  assert.equal(conta.status, 400, 'vencimento em 31/02');
});

test('estoque de produto pronto: saída baixa e tipo desconhecido é recusado', async () => {
  const p = (await api('/products')).data[0];
  await api(`/products/${p.id}/stock`, { method: 'POST', body: { type: 'ajuste', qty: 10 } });
  const saida = await api(`/products/${p.id}/stock`, { method: 'POST', body: { type: 'saida', qty: 3 } });
  assert.equal(saida.data.stock_qty, 7);
  assert.equal((await api(`/products/${p.id}/stock`, { method: 'POST', body: { type: 'retirada', qty: 3 } })).status, 400, 'antes virava entrada e somava');
  assert.equal((await api(`/products/${p.id}/stock`, { method: 'POST', body: { type: 'entrada', qty: 0 } })).status, 400);
});

test('valores de dinheiro absurdos são recusados', async () => {
  const cats = (await api('/categories')).data;
  const r = await api('/products', { method: 'POST', body: { name: 'Caro', category_id: cats[0].id, variants: [{ price_cents: 1e20 }] } });
  assert.equal(r.status, 400);
  assert.equal((await api('/cash/open', { method: 'POST', body: { opening_cents: 1e15 } })).status, 400);
});
