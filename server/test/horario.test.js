import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// Horário de funcionamento (fuso de São Paulo): fechar à meia-noite e expediente que passa da meia-noite
process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'admin123';

const { app } = await import('../index.js');
const { getSetting, setSetting, run } = await import('../db.js');
const { storeStatus } = await import('../services/orders.js');

let server;
let base;
let admin;

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  admin = (await api('/auth/login', { method: 'POST', body: { login: 'admin', password: 'admin123' } })).data.token;
});

after(() => server.close());

const week = (day) => Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((d) => [d, { ...day }]));

test('loja que fecha à meia-noite (00:00) fica aberta à noite', () => {
  const store = { accepting_orders: true, hours: week({ active: true, open: '18:00', close: '00:00' }) };
  // 2026-12-25 é sexta-feira
  assert.deepEqual(storeStatus(store, '2026-12-25 20:30:00'), { open: true, closes_at: '00:00' });
  assert.equal(storeStatus(store, '2026-12-25 23:59:00').open, true);
  assert.equal(storeStatus(store, '2026-12-25 17:59:00').open, false);
  assert.equal(storeStatus(store, '2026-12-26 00:00:00').open, false, 'meia-noite em ponto já fechou');
});

test('expediente que passa da meia-noite vale na madrugada do dia seguinte', () => {
  const hours = week({ active: false, open: '18:00', close: '23:00' });
  hours.friday = { active: true, open: '18:00', close: '02:00' };
  const store = { accepting_orders: true, hours };
  assert.equal(storeStatus(store, '2026-12-25 23:00:00').open, true, 'sexta à noite');
  assert.deepEqual(storeStatus(store, '2026-12-26 01:30:00'), { open: true, closes_at: '02:00' }, 'madrugada de sábado ainda é o expediente de sexta');
  assert.equal(storeStatus(store, '2026-12-26 02:00:00').open, false);
  assert.equal(storeStatus(store, '2026-12-26 20:00:00').reason, 'Fechado hoje', 'sábado fechado');
  assert.equal(storeStatus(store, '2026-12-25 12:00:00').reason, 'Abrimos das 18:00 às 02:00');
});

test('horário comum e pedidos pausados continuam iguais', () => {
  const store = { accepting_orders: true, hours: week({ active: true, open: '11:00', close: '21:00' }) };
  assert.equal(storeStatus(store, '2026-12-24 10:59:00').open, false);
  assert.equal(storeStatus(store, '2026-12-24 11:00:00').open, true);
  assert.equal(storeStatus(store, '2026-12-24 21:00:00').open, false);
  assert.equal(storeStatus({ ...store, accepting_orders: false }, '2026-12-24 12:00:00').reason, 'Pedidos pausados no momento');
});

test('encomenda agendada para a madrugada dentro do expediente da noite anterior é aceita', async () => {
  const store = getSetting('store');
  const hours = week({ active: false, open: '18:00', close: '23:00' });
  // o dia de amanhã (São Paulo) abre às 18:00 e fecha às 02:00
  const amanha = new Date(Date.now() + 86400e3).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const depois = new Date(Date.parse(`${amanha}T12:00:00Z`) + 86400e3).toISOString().slice(0, 10);
  const dia = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(`${amanha}T12:00:00Z`).getUTCDay()];
  hours[dia] = { active: true, open: '18:00', close: '02:00' };
  setSetting('store', { ...store, hours, scheduling_enabled: true });
  const { data: menu } = await api('/public/menu');
  const variant = menu.categories.flatMap((c) => c.products).find((p) => !p.option_groups.length && !p.lead_time_hours).variants[0];
  const body = (when) => ({ type: 'retirada', customer: { name: 'Ana', phone: '11977776666' }, payment_method: 'pix', scheduled_for: when, items: [{ variant_id: variant.id, qty: 1 }] });
  const ok = await api('/public/orders', { method: 'POST', body: body(`${depois} 01:00`) });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const fora = await api('/public/orders', { method: 'POST', body: body(`${depois} 03:00`) });
  assert.equal(fora.status, 400);
  setSetting('store', store);
});

test('salvar horário: valida as horas e aceita fechar à meia-noite', async () => {
  const cur = (await api('/settings', { token: admin })).data.store;
  const bad = await api('/settings/store', { method: 'PUT', token: admin, body: { ...cur, hours: { ...cur.hours, friday: { active: true, open: '25:00', close: '23:00' } } } });
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /sexta/);
  const lixo = await api('/settings/store', { method: 'PUT', token: admin, body: { ...cur, hours: 'x' } });
  assert.equal(lixo.status, 200);
  assert.deepEqual(lixo.data.hours, cur.hours, 'formato inválido mantém o horário salvo');
  const ok = await api('/settings/store', { method: 'PUT', token: admin, body: { ...cur, hours: { ...cur.hours, saturday: { active: true, open: '18:00', close: '00:00' } } } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data.hours.saturday, { active: true, open: '18:00', close: '00:00' });
});

test('sem bairro cadastrado o cardápio oferece só retirada', async () => {
  const store = getSetting('store');
  setSetting('store', { ...store, delivery_enabled: true, allow_out_of_zone: false });
  run('UPDATE delivery_zones SET active = 0');
  assert.equal((await api('/public/store')).data.delivery_enabled, false);
  const { data: menu } = await api('/public/menu');
  const variant = menu.categories.flatMap((c) => c.products).find((p) => !p.option_groups.length && !p.lead_time_hours).variants[0];
  const r = await api('/public/orders', {
    method: 'POST',
    body: { type: 'entrega', customer: { name: 'Ana', phone: '11977776666' }, payment_method: 'pix', address: { street: 'Rua A', number: '1' }, items: [{ variant_id: variant.id, qty: 1 }] },
  });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Delivery indisponível/);
  setSetting('store', { ...store, allow_out_of_zone: true });
  assert.equal((await api('/public/store')).data.delivery_enabled, true, 'aceita endereço fora dos bairros');
  run('UPDATE delivery_zones SET active = 1');
  setSetting('store', store);
});
