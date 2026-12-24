import { fail } from './auth.js';
import { today } from './db.js';

export const int = (v, def = null) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};
export const num = (v, def = null) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};
// maior valor aceito em qualquer campo de dinheiro: R$ 10 milhões (acima disso é erro de digitação e perde precisão)
export const MAX_CENTS = 1e9;
export const cents = (v) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0) fail(400, 'Valor inválido');
  if (n > MAX_CENTS) fail(400, 'Valor alto demais');
  return n;
};
export const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);
export const str = (v, max = 500) => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
};
export const required = (v, label, max = 200) => {
  const s = str(v, max);
  if (!s) fail(400, `Informe ${label}`);
  return s;
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Data AAAA-MM-DD que existe no calendário (30/02 ou mês 13 viram o padrão) */
export const date = (v, def = null) => {
  const s = String(v || '');
  if (!DATE.test(s)) return def;
  const d = new Date(s + 'T12:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : def;
};

// Período padrão: últimos 30 dias. maxDays limita períodos percorridos dia a dia (ex.: fluxo de caixa).
export function range(query, days = 30, { maxDays = null } = {}) {
  const to = date(query.to, today());
  const d = new Date(to + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - (days - 1));
  const from = date(query.from, d.toISOString().slice(0, 10));
  if (from > to) fail(400, 'A data inicial é depois da data final');
  if (maxDays && Date.parse(to) - Date.parse(from) >= maxDays * 86400e3) fail(400, `Escolha um período de até ${maxDays} dias`);
  return { from, to, fromTs: `${from} 00:00:00`, toTs: `${to} 23:59:59` };
}

export const addDays = (ymd, n) => {
  const d = new Date(ymd + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const addMonths = (ymd, n) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
};

export function toCsv(rows, columns) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(';');
  const body = rows.map((r) => columns.map((c) => esc(c.value(r))).join(';'));
  return '﻿' + [head, ...body].join('\n');
}

export const money = (c) => (c / 100).toFixed(2).replace('.', ',');
