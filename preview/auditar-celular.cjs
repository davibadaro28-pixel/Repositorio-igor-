// Audita o sistema no celular: abre cada tela, mede o que passa da borda e tira foto.
// uso: node preview/auditar-celular.cjs <pasta-da-prévia> <pasta-de-saída>
// (gere a prévia com: node preview/build.mjs <pasta> --loja=<loja>)
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.json':'application/json','.svg':'image/svg+xml','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};
const ROTAS = ['/admin','/admin/pedidos','/admin/pdv','/admin/cozinha','/admin/encomendas','/admin/caixa','/admin/produtos','/admin/estoque','/admin/financeiro','/admin/fiscal','/admin/clientes','/admin/entregas','/admin/cupons','/admin/relatorios','/admin/integracoes','/admin/configuracoes','/admin/usuarios'];
(async () => {
  const [dir, out] = [process.argv[2], process.argv[3]]; fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { let p = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(p)]||'application/octet-stream'); r.end(fs.readFileSync(p)); }).listen(0);
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('response', (r) => { if (r.status() >= 400) errs.push(r.status()+' '+r.url().split('/').slice(3).join('/')); });
  await pg.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(2500);
  const medir = () => pg.evaluate(() => {
    const W = screen.width, doc = document.documentElement;
    const fora = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      // ignora o que está dentro de um contêiner com rolagem horizontal própria
      let p = el.parentElement, rolavel = false; while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) { rolavel = true; break; } p = p.parentElement; }
      if (rolavel) continue;
      if (r.right > W + 1 || r.left < -1) fora.push({ tag: el.tagName.toLowerCase(), cls: (el.className && el.className.baseVal === undefined ? String(el.className) : '').slice(0, 80), txt: (el.innerText || '').trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    }
    // fica só com os mais externos
    return { W, viewport: window.innerWidth, scrollW: doc.scrollWidth, fora: fora.slice(0, 8), nfora: fora.length };
  });
  const res = {};
  const foto = async (nome) => { await pg.waitForTimeout(1200); const m = await medir(); res[nome] = m; await pg.screenshot({ path: path.join(out, nome.replace(/\//g,'_') + '.png') }); };
  await foto('/cardapio');
  // loja
  await pg.getByRole('button', { name: /Loja|Painel da loja/ }).first().click(); await pg.waitForTimeout(2500);
  for (const r of ROTAS) {
    // MemoryRouter: navega pelos links do menu
    const ok = await pg.evaluate((to) => { const a = [...document.querySelectorAll('a')].find(x => x.getAttribute('href') === to); if (a) { a.click(); return true; } return false; }, r);
    if (!ok) { res[r] = { erro: 'link não encontrado' }; continue; }
    await foto(r);
  }
  await pg.getByRole('button', { name: /Entregador|App do entregador/ }).first().click(); await pg.waitForTimeout(2000);
  await foto('/entregador');
  fs.writeFileSync(path.join(out, 'resultado.json'), JSON.stringify({ res, errs }, null, 1));
  for (const [k, v] of Object.entries(res)) console.log(k.padEnd(24), v.erro || `tela ${v.W} página ${v.viewport} rolagem ${v.scrollW} itens fora ${v.nfora}`);
  console.log('erros:', errs.length ? [...new Set(errs)].slice(0, 30) : 'nenhum');
  await b.close(); srv.close();
})();
