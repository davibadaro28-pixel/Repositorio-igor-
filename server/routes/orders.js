import { Router } from 'express';
import { all, get, run, tx, now, today } from '../db.js';
import { fail, requireModule } from '../auth.js';
import { addPayments, createOrder, getOrder, hydrate, paymentMethods, scheduledAt, setStatus, STATUSES } from '../services/orders.js';
import { broadcast } from '../realtime.js';
import { date, int, str } from '../util.js';

const r = Router();

// situação da última nota fiscal de cada pedido (selo no quadro e no histórico)
const FISCAL_COLS = `(SELECT f.status FROM fiscal_docs f WHERE f.order_id = o.id ORDER BY f.id DESC LIMIT 1) AS fiscal_status,
  (SELECT f.alert FROM fiscal_docs f WHERE f.order_id = o.id ORDER BY f.id DESC LIMIT 1) AS fiscal_alert`;
const view = requireModule('pedidos', 'pdv', 'cozinha', 'encomendas', 'caixa');
// lançar pedido, receber pagamento e alterar dados: PDV e caixa (a cozinha só vê os pedidos e muda o preparo)
const manage = requireModule('pdv', 'caixa');

function itemsFor(ids) {
  if (!ids.length) return new Map();
  const rows = all(`SELECT * FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ...ids);
  return Map.groupBy(rows.map((i) => ({ ...i, options: JSON.parse(i.options) })), (i) => i.order_id);
}

// Pedidos em andamento + concluídos/cancelados de hoje (Kanban, cozinha)
r.get('/orders/board', view, (_req, res) => {
  const t = today();
  const orders = all(
    `SELECT o.*, u.name AS courier_name, ${FISCAL_COLS} FROM orders o LEFT JOIN users u ON u.id = o.courier_id
     WHERE o.status NOT IN ('concluido','cancelado') OR substr(o.updated_at, 1, 10) = ?
     ORDER BY COALESCE(o.scheduled_for, o.created_at), o.id`, t,
  ).map(hydrate);
  const items = itemsFor(orders.map((o) => o.id));
  res.json(orders.map((o) => ({ ...o, items: items.get(o.id) || [] })));
});

r.get('/orders', view, (req, res) => {
  const where = [];
  const params = [];
  const statuses = String(req.query.status || '').split(',').filter((s) => STATUSES.includes(s));
  if (statuses.length) { where.push(`o.status IN (${statuses.map(() => '?').join(',')})`); params.push(...statuses); }
  const dateField = req.query.by === 'scheduled' ? 'o.scheduled_for' : 'o.created_at';
  if (date(req.query.from)) { where.push(`${dateField} >= ?`); params.push(`${req.query.from} 00:00:00`); }
  if (date(req.query.to)) { where.push(`${dateField} <= ?`); params.push(`${req.query.to} 23:59:59`); }
  if (req.query.scheduled === '1') where.push('o.scheduled_for IS NOT NULL');
  if (['entrega', 'retirada', 'balcao'].includes(req.query.type)) { where.push('o.type = ?'); params.push(req.query.type); }
  if (req.query.channel) { where.push('o.channel = ?'); params.push(String(req.query.channel)); }
  if (int(req.query.customer_id)) { where.push('o.customer_id = ?'); params.push(int(req.query.customer_id)); }
  const q = str(req.query.q, 80);
  if (q) {
    where.push('(o.customer_name LIKE ? OR o.customer_phone LIKE ? OR CAST(o.id AS TEXT) = ? OR o.code = ?)');
    params.push(`%${q}%`, `%${q.replace(/\D/g, '') || q}%`, q.replace('#', ''), q.toUpperCase());
  }
  const limit = Math.min(Math.max(int(req.query.limit, 200), 1), 1000);
  const orders = all(
    `SELECT o.*, u.name AS courier_name, ${FISCAL_COLS} FROM orders o LEFT JOIN users u ON u.id = o.courier_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${req.query.by === 'scheduled' ? 'o.scheduled_for ASC' : 'o.id DESC'} LIMIT ?`, ...params, limit,
  ).map(hydrate);
  const items = itemsFor(orders.map((o) => o.id));
  res.json(orders.map((o) => ({ ...o, items: items.get(o.id) || [] })));
});

r.get('/orders/:id', view, (req, res) => {
  const o = getOrder(int(req.params.id));
  if (!o) fail(404, 'Pedido não encontrado');
  res.json(o);
});

r.post('/orders', manage, (req, res) => {
  res.status(201).json(createOrder(req.body, { user: req.user }));
});

r.post('/orders/:id/status', requireModule('pedidos', 'pdv', 'cozinha', 'caixa'), (req, res) => {
  const status = String(req.body.status);
  if (req.user.role === 'cozinha' && !['confirmado', 'preparo', 'pronto'].includes(status)) fail(403, 'A cozinha só altera o preparo');
  res.json(setStatus(int(req.params.id), status, req.user, { reason: str(req.body.reason, 300), note: str(req.body.note, 300) }));
});

r.post('/orders/:id/payments', manage, (req, res) => {
  res.json(addPayments(int(req.params.id), Array.isArray(req.body.payments) ? req.body.payments : [], req.user));
});

r.patch('/orders/:id', manage, (req, res) => {
  const id = int(req.params.id);
  const order = get('SELECT * FROM orders WHERE id = ?', id);
  if (!order) fail(404, 'Pedido não encontrado');
  // tudo ou nada: um campo inválido não deixa os outros salvos pela metade
  tx(() => patchOrder(id, req.body || {}));
  broadcast('order', { id, status: order.status });
  res.json(getOrder(id));
});

function patchOrder(id, body) {
  if ('courier_id' in body) {
    const cid = int(body.courier_id);
    if (cid && !get(`SELECT 1 FROM users WHERE id = ? AND role = 'entregador' AND active = 1`, cid)) fail(400, 'Entregador inválido');
    run('UPDATE orders SET courier_id = ?, updated_at = ? WHERE id = ?', cid || null, now(), id);
  }
  if ('notes' in body) run('UPDATE orders SET notes = ?, updated_at = ? WHERE id = ?', str(body.notes, 500), now(), id);
  if ('scheduled_for' in body) {
    run('UPDATE orders SET scheduled_for = ?, updated_at = ? WHERE id = ?', scheduledAt(body.scheduled_for, 'Data inválida'), now(), id);
  }
  if ('payment_method' in body) {
    const method = str(body.payment_method, 30);
    if (method && !paymentMethods().some((m) => m.id === method && m.active)) fail(400, 'Forma de pagamento inválida');
    run('UPDATE orders SET payment_method = ?, updated_at = ? WHERE id = ?', method, now(), id);
  }
}

export default r;
