import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { db, all, get, run, now, getSetting, setSetting } from '../db.js';
import {
  createSession, fail, hashPassword, PERMISSIONS, requireAuth, requireModule, verifyPassword,
} from '../auth.js';
import { subscribe } from '../realtime.js';
import { fiscalConfig } from '../fiscal/service.js';
import { DAYS, HHMM } from '../services/orders.js';
import { rateLimit } from './public.js';
import { bool, cents, int, required, str } from '../util.js';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || join(import.meta.dirname, '..', 'data', 'uploads');

const r = Router();

// ---------- Login ----------

// Senhas erradas por login (além do limite por IP): segura tentativas vindas de vários endereços
const LOGIN_FAILS = 30;
const LOGIN_WINDOW = 15 * 60e3;
const loginFails = new Map();
// login inexistente também passa pelo scrypt: o tempo de resposta não revela quais logins existem
let dummyHash;

r.post('/auth/login', rateLimit(10, 10 * 60e3), (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase().slice(0, 60);
  const t = Date.now();
  const fails = (loginFails.get(login) || []).filter((x) => t - x < LOGIN_WINDOW);
  if (fails.length >= LOGIN_FAILS) fail(429, 'Muitas tentativas com este login. Aguarde 15 minutos.');
  const u = get('SELECT * FROM users WHERE login = ? AND active = 1', login);
  dummyHash ??= hashPassword(randomBytes(8).toString('hex'));
  const ok = verifyPassword(String(req.body.password || ''), u ? u.password_hash : dummyHash) && !!u;
  if (!ok) {
    if (loginFails.size > 10000) loginFails.clear();
    loginFails.set(login, [...fails, t]);
    fail(401, 'Login ou senha incorretos');
  }
  loginFails.delete(login);
  run('DELETE FROM sessions WHERE expires_at <= ?', now()); // limpa sessões vencidas
  const token = createSession(u.id);
  res.json({ token, user: { id: u.id, name: u.name, login: u.login, role: u.role, permissions: PERMISSIONS[u.role] } });
});

r.post('/auth/logout', (req, res) => {
  if (req.token) run('DELETE FROM sessions WHERE token = ?', req.token);
  res.json({ ok: true });
});

r.get('/auth/me', requireAuth, (req, res) => res.json({ ...req.user, permissions: PERMISSIONS[req.user.role] }));

r.post('/auth/password', requireAuth, (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!verifyPassword(String(req.body.current || ''), u.password_hash)) fail(400, 'Senha atual incorreta');
  const next = String(req.body.password || '');
  if (next.length < 6) fail(400, 'A nova senha precisa ter pelo menos 6 caracteres');
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(next), u.id);
  run('DELETE FROM sessions WHERE user_id = ? AND token != ?', u.id, req.token);
  res.json({ ok: true });
});

// Tempo real (painel, cozinha, entregador)
r.get('/stream', requireAuth, subscribe);

// ---------- Configurações ----------

const SETTING_KEYS = ['store', 'payment_methods', 'loyalty'];
const SEGMENTS = ['doceria', 'festas', 'hamburgueria', 'acaiteria', 'outro'];
const FONTS = ['script', 'classica', 'pixel', 'impacto', 'moderna', 'retro'];
const HEX = /^#[0-9a-f]{6}$/i;
/** Aparência do cardápio e do painel: cor principal, fonte do nome e borda do topo */
function cleanTheme(theme, cur = {}) {
  const t = theme && typeof theme === 'object' ? theme : {};
  return {
    color: HEX.test(t.color) ? t.color.toLowerCase() : cur.color || '#973358',
    font: FONTS.includes(t.font) ? t.font : cur.font || 'script',
    style: ['renda', 'reto', 'onda'].includes(t.style) ? t.style : cur.style || 'renda',
    ...(HEX.test(t.bg ?? cur.bg) ? { bg: (t.bg ?? cur.bg).toLowerCase() } : {}),
  };
}

const DAY_LABELS = { sunday: 'no domingo', monday: 'na segunda', tuesday: 'na terça', wednesday: 'na quarta', thursday: 'na quinta', friday: 'na sexta', saturday: 'no sábado' };
/** Horário de funcionamento: os 7 dias com aberto/fechado e horas HH:MM (fechar 00:00 = meia-noite) */
function cleanHours(hours, cur = {}) {
  const src = hours && typeof hours === 'object' ? hours : cur;
  const out = {};
  for (const d of DAYS) {
    const x = (src[d] && typeof src[d] === 'object' ? src[d] : cur[d]) || {};
    const active = !!x.active;
    const valid = HHMM.test(String(x.open)) && HHMM.test(String(x.close));
    if (active && !valid) fail(400, `Horário inválido ${DAY_LABELS[d]}: use horas como 18:00`);
    out[d] = { active, open: valid ? x.open : '09:00', close: valid ? x.close : '18:00' };
  }
  return out;
}

r.get('/settings', requireAuth, (_req, res) => {
  const out = {};
  for (const k of SETTING_KEYS) out[k] = getSetting(k);
  // só o resumo da nota fiscal (sem tokens): o painel decide se mostra "Emitir NFC-e"; o resto fica em /fiscal/config
  const { enabled, provider, ambiente, auto_emit: autoEmit, razao_social: razaoSocial } = fiscalConfig();
  out.fiscal = { enabled, provider, ambiente, auto_emit: autoEmit, razao_social: razaoSocial };
  res.json(out);
});

r.put('/settings/:key', requireModule('configuracoes'), (req, res) => {
  const key = req.params.key;
  if (!SETTING_KEYS.includes(key)) fail(404, 'Configuração desconhecida');
  let value = req.body;
  if (key === 'store') {
    const cur = getSetting('store');
    value = {
      ...cur,
      ...value,
      name: required(value.name ?? cur.name, 'o nome da loja', 80),
      whatsapp: String(value.whatsapp ?? cur.whatsapp).replace(/\D/g, ''),
      min_order_cents: cents(value.min_order_cents ?? cur.min_order_cents),
      prep_time_min: Math.max(0, int(value.prep_time_min ?? cur.prep_time_min, 30)),
      delivery_time_min: Math.max(0, int(value.delivery_time_min ?? cur.delivery_time_min, 60)),
      accepting_orders: !!(value.accepting_orders ?? cur.accepting_orders),
      delivery_enabled: !!(value.delivery_enabled ?? cur.delivery_enabled),
      pickup_enabled: !!(value.pickup_enabled ?? cur.pickup_enabled),
      scheduling_enabled: !!(value.scheduling_enabled ?? cur.scheduling_enabled),
      allow_out_of_zone: !!(value.allow_out_of_zone ?? cur.allow_out_of_zone),
      hours: cleanHours(value.hours, cur.hours),
      // logo enviado pelo painel (ou foto embutida na prévia); vazio = iniciais do nome
      logo: value.logo === '' ? '' : /^(\/uploads\/|\/img\/|img\/|data:image\/)/.test(String(value.logo ?? '')) ? String(value.logo) : cur.logo,
      segment: SEGMENTS.includes(value.segment) ? value.segment : cur.segment || 'doceria',
      theme: cleanTheme(value.theme, cur.theme),
      about: String(value.about ?? cur.about ?? '').slice(0, 800),
      // fotos das mesas no topo do cardápio (só caminhos de imagem da loja)
      gallery: (Array.isArray(value.gallery) ? value.gallery : cur.gallery || [])
        .filter((g) => /^(\/uploads\/|\/img\/|img\/|data:image\/)/.test(String(g))).slice(0, 16),
      per_guest: Math.max(1, Math.min(int(value.per_guest ?? cur.per_guest, 5), 30)),
    };
  }
  if (key === 'payment_methods') {
    if (!Array.isArray(value) || !value.length) fail(400, 'Lista inválida');
    value = value.map((m) => {
      const label = required(m?.label, 'o nome da forma de pagamento', 80);
      const id = required(m.id, 'o código', 30).toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!id) fail(400, `Código inválido em "${label}": use letras e números`);
      return { id, label, fee_pct: Math.max(0, Math.min(Number(m.fee_pct) || 0, 50)), active: !!m.active, online: !!m.online };
    });
    // o código identifica a forma nos pedidos, no caixa e na nota: não pode repetir
    const dup = value.find((m, i) => value.findIndex((x) => x.id === m.id) !== i);
    if (dup) fail(400, `Código repetido: "${dup.id}"`);
  }
  if (key === 'loyalty') {
    value = {
      enabled: !!value.enabled,
      points_per_real: Math.max(0, Number(value.points_per_real) || 0),
      redeem_points: Math.max(1, int(value.redeem_points, 100)),
      redeem_value_cents: cents(value.redeem_value_cents || 0),
    };
  }
  setSetting(key, value);
  res.json(getSetting(key));
});

// ---------- Usuários ----------

r.get('/users', requireModule('usuarios'), (_req, res) => {
  res.json(all('SELECT id, name, login, role, phone, delivery_fee_cents, active, created_at FROM users ORDER BY active DESC, name'));
});

function userFields(b) {
  if (!PERMISSIONS[b.role]) fail(400, 'Perfil inválido');
  return [required(b.name, 'o nome', 80), required(b.login, 'o login', 40).toLowerCase(), b.role, str(b.phone, 20), cents(b.delivery_fee_cents || 0), bool(b.active ?? 1)];
}

r.post('/users', requireModule('usuarios'), (req, res) => {
  const f = userFields(req.body);
  if (get('SELECT 1 FROM users WHERE login = ?', f[1])) fail(400, 'Login já usado');
  const pass = String(req.body.password || '');
  if (pass.length < 6) fail(400, 'A senha precisa ter pelo menos 6 caracteres');
  const x = run(
    'INSERT INTO users (name, login, role, phone, delivery_fee_cents, active, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ...f, hashPassword(pass), now(),
  );
  res.status(201).json(get('SELECT id, name, login, role, phone, delivery_fee_cents, active FROM users WHERE id = ?', x.lastInsertRowid));
});

r.put('/users/:id', requireModule('usuarios'), (req, res) => {
  const id = int(req.params.id);
  if (!get('SELECT 1 FROM users WHERE id = ?', id)) fail(404, 'Usuário não encontrado');
  const f = userFields(req.body);
  if (get('SELECT 1 FROM users WHERE login = ? AND id != ?', f[1], id)) fail(400, 'Login já usado');
  if (id === req.user.id && (f[2] !== 'admin' || !f[5])) fail(400, 'Você não pode remover seu próprio acesso de administrador');
  run('UPDATE users SET name = ?, login = ?, role = ?, phone = ?, delivery_fee_cents = ?, active = ? WHERE id = ?', ...f, id);
  if (req.body.password) {
    if (String(req.body.password).length < 6) fail(400, 'A senha precisa ter pelo menos 6 caracteres');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(req.body.password)), id);
    run('DELETE FROM sessions WHERE user_id = ?', id);
  }
  if (!f[5]) run('DELETE FROM sessions WHERE user_id = ?', id);
  res.json(get('SELECT id, name, login, role, phone, delivery_fee_cents, active FROM users WHERE id = ?', id));
});

// ---------- Backup do banco (cópia consistente, só administrador) ----------

r.get('/backup', requireModule('usuarios'), (_req, res) => {
  const file = join(tmpdir(), `backup-${randomBytes(6).toString('hex')}.db`);
  db.exec(`VACUUM INTO '${file}'`);
  const slug = String(getSetting('store', {}).name || 'loja').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'loja';
  res.download(file, `${slug}-backup-${now().slice(0, 10)}.db`, () => rmSync(file, { force: true }));
});

// ---------- Upload de imagens (fotos de produtos) ----------

const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// o conteúdo tem de ser mesmo a imagem declarada (assinatura dos primeiros bytes)
const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x),
  'image/webp': (b) => String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP',
};

r.post('/upload', requireModule('produtos', 'configuracoes'), (req, res) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.data_url || ''));
  if (!m) fail(400, 'Envie uma imagem JPG, PNG ou WEBP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3 * 1024 * 1024) fail(400, 'Imagem muito grande (máx. 3 MB)');
  if (!MAGIC[m[1]](buf)) fail(400, 'O arquivo não é uma imagem JPG, PNG ou WEBP válida');
  mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}.${MIME[m[1]]}`;
  writeFileSync(join(UPLOAD_DIR, name), buf);
  res.status(201).json({ url: `/uploads/${name}` });
});

export default r;
