import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Toda pasta em lojas/ precisa subir: dados válidos, banco criado, cardápio no ar e dados de demonstração gerados
const root = join(import.meta.dirname, '..', '..');
const lojas = readdirSync(join(root, 'lojas'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, 'lojas', d.name, 'loja.json')))
  .map((d) => d.name);

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// roda dentro de um processo novo para cada loja (a loja é escolhida ao carregar o servidor)
const SCRIPT = `
const { app } = await import('./server/index.js');
const db = await import('./server/db.js');
const { publicStore } = await import('./server/routes/public.js');
const { generateDemoData } = await import('./server/demo-data.js');
const n = (t) => db.get('SELECT COUNT(*) AS n FROM ' + t).n;
const before = { categories: n('categories'), products: n('products'), variants: n('product_variants') };
const store = publicStore();
generateDemoData();
const orders = db.all('SELECT id, subtotal_cents, discount_cents, delivery_fee_cents, total_cents FROM orders');
const badTotals = orders.filter((o) => o.total_cents !== o.subtotal_cents + o.delivery_fee_cents - o.discount_cents).length;
console.log(JSON.stringify({ ...before, name: store.name, status: store.status, orders: orders.length, badTotals }));
process.exit(0);
`;

for (const loja of lojas) {
  test(`loja ${loja}: loja.json e catalogo.json válidos`, () => {
    const cfg = JSON.parse(readFileSync(join(root, 'lojas', loja, 'loja.json'), 'utf8'));
    const catalog = JSON.parse(readFileSync(join(root, 'lojas', loja, 'catalogo.json'), 'utf8'));
    assert.ok(cfg.store?.name, 'nome da loja');
    for (const d of DAYS) {
      const h = cfg.store.hours?.[d];
      if (!h) continue;
      assert.ok(HHMM.test(h.open) && HHMM.test(h.close), `horário de ${d}: ${h.open}–${h.close}`);
    }
    for (const [name, fee] of cfg.zones || []) assert.ok(name && Number.isInteger(fee) && fee >= 0, `bairro ${name}: taxa em centavos`);
    // arquivos servidos da pasta public/ da loja: ícones do app (manifesto), logo e fotos do cardápio
    const file = (path) => existsSync(join(root, 'lojas', loja, 'public', path));
    for (const icon of ['/img/icon-192.png', '/img/icon-512.png']) assert.ok(file(icon), `falta ${icon} (ícone do app)`);
    if (cfg.store.logo && !cfg.store.logo.startsWith('data:')) assert.ok(file(cfg.store.logo), `falta o logo ${cfg.store.logo}`);
    assert.ok(Array.isArray(catalog) && catalog.length, 'cardápio com categorias');
    for (const cat of catalog) {
      for (const p of cat.products) {
        const where = `${cat.name} → ${p.name}`;
        if (p.image) assert.ok(file(p.image), `${where}: falta a foto ${p.image}`);
        assert.ok(p.variants?.length, `${where}: sem preço`);
        for (const v of p.variants) assert.ok(Number.isFinite(v.price) && v.price >= 0, `${where}: preço inválido`);
        const groups = p.option_groups || [];
        assert.equal(new Set(groups.map((g) => g.name)).size, groups.length, `${where}: grupos com o mesmo nome`);
        for (const g of groups) {
          const min = g.min || 0;
          const max = g.max || 1;
          const names = g.options.map((o) => o.name);
          assert.equal(new Set(names).size, names.length, `${where} / ${g.name}: opção repetida`);
          assert.ok(min <= max, `${where} / ${g.name}: mínimo maior que o máximo`);
          assert.ok(g.repeat || min <= names.length, `${where} / ${g.name}: mínimo maior que as opções`);
          for (const o of g.options) assert.ok(Number.isFinite(o.price ?? 0) && (o.price ?? 0) >= 0, `${where} / ${g.name} / ${o.name}: preço`);
        }
      }
    }
  });

  test(`loja ${loja}: sobe, cria o cardápio e gera a demonstração sem erro`, () => {
    const out = execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', SCRIPT], {
      cwd: root,
      env: { ...process.env, LOJA: loja, DB_PATH: ':memory:', ADMIN_PASSWORD: 'teste123' },
      encoding: 'utf8',
      timeout: 60e3,
    });
    const r = JSON.parse(out.trim().split('\n').at(-1));
    const catalog = JSON.parse(readFileSync(join(root, 'lojas', loja, 'catalogo.json'), 'utf8'));
    assert.equal(r.categories, catalog.length);
    assert.equal(r.products, catalog.reduce((s, c) => s + c.products.length, 0));
    assert.ok(r.variants >= r.products);
    assert.equal(r.name, JSON.parse(readFileSync(join(root, 'lojas', loja, 'loja.json'), 'utf8')).store.name);
    assert.equal(r.badTotals, 0, 'total = subtotal + entrega − desconto em todos os pedidos de demonstração');
  });
}

test('loja que não existe: erro dizendo qual arquivo falta', () => {
  assert.throws(
    () => execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', `await import('./server/index.js');`], {
      cwd: root, env: { ...process.env, LOJA: 'loja-que-nao-existe', DB_PATH: ':memory:', ADMIN_PASSWORD: 'x' }, encoding: 'utf8', stdio: 'pipe',
    }),
    (e) => /lojas\/loja-que-nao-existe\/loja\.json \(arquivo não existe/.test(e.stderr),
  );
});
