// Gera o PDF dos planos: node gerar-pdf.cjs planos.html planos-sua-hamburgueria.pdf
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [src, out] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage();
  const erros = []; p.on('requestfailed', (r) => erros.push(r.url())); p.on('pageerror', (e) => erros.push(e.message));
  await p.goto('file://' + path.resolve(src), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const fam = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
  await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('fontes', [...new Set(fam)].join(','), 'erros', erros.length ? erros : 'nenhum');
  await b.close();
})();
