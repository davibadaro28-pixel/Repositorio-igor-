import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// Regras do pedido: dados inválidos viram erro claro (400), nunca "Erro interno"; etapas e perfis
process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'admin123';

const { app } = await import('../index.js');
const { get, getSetting, setSetting } = await import('../db.js');

let server;
let base;
let admin;
let ip = 0;

async function api(path, { method = 'GET', body, token, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    // cada chamada pública com um IP diferente, para não esbarrar no limite de pedidos por IP
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.1.0.${++ip % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

const login = async (l, p) => (await api('/auth/login', { method: 'POST', body: { login: l, password: p } })).data.token;
const customer = { name: 'Maria Teste', phone: '(11) 98888-7777' };
let simple; // produto sem escolhas, vendido na hora
let cozinha;
let caixa;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const store = getSetting('store');
  for (const d of Object.values(store.hours)) Object.assign(d, { active: true, open: '00:00', close: '23:59' });
  setSetting('store', store);
  admin = await login('admin', 'admin123');
  const { data } = await api('/public/menu');
  simple = data.categories.flatMap((c) => c.products).find((p) => !p.option_groups.length && !p.lead_time_hours).variants[0];
  await api('/users', { method: 'POST', token: admin, body: { name: 'Cozinha', login: 'cozinha', role: 'cozinha', password: 'cozinha1' } });
  await api('/users', { method: 'POST', token: admin, body: { name: 'Caixa', login: 'caixa', role: 'caixa', password: 'caixa123' } });
  cozinha = await login('cozinha', 'cozinha1');
  caixa = await login('caixa', 'caixa123');
});

after(() => server.close());

const item = (extra = {}) => ({ variant_id: simple.id, qty: 1, ...extra });
const pub = (body) => api('/public/orders', { method: 'POST', body: { type: 'retirada', customer, payment_method: 'pix', items: [item()], ...body } });
const pdv = (body) => api('/orders', { method: 'POST', token: admin, body: { type: 'balcao', items: [item()], ...body } });

test('dados malformados no pedido dão erro claro, não erro interno', async () => {
  for (const body of [{ items: [null] }, { items: [item({ options: [null] })] }, { items: [item({ options: [{ group: 'X', name: 'Y' }] })] }, { customer: 'x' }]) {
    const r = await pub(body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  for (const body of [{ discount_cents: 'abc' }, { type: 'entrega', delivery_fee_cents: 'abc' }, { payments: [null] }, { discount_cents: -100 }]) {
    const r = await pdv(body);
    assert.equal(r.status, 400, `${JSON.stringify(body)} → ${JSON.stringify(r.data)}`);
  }
  const json = await api('/orders', { method: 'POST', token: admin, raw: '{malformado' });
  assert.equal(json.status, 400);
  assert.doesNotMatch(json.data.error, /JSON at position/, 'mensagem do parser não vaza');
});

test('troco: só para valor que cubra o total', async () => {
  const pouco = await pub({ payment_method: 'dinheiro', change_for_cents: 100 });
  assert.equal(pouco.status, 400);
  assert.match(pouco.data.error, /troco/);
  assert.equal((await pub({ payment_method: 'dinheiro', change_for_cents: -5000 })).status, 400);
  const ok = await pub({ payment_method: 'dinheiro', change_for_cents: simple.price_cents + 5000 });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const o = (await api(`/orders/${ok.data.id}`, { token: admin })).data;
  assert.equal(o.change_for_cents, simple.price_cents + 5000);
  const pix = await pub({ payment_method: 'pix', change_for_cents: 1 });
  assert.equal((await api(`/orders/${pix.data.id}`, { token: admin })).data.change_for_cents, null, 'troco só no dinheiro');
});

test('cardápio aceita só formas de pagamento liberadas para pedido online', async () => {
  const r = await pub({ payment_method: 'ifood' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Forma de pagamento/);
});

test('encomenda: data inexistente ou longe demais é recusada', async () => {
  setSetting('store', { ...getSetting('store'), scheduling_enabled: true });
  const ano = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 4)) + 1;
  const inexistente = await pub({ scheduled_for: `${ano}-02-30 12:00` });
  assert.equal(inexistente.status, 400);
  assert.match(inexistente.data.error, /Data da encomenda inválida/);
  const longe = await pub({ scheduled_for: `${ano + 1}-06-10 12:00` });
  assert.equal(longe.status, 400);
  assert.match(longe.data.error, /90 dias/);
  assert.equal((await pdv({ scheduled_for: '2026-13-01 10:00' })).status, 400, 'painel também valida a data');
});

test('venda de balcão não pode nascer "em entrega"', async () => {
  const r = await pdv({ status: 'entrega' });
  assert.equal(r.status, 400);
});

test('grupo sem repetição: cada opção uma vez só', async () => {
  const cats = (await api('/categories', { token: admin })).data;
  const created = await api('/products', {
    method: 'POST', token: admin,
    body: {
      name: 'Bolo 2 sabores', category_id: cats[0].id, variants: [{ price_cents: 5000 }],
      option_groups: [{ name: 'Sabores', min: 2, max: 2, options: [{ name: 'Ninho', price_cents: 500 }, { name: 'Morango', price_cents: 0 }] }],
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const v = created.data.variants[0];
  const pick = (...names) => names.map((name) => ({ group: 'Sabores', name }));
  const dup = await pdv({ items: [{ variant_id: v.id, qty: 1, options: pick('Ninho', 'Ninho') }] });
  assert.equal(dup.status, 400);
  assert.match(dup.data.error, /uma vez só/);
  const ok = await pdv({ items: [{ variant_id: v.id, qty: 1, options: pick('Ninho', 'Morango') }] });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.total_cents, 5500);
});

test('cupom de frete grátis não é gasto em pedido sem taxa de entrega', async () => {
  await api('/coupons', { method: 'POST', token: admin, body: { code: 'FRETEX', type: 'frete', max_uses: 1 } });
  // retirada com o cupom de frete aplicado: o pedido entra, sem desconto e sem gastar o cupom
  const r = await pub({ coupon_code: 'FRETEX' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const o = (await api(`/orders/${r.data.id}`, { token: admin })).data;
  assert.equal(o.discount_cents, 0);
  assert.equal(o.coupon_code, null);
  assert.equal(get(`SELECT uses FROM coupons WHERE code = 'FRETEX'`).uses, 0);
  // conferir o cupom antes de escolher o bairro: vale, com desconto zero por enquanto
  const preview = await api('/public/coupon', { method: 'POST', body: { code: 'FRETEX', subtotal_cents: 5000, delivery_fee_cents: 0 } });
  assert.equal(preview.status, 200);
  assert.deepEqual(preview.data, { code: 'FRETEX', type: 'frete', discount_cents: 0 });
  assert.equal((await api('/public/coupon', { method: 'POST', body: {} })).status, 400, 'sem código (antes: erro interno)');
  // na entrega com taxa o cupom é usado
  const zone = (await api('/public/store')).data.zones.find((z) => z.fee_cents > 0);
  const e = await pub({ type: 'entrega', zone_id: zone.id, address: { street: 'Rua A', number: '1' }, coupon_code: 'FRETEX' });
  assert.equal(e.status, 201, JSON.stringify(e.data));
  assert.equal(e.data.total_cents, simple.price_cents);
  assert.equal(get(`SELECT uses FROM coupons WHERE code = 'FRETEX'`).uses, 1);
});

test('CEP do endereço fica salvo e o acompanhamento diz o bairro da lista', async () => {
  const zone = (await api('/public/store')).data.zones[0];
  const r = await pub({ type: 'entrega', zone_id: zone.id, address: { street: 'Rua A', number: '1', cep: '36.770-000' }, customer: { name: 'Cliente do CEP', phone: '11977770001' } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const o = (await api(`/orders/${r.data.id}`, { token: admin })).data;
  assert.equal(o.address.cep, '36770000');
  const t = (await api(`/public/orders/${r.data.code}`)).data;
  assert.equal(t.zone_id, zone.id);
});

test('aniversário em formato inválido não vai para o cadastro', async () => {
  const r = await pub({ customer: { name: 'Bia', phone: '11955554444', birthday: '<b>x</b>' } });
  assert.equal(r.status, 201);
  assert.equal(get(`SELECT birthday FROM customers WHERE phone = '11955554444'`).birthday, null);
  await pub({ customer: { name: 'Bia', phone: '11955554444', birthday: '03-15' } });
  assert.equal(get(`SELECT birthday FROM customers WHERE phone = '11955554444'`).birthday, '03-15');
});

test('venda concluída sem pagamento lançado registra o pagamento informado', async () => {
  const r = await pdv({ status: 'concluido', channel: 'whatsapp', payment_method: 'pix' });
  assert.equal(r.status, 201);
  assert.equal(r.data.paid, 1);
  assert.equal(r.data.payments.reduce((s, p) => s + p.amount_cents, 0), r.data.total_cents);
});

test('alterar pedido: forma de pagamento inválida não salva nada', async () => {
  const o = (await pdv({ notes: 'antes' })).data;
  const r = await api(`/orders/${o.id}`, { method: 'PATCH', token: admin, body: { notes: 'depois', payment_method: 'zzz' } });
  assert.equal(r.status, 400);
  assert.equal((await api(`/orders/${o.id}`, { token: admin })).data.notes, 'antes');
});

test('PDV confere cupom pela rota do painel, sem login não', async () => {
  await api('/coupons', { method: 'POST', token: admin, body: { code: 'BALCAO5', type: 'fixed', value: 500 } });
  const ok = await api('/coupons/check', { method: 'POST', token: admin, body: { code: 'balcao5', subtotal_cents: 3000 } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.discount_cents, 500);
  assert.equal((await api('/coupons/check', { method: 'POST', body: { code: 'BALCAO5', subtotal_cents: 3000 } })).status, 401);
  assert.equal((await api('/coupons/check', { method: 'POST', token: admin, body: {} })).status, 400);
});

test('etapas só andam para a frente', async () => {
  const o = (await pdv({ type: 'entrega' })).data;
  const step = (status, token = admin) => api(`/orders/${o.id}/status`, { method: 'POST', token, body: { status } });
  assert.equal((await step('pronto')).status, 200);
  const back = await step('preparo');
  assert.equal(back.status, 400);
  assert.match(back.data.error, /voltar etapa/);
  assert.equal((await step('confirmado', cozinha)).status, 400, 'nem a cozinha volta etapa');
  assert.equal((await step('entrega')).status, 200);
  assert.equal((await step('novo')).status, 400);
  assert.equal((await step('concluido')).status, 200);
});

test('cozinha só vê e muda o preparo: não lança venda, pagamento, nota nem vê clientes', async () => {
  assert.equal((await api('/orders', { method: 'POST', token: cozinha, body: { type: 'balcao', items: [item()] } })).status, 403);
  const o = (await pdv({})).data;
  assert.equal((await api(`/orders/${o.id}/payments`, { method: 'POST', token: cozinha, body: { payments: [{ method: 'pix', amount_cents: 100 }] } })).status, 403);
  assert.equal((await api(`/orders/${o.id}`, { method: 'PATCH', token: cozinha, body: { notes: 'x' } })).status, 403);
  assert.equal((await api(`/fiscal/orders/${o.id}/emit`, { method: 'POST', token: cozinha })).status, 403);
  assert.equal((await api('/customers', { token: cozinha })).status, 403);
  assert.equal((await api('/orders/board', { token: cozinha })).status, 200);
  assert.equal((await api(`/orders/${o.id}/status`, { method: 'POST', token: cozinha, body: { status: 'preparo' } })).status, 200);
  // o caixa continua lançando e recebendo
  assert.equal((await api('/orders', { method: 'POST', token: caixa, body: { type: 'balcao', items: [item()] } })).status, 201);
  assert.equal((await api('/customers', { token: caixa })).status, 200);
});

test('entregador só pega pedido pronto', async () => {
  await api('/users', { method: 'POST', token: admin, body: { name: 'Moto', login: 'moto', role: 'entregador', password: 'moto123' } });
  const moto = await login('moto', 'moto123');
  const courierId = get(`SELECT id FROM users WHERE login = 'moto'`).id;
  const o = (await pdv({ type: 'entrega' })).data;
  await api(`/orders/${o.id}`, { method: 'PATCH', token: admin, body: { courier_id: courierId } });
  const cedo = await api(`/courier/orders/${o.id}/status`, { method: 'POST', token: moto, body: { status: 'entrega' } });
  assert.equal(cedo.status, 400);
  await api(`/orders/${o.id}/status`, { method: 'POST', token: admin, body: { status: 'pronto' } });
  assert.equal((await api(`/courier/orders/${o.id}/status`, { method: 'POST', token: moto, body: { status: 'entrega' } })).data.status, 'entrega');
  assert.equal((await api(`/courier/orders/${o.id}/status`, { method: 'POST', token: moto, body: { status: 'concluido' } })).data.status, 'concluido');
});

test('cancelar venda paga estorna no caixa, devolve o uso do cupom e os pontos usados', async () => {
  await api('/cash/open', { method: 'POST', token: admin, body: { opening_cents: 10000 } });
  await api('/coupons', { method: 'POST', token: admin, body: { code: 'UMAVEZ', type: 'fixed', value: 100, max_uses: 1 } });
  const loyalty = getSetting('loyalty');
  setSetting('loyalty', { ...loyalty, enabled: true, redeem_points: 100, redeem_value_cents: 500 });
  const phone = '11944443333';
  await api('/customers', { method: 'POST', token: admin, body: { name: 'Fiel', phone } });
  const cid = get('SELECT id FROM customers WHERE phone = ?', phone).id;
  await api(`/customers/${cid}`, { method: 'PUT', token: admin, body: { name: 'Fiel', phone, points: 250 } });

  const vendasHoje = async () => (await api('/finance/cashflow', { token: admin })).data.days.at(-1).vendas;
  const vendasAntes = await vendasHoje();
  const total = simple.price_cents - 100 - 1000; // cupom de R$ 1 + 200 pontos (2 × R$ 5)
  const sale = await pdv({
    status: 'concluido', customer: { name: 'Fiel', phone }, coupon_code: 'UMAVEZ', redeem_points: 200,
    payments: [{ method: 'dinheiro', amount_cents: total }],
  });
  assert.equal(sale.status, 201, JSON.stringify(sale.data));
  assert.equal(sale.data.total_cents, total);
  assert.equal(sale.data.points_redeemed, 200);
  const pontosDepoisDaVenda = get('SELECT points FROM customers WHERE id = ?', cid).points;
  assert.equal((await api('/cash/current', { token: admin })).data.expected.dinheiro, 10000 + total);

  const c = await api(`/orders/${sale.data.id}/status`, { method: 'POST', token: admin, body: { status: 'cancelado', reason: 'cliente devolveu' } });
  assert.equal(c.status, 200);
  assert.equal((await api('/cash/current', { token: admin })).data.expected.dinheiro, 10000, 'estorno sai da gaveta');
  const caixa = (await api('/cash/current', { token: admin })).data;
  const din = caixa.by_method.find((m) => m.method === 'dinheiro');
  assert.equal(din.count, 1, 'estorno não conta como pagamento');
  assert.equal(din.refunds_cents, total);
  assert.equal(caixa.refunds_cents, total);
  assert.equal(c.data.payments.at(-1).amount_cents, -total);
  assert.equal(c.data.paid, 0, 'estornado: não aparece mais como pago');
  assert.equal(await vendasHoje(), vendasAntes, 'venda cancelada não fica no fluxo de caixa');
  assert.equal(get(`SELECT uses FROM coupons WHERE code = 'UMAVEZ'`).uses, 0, 'cupom pode ser usado de novo');
  // pontos: voltam os 200 usados e saem os ganhos na venda
  assert.equal(get('SELECT points FROM customers WHERE id = ?', cid).points, pontosDepoisDaVenda - sale.data.points_awarded + 200);
  await api('/cash/close', { method: 'POST', token: admin, body: { counted: { dinheiro: 10000 } } });
  setSetting('loyalty', loyalty);
});

test('produto de categoria desligada não entra em pedido do cardápio', async () => {
  const cats = (await api('/categories', { token: admin })).data;
  const p = (await api('/products', { token: admin })).data.find((x) => x.variants[0]?.id === simple.id);
  const cat = cats.find((c) => c.id === p.category_id);
  await api(`/categories/${cat.id}`, { method: 'PUT', token: admin, body: { ...cat, active: 0 } });
  const r = await pub({});
  assert.equal(r.status, 400);
  assert.match(r.data.error, /não está disponível/);
  assert.equal((await pdv({})).status, 201, 'no balcão continua vendendo');
  await api(`/categories/${cat.id}`, { method: 'PUT', token: admin, body: { ...cat, active: 1 } });
});

test('limite de pedidos do cardápio: por telefone, sem barrar vários clientes no mesmo IP', async () => {
  const mesmoIp = (phone) => fetch(`${base}/public/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.200.0.1' },
    body: JSON.stringify({ type: 'retirada', customer: { name: 'Cliente', phone }, payment_method: 'pix', items: [item()] }),
  });
  // 12 clientes diferentes saindo pelo mesmo IP (NAT da operadora)
  for (let i = 0; i < 12; i++) assert.equal((await mesmoIp(`119700000${String(i).padStart(2, '0')}`)).status, 201);
  // o mesmo telefone fazendo pedido atrás de pedido é barrado no 6º
  for (let i = 0; i < 5; i++) assert.equal((await mesmoIp('11960000000')).status, 201);
  const r = await mesmoIp('11960000000');
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /deste telefone/);
});
