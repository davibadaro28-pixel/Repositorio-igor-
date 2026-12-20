// Renderiza os vídeos quadro a quadro no Chromium (WebGL por software) e monta o MP4 sem som com o ffmpeg.
// Uso:
//   node render.cjs video <pasta-saida> V01 V02 ...   [--paralelo 3]   (grava <id>.mp4 e <id>.cues.json)
//   node render.cjs quadros <pasta-saida> V01 1.2,4.5,9          (grava quadros para conferir)
//   node render.cjs faixa <pasta-saida> V01 0 14.4 [partes]       (só um trecho, em partes paralelas emendadas)
// Serve a raiz do repositório num servidor local (o motor carrega as telas, as fotos e o three.js por HTTP).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const RAIZ = path.resolve(__dirname, '..', '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function servidor() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const f = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => ok(s));
  });
}
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb', '--font-render-hinting=none'];

async function abre(browser, porta, id) {
  // vídeo horizontal (formato 16x9 no roteiro): outra página do motor, em 1920x1080
  const spec = JSON.parse(fs.readFileSync(path.join(__dirname, 'roteiros', `${id}.json`), 'utf8'));
  const largo = spec.formato === '16x9';
  const page = await browser.newPage({ viewport: largo ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto(`http://127.0.0.1:${porta}/marketing/videos-hamburgueria/motor/${largo ? 'tour169' : 'index'}.html?v=${id}`);
  try { await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 }); }
  catch (e) { throw new Error(`${id}: não carregou: ${erros.join(' | ') || e.message}`); }
  if (erros.length) console.error(`${id}: erros na página: ${erros.join(' | ')}`);
  page.erros = erros;
  return page;
}

async function video(browser, porta, id, saida, faixa = null) {
  const page = await abre(browser, porta, id);
  const D = await page.evaluate(() => window.DURATION);
  const cues = await page.evaluate(() => window.CUES);
  const cenas = await page.evaluate(() => window.CENAS);
  if (!faixa || faixa[0] === 0) fs.writeFileSync(path.join(saida, `${id}.cues.json`), JSON.stringify({ duracao: D, cues, cenas }, null, 1));
  const fps = 30, q0 = faixa ? Math.round(faixa[0] * fps) : 0, n = faixa ? Math.min(Math.round(faixa[1] * fps), Math.round(D * fps)) - q0 : Math.round(D * fps);
  const out = path.join(saida, faixa ? `${id}.q${q0}.mudo.mp4` : `${id}.mudo.mp4`);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'medium', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await page.evaluate((x) => window.renderAt(x), (q0 + i) / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  await page.close();
  console.log(`${id}: ${n} quadros em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return out;
}

(async () => {
  const [modo, saida, ...resto] = process.argv.slice(2);
  fs.mkdirSync(saida, { recursive: true });
  const srv = await servidor();
  const porta = srv.address().port;
  if (modo === 'cues') {   // só as marcas de som (para mixar um trecho)
    const browser = await chromium.launch({ args: ARGS }); const page = await abre(browser, porta, resto[0]);
    const [D, cues, cenas] = await page.evaluate(() => [window.DURATION, window.CUES, window.CENAS]);
    fs.writeFileSync(path.join(saida, `${resto[0]}.cues.json`), JSON.stringify({ duracao: D, cues, cenas }, null, 1)); await browser.close();
  } else if (modo === 'quadros') {
    const [id, ts] = resto;
    const browser = await chromium.launch({ args: ARGS });
    const page = await abre(browser, porta, id);
    console.log(id, 'duração', await page.evaluate(() => window.DURATION), 's');
    let tempos = ts === 'auto' ? (await page.evaluate(() => window.CENAS)).flatMap((c) => [c.t0 + (c.t1 - c.t0) * 0.45, c.t0 + (c.t1 - c.t0) * 0.88]) : ts.split(',').map(Number);
    for (const t of tempos) {
      await page.evaluate((x) => window.renderAt(x), t);
      await page.screenshot({ path: path.join(saida, `${id}-t${t.toFixed(2).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
    }
    if (page.erros.length) console.error('erros:', [...new Set(page.erros)].slice(0, 8).join(' | '));
    await browser.close();
  } else if (modo === 'faixa') {   // um trecho (de, até em segundos), dividido em partes que rodam em paralelo e são emendadas
    const [id, de, ate, partes = '1'] = resto; const np = Number(partes), a = Number(de), b = Number(ate), passo = (b - a) / np;
    const t0 = Date.now();
    const outs = await Promise.all(Array.from({ length: np }, async (_, k) => {
      const browser = await chromium.launch({ args: ARGS });
      const o = await video(browser, porta, id, saida, [a + k * passo, k === np - 1 ? b : a + (k + 1) * passo]);
      await browser.close(); return o;
    }));
    const lista = path.join(saida, `${id}.lista.txt`); fs.writeFileSync(lista, outs.map((o) => `file '${o}'`).join('\n'));
    const fim = path.join(saida, `${id}.${a.toFixed(2)}-${b.toFixed(2)}.mudo.mp4`);
    await new Promise((r) => spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', fim], { stdio: 'inherit' }).on('close', r));
    outs.forEach((o) => fs.unlinkSync(o)); fs.unlinkSync(lista);
    console.log(`${id}: trecho ${a}–${b} s em ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${fim}`);
  } else {
    const ip = resto.indexOf('--paralelo');
    const par = ip >= 0 ? Number(resto[ip + 1]) : 3;
    const ids = resto.filter((x, i) => !x.startsWith('--') && (ip < 0 || i !== ip + 1));
    let k = 0;
    const falhas = [];
    await Promise.all(Array.from({ length: Math.min(par, ids.length) }, async () => {
      const browser = await chromium.launch({ args: ARGS });
      while (k < ids.length) {
        const id = ids[k++];
        try { await video(browser, porta, id, saida); } catch (e) { falhas.push(id); console.error('FALHOU', id, e.message); }
      }
      await browser.close();
    }));
    if (falhas.length) console.log('falharam:', falhas.join(' '));
  }
  srv.close();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
