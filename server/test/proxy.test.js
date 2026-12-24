import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// Servidor exposto sem proxy (TRUST_PROXY=false): o cabeçalho X-Forwarded-For não troca o IP do limite de tentativas
process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'admin123';
process.env.TRUST_PROXY = 'false';

const { app } = await import('../index.js');
let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

test('sem proxy confiável, X-Forwarded-For falso não escapa do limite de login por IP', async () => {
  const tentativa = (i) => fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `200.1.1.${i}` },
    body: JSON.stringify({ login: 'admin', password: 'errada' }),
  });
  for (let i = 0; i < 10; i++) assert.equal((await tentativa(i)).status, 401);
  assert.equal((await tentativa(99)).status, 429);
});
