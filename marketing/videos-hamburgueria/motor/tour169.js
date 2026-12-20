// Motor do vídeo horizontal (1920x1080), feito para mandar no WhatsApp: as telas reais do sistema ocupam o vídeo, com a
// explicação ao lado e a legenda da narração embaixo. Lê roteiros/<id>.json (o mesmo formato do motor vertical, gerado pelo
// `montar`) e expõe window.renderAt(t), window.DURATION, window.CUES e window.CENAS para o render.cjs.
// Tudo é função do tempo (sem animações soltas): qualquer quadro pode ser pedido em qualquer ordem.
const BASE = '/marketing/videos-hamburgueria/';
const FOTOS = '/lojas/sua-hamburgueria/public/img/produtos/';
const id = new URLSearchParams(location.search).get('v');
const SPEC = await (await fetch(`${BASE}roteiros/${id}.json`)).json();

const $ = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, d) => clamp((t - a) / d);
const E = { out: (x) => 1 - Math.pow(1 - x, 3), inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); } };
const CUES = [];
const cue = (t, tipo) => CUES.push({ t: Math.round(t * 1000) / 1000, tipo });
const FADE = 0.4;
const IMGS = [];
const img = (src, parent, cls) => { const i = $('img', cls, parent); i.src = src; i.alt = ''; IMGS.push(i); return i; };
const INFO = {};
async function info(nome) {
  if (!INFO[nome]) { const i = new Image(); i.src = `${BASE}telas/${nome}.jpg`; await i.decode(); INFO[nome] = { w: i.naturalWidth, h: i.naturalHeight }; }
  return INFO[nome];
}

for (const f of ['800 80px "Schibsted Grotesk"', '700 40px "Schibsted Grotesk"', '600 40px "Schibsted Grotesk"', '500 30px "Schibsted Grotesk"']) await document.fonts.load(f);
await document.fonts.ready;

// título com *destaque*, uma <span> por palavra
function titulo(txt, parent, cls = 'titulo') {
  const el = $('div', cls, parent); const ws = []; let ac = false;
  for (const seg of String(txt).split(/(\*)/)) {
    if (seg === '*') { ac = !ac; continue; }
    for (const w of seg.split(/(\s+)/)) {
      if (!w) continue;
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(' ')); continue; }
      ws.push($('span', 'p' + (ac ? ' ac' : ''), el, w));
    }
  }
  return { el, ws };
}
const sobe = (el, k, dy = 40) => { el.style.opacity = k; el.style.transform = `translateY(${(1 - k) * dy}px)`; };

// coluna de explicação ao lado da tela: título e tópicos que entram quando a fala chega neles
function lado(c, parent, largo) {
  const L = $('div', 'lado' + (largo ? ' largo' : ''), parent);
  const h = c.titulo ? $('h2', null, L, c.titulo) : null;
  const ul = $('ul', null, L);
  const lis = (c.itens || []).map((x) => $('li', null, ul, `<b></b><span>${x}</span>`));
  return { L, h, lis };
}
function animaLado(o, c, t0, lt) {
  if (o.h) sobe(o.h, E.out(prog(lt, 0.2, 0.5)), 30);
  o.lis.forEach((li, i) => sobe(li, E.out(prog(lt, (c.tempos?.[i] ?? 0.6 + i * 0.4) - 0.05, 0.45)), 24));
}
function cuesLado(c, t0) { (c.itens || []).forEach((_, i) => cue(t0 + (c.tempos?.[i] ?? 0.6 + i * 0.4), 'pop')); }

// janela com uma tela real: camadas (uma por tela da sequência) dentro de um "zoom" que aproxima o foco
function janela(vista, telas, VW, VH) {
  const zoom = $('div', 'zoom', vista); zoom.style.width = VW + 'px'; zoom.style.height = VH + 'px';
  const camadas = telas.map((s) => {
    const cam = $('div', 'camada', zoom); cam.style.width = VW + 'px'; cam.style.height = VH + 'px'; cam.style.overflow = 'hidden';
    const i = img(`${BASE}telas/${s.img}.jpg`, cam); const inf = INFO[s.img];
    const ih = VW * inf.h / inf.w; i.style.width = VW + 'px'; i.style.height = ih + 'px';
    return { cam, i, ih };
  });
  const hl = $('div', 'hl', zoom), pil = $('div', 'pilula', zoom), anel = $('div', 'anel', zoom);
  return { zoom, camadas, hl, pil, anel };
}
// mostra a tela da vez (com troca suave), a rolagem e o toque
function mostraTelas(J, seq, t, VW, VH) {
  let k = seq.findIndex((s) => t < s.b); if (k < 0) k = seq.length - 1;
  const cur = seq[k], prev = seq[k - 1];
  const fade = prev ? clamp((t - cur.a) / 0.3) : 1;
  J.camadas.forEach((c, j) => {
    const s = seq[j];
    c.cam.style.opacity = j === k ? fade : (j === k - 1 && fade < 1 ? 1 : 0);
    c.cam.style.zIndex = j === k ? 2 : 1;
    const r = s.rolar ? lerp(s.rolar[0], s.rolar[1], E.inOut(prog(t, s.a + 0.2, Math.max(0.3, s.b - s.a - 0.5)))) : 0;
    c.i.style.transform = `translateY(${-r * Math.max(0, c.ih - VH)}px)`;
  });
  J.anel.style.opacity = 0;
  if (cur.toque) {
    const kk = (t - (cur.b - 0.55)) / 0.6;
    if (kk > 0 && kk < 1) {
      J.anel.style.left = cur.toque.x * VW + 'px'; J.anel.style.top = cur.toque.y * VH + 'px';
      J.anel.style.opacity = Math.sin(Math.PI * kk); J.anel.style.transform = `scale(${0.6 + 0.7 * kk})`;
    }
  }
  return { k, cur, prev };
}
function seqDe(telas, t0) { let a = t0 + 0.6; return telas.map((s) => { const r = { ...s, a, b: a + s.dur }; a += s.dur; return r; }); }

const MONTA = {
  async texto(c, sc) {
    const bl = $('div', 'bloco', sc.el);
    const etq = c.etiqueta ? $('div', 'etiqueta', bl, c.etiqueta) : null;
    const { ws } = titulo(c.texto, bl);
    let foto = null, brilho = null, fi = null;
    if (c.foto) { brilho = $('div', 'brilho', sc.el); foto = $('div', 'foto', sc.el); fi = img(`${FOTOS}${c.foto}.webp`, foto); }
    const primeiro = sc.t0 === 0;
    sc.update = (t) => {
      const lt = t - sc.t0;
      if (etq) sobe(etq, primeiro ? 1 : E.out(prog(lt, 0.05, 0.4)), 20);
      ws.forEach((w, i) => sobe(w, primeiro ? 1 : E.out(prog(lt, 0.12 + i * 0.06, 0.5)), 44));
      if (foto) {
        const k = primeiro ? 1 : E.out(prog(lt, 0.2, 0.7));
        foto.style.opacity = k; foto.style.transform = `scale(${0.92 + 0.08 * k})`; brilho.style.opacity = k;
        fi.style.transform = `scale(${1.02 + 0.06 * prog(lt, 0, sc.t1 - sc.t0)})`;
      }
    };
  },
  async duas(c, sc) {
    const { ws } = titulo(c.texto, sc.el, 't2');
    const cards = c.itens.map((x, i) => {
      const k = $('div', 'cartao', sc.el); k.style.left = (140 + i * 860) + 'px';
      $('div', 'num', k, String(i + 1)); $('h3', null, k, x.titulo); $('p', null, k, x.texto);
      if (x.forma === 'cel') { const m = $('div', 'mini cel', k); img(`${BASE}telas/${x.img}.jpg`, m); }
      else { const m = $('div', 'mini pc', k); $('div', 'barra', m, '<i></i><i></i><i></i>'); img(`${BASE}telas/${x.img}.jpg`, m); }
      cue(sc.t0 + (c.tempos?.[i] ?? 0.5 + i), 'pop');
      return k;
    });
    sc.update = (t) => {
      const lt = t - sc.t0;
      ws.forEach((w, i) => sobe(w, E.out(prog(lt, 0.1 + i * 0.05, 0.5)), 30));
      cards.forEach((k, i) => sobe(k, E.out(prog(lt, (c.tempos?.[i] ?? 0.5 + i) - 0.1, 0.55)), 60));
    };
  },
  async passos(c, sc) {
    const { ws } = titulo(c.texto, sc.el, 't2');
    const cards = c.itens.map((x, i) => {
      const k = $('div', 'passo', sc.el); k.style.left = (140 + i * 570) + 'px';
      $('div', 'num', k, String(i + 1)); $('h3', null, k, x.titulo); $('p', null, k, x.texto);
      cue(sc.t0 + (c.tempos?.[i] ?? 0.5 + i), 'pop');
      return k;
    });
    sc.update = (t) => {
      const lt = t - sc.t0;
      ws.forEach((w, i) => sobe(w, E.out(prog(lt, 0.1 + i * 0.05, 0.5)), 30));
      cards.forEach((k, i) => sobe(k, E.out(prog(lt, (c.tempos?.[i] ?? 0.5 + i) - 0.1, 0.55)), 60));
    };
  },
  async carrossel(c, sc) {
    const { ws } = titulo(c.texto || '', sc.el, 't2');
    const n = c.telas.length, larg = 300, gap = 60, x0 = (1920 - (n * larg + (n - 1) * gap)) / 2;
    const ads = c.telas.map((s, i) => { const a = $('div', 'anuncio', sc.el); a.style.left = (x0 + i * (larg + gap)) + 'px'; img(`${BASE}telas/${s.img}.jpg`, a); return a; });
    const rot = c.rot ? $('div', 'rot2', sc.el, c.rot) : null;
    sc.update = (t) => {
      const lt = t - sc.t0;
      ws.forEach((w, i) => sobe(w, E.out(prog(lt, 0.1 + i * 0.05, 0.5)), 30));
      ads.forEach((a, i) => { const k = E.out(prog(lt, 0.35 + i * 0.22, 0.6)); a.style.opacity = k;
        a.style.transform = `translateY(${(1 - k) * 80 + Math.sin(lt * 1.3 + i) * 6}px) rotate(${(i - (n - 1) / 2) * 1.5 * k}deg)`; });
      if (rot) rot.style.opacity = E.out(prog(lt, 1.2, 0.5));
    };
  },
  async marca(c, sc) {
    const z = $('div', 'centro', sc.el);
    const logo = img('/lojas/sua-hamburgueria/public/img/logo.webp', z);
    const h = $('h1', null, z, 'Sua Hamburgueria');
    const ln = c.linha ? $('div', 'linha', z, c.linha) : null;
    const bt = c.botao ? $('div', 'botao', z, `<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.1.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2z"/></svg><span>${c.botao}</span>`) : null;
    const rd = c.rodape ? $('div', 'rodape', z, c.rodape) : null;
    cue(sc.t0 + 0.1, 'success');
    sc.update = (t) => {
      const lt = t - sc.t0;
      const k = E.back(clamp(prog(lt, 0.05, 0.6))); logo.style.opacity = clamp(prog(lt, 0.05, 0.3)); logo.style.transform = `scale(${0.6 + 0.4 * k})`;
      sobe(h, E.out(prog(lt, 0.25, 0.5)), 30);
      if (ln) sobe(ln, E.out(prog(lt, 0.4, 0.5)), 24);
      if (bt) { sobe(bt, E.out(prog(lt, 0.6, 0.5)), 30); bt.style.transform += ` scale(${1 + 0.025 * Math.sin(Math.max(0, lt - 1.2) * 4)})`; }
      if (rd) sobe(rd, E.out(prog(lt, 0.8, 0.5)), 16);
    };
  },
  async painel(c, sc) {
    for (const s of c.telas) await info(s.img);
    const VW = 1240, VH = 775;
    const box = $('div', 'janela-pc', sc.el);
    $('div', 'barra', box, '<i></i><i></i><i></i><span>painel.suahamburgueria.com.br</span>');
    const vista = $('div', 'vista', box); vista.style.width = VW + 'px'; vista.style.height = VH + 'px';
    const J = janela(vista, c.telas, VW, VH);
    const o = lado(c, sc.el, false);
    const seq = seqDe(c.telas, sc.t0);
    for (const s of seq) {
      if (s.som) cue(s.a + 0.1, s.som); else if (s.destaque) cue(s.a + 0.75, 'ding');
      if (s.toque) cue(s.b - 0.55 + 0.13, 'tap');
    }
    cuesLado(c, sc.t0);
    sc.rot = true;
    sc.update = (t) => {
      const lt = t - sc.t0;
      const ent = E.out(prog(lt, 0, 0.7));
      box.style.transform = `translateX(${(1 - ent) * -60}px)`;
      const { cur, prev } = mostraTelas(J, seq, t, VW, VH);
      // foco: aproxima a região citada (interpolada da tela anterior para a atual)
      const fo = (s) => s?.foco || [0, 0, 1, 1];
      const fk = E.inOut(prog(t, cur.a, 0.6));
      const f = fo(prev).map((v, i) => lerp(v, fo(cur)[i], prev ? fk : (cur.foco ? fk : 1)));
      const z = clamp(Math.min(0.94 / f[2], 0.9 / f[3]), 1, 3.2);
      const cx = (f[0] + f[2] / 2) * VW, cy = (f[1] + f[3] / 2) * VH;
      const tx = clamp(VW / 2 - cx * z, VW - VW * z, 0), ty = clamp(VH / 2 - cy * z, VH - VH * z, 0);
      J.zoom.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      // destaque
      J.hl.style.opacity = 0; J.pil.style.opacity = 0;
      if (cur.destaque && t > cur.a + 0.6) {
        const [bx, by, bw, bh] = cur.destaque.caixa;
        const k2 = E.back(clamp((t - cur.a - 0.6) / 0.35));
        const op = clamp(k2 * 1.4) * (1 - prog(t, cur.b - 0.2, 0.2));
        const sc2 = 1.2 - 0.2 * k2, w = bw * VW * sc2, h = bh * VH * sc2;
        const pad = 6 / z;
        Object.assign(J.hl.style, { left: (bx + bw / 2) * VW - w / 2 - pad + 'px', top: (by + bh / 2) * VH - h / 2 - pad + 'px', width: w + 2 * pad + 'px', height: h + 2 * pad + 'px',
          borderWidth: 5 / z + 'px', borderRadius: 10 / z + 'px', opacity: op });
        if (cur.destaque.rotulo) {
          J.pil.textContent = cur.destaque.rotulo;
          const fs = 26 / z;
          Object.assign(J.pil.style, { fontSize: fs + 'px', padding: `${9 / z}px ${18 / z}px`, opacity: op });
          const acima = (by * VH - (-ty) / z) > 60 / z;     // há espaço acima da caixa, dentro do que está visível?
          J.pil.style.left = bx * VW + 'px';
          J.pil.style.top = (acima ? by * VH - pad - 14 / z - fs * 1.6 : (by + bh) * VH + pad + 12 / z) + 'px';
        }
      }
      animaLado(o, c, sc.t0, lt);
    };
  },
  async celular(c, sc) {
    for (const s of c.telas) await info(s.img);
    const VW = 382, VH = 820;
    const tel = $('div', 'telefone', sc.el); $('div', 'ilha', tel);
    const vista = $('div', 'vista', tel);
    const J = janela(vista, c.telas, VW, VH);
    const o = lado(c, sc.el, true);
    const seq = seqDe(c.telas, sc.t0);
    for (const s of seq) {
      if (s.toque) cue(s.b - 0.55 + 0.13, 'tap');
      if (s.som) cue(s.a + 0.1, s.som);
    }
    cuesLado(c, sc.t0);
    sc.rot = true;
    sc.update = (t) => {
      const lt = t - sc.t0;
      const ent = E.out(prog(lt, 0, 0.7));
      tel.style.transform = `translateY(${(1 - ent) * 60}px) rotate(${(1 - ent) * -4 + Math.sin(lt * 0.8) * 0.6}deg)`;
      mostraTelas(J, seq, t, VW, VH);
      // zoom numa parte da tela (entra e sai dentro da própria tela)
      let zk = 0, zp = null;
      for (const s of seq) if (s.zoom && c.zoomCelular) {   // no horizontal o aparelho já é grande: zoom só se a cena pedir
        const zi = E.inOut(prog(t, s.a + 0.1, 0.55)) * (1 - E.inOut(prog(t, s.b - 0.45, 0.4)));
        if (zi > zk) { zk = zi; zp = s.zoom; }
      }
      if (zp) {
        const z = lerp(1, zp.s || 1.8, zk);
        const tx = clamp(lerp(0, VW / 2 - zp.x * VW * z, zk), VW - VW * z, 0), ty = clamp(lerp(0, VH / 2 - zp.y * VH * z, zk), VH - VH * z, 0);
        J.zoom.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      } else J.zoom.style.transform = 'none';
      animaLado(o, c, sc.t0, lt);
    };
  },
};

// ---------------------------------------------------------------- montagem
const cenasEl = document.getElementById('cenas');
const duracao = (c) => (c.tipo === 'painel' || c.tipo === 'celular' ? 0.95 + c.telas.reduce((a, s) => a + s.dur, 0)
  : c.tipo === 'carrossel' && c.passo ? c.passo * c.telas.length + 0.8 : c.dur);
const CENAS = [];
let t = 0;
for (const c of SPEC.cenas) {
  const D = duracao(c);
  const sc = { t0: t, t1: t + D, el: $('div', 'cena ' + c.tipo, cenasEl), c, rot: false, update: () => {} };
  if (!MONTA[c.tipo]) throw new Error('tipo de cena sem versão horizontal: ' + c.tipo);
  await MONTA[c.tipo](c, sc);
  if (t > 0) cue(t + 0.02, 'whoosh');
  CENAS.push(sc);
  t += D;
}
const DURATION = t;
await Promise.all(IMGS.map((i) => i.decode().catch(() => {})));

// ---------------------------------------------------------------- topo, seção, rótulo e legenda
const secao = document.getElementById('secao'), secaoTx = secao.querySelector('span');
const rot = document.getElementById('rot'), topo = document.getElementById('topo');
const leg = document.querySelector('#leg .caixa');
const LEGS = SPEC.legendas || [];
let legAtual = null;

function renderAt(tt) {
  let maior = null, opMaior = -1, opRot = 0, opMarca = 0;
  for (const sc of CENAS) {
    if (tt < sc.t0 - 0.01 || tt > sc.t1 + FADE) { sc.el.style.opacity = 0; sc.el.style.visibility = 'hidden'; continue; }
    const ein = sc.t0 === 0 ? 1 : E.out(prog(tt, sc.t0, FADE));
    const sai = sc === CENAS[CENAS.length - 1] ? 0 : prog(tt, sc.t1, FADE);
    const op = ein * (1 - sai);
    sc.el.style.visibility = 'visible'; sc.el.style.opacity = op;
    sc.el.style.transform = `translateY(${(1 - ein) * 22}px)`;
    sc.update(tt);
    if (op > opMaior) { opMaior = op; maior = sc; }
    if (sc.rot) opRot = Math.max(opRot, op);
    if (sc.c.tipo === 'marca') opMarca = Math.max(opMarca, op);
  }
  const sx = maior?.c.secao || '';
  if (secaoTx.textContent !== sx) secaoTx.textContent = sx;
  secao.style.opacity = sx ? opMaior : 0;
  rot.style.opacity = opRot;
  topo.style.opacity = 1 - opMarca;
  // legenda: o bloco da vez, palavra a palavra
  const b = LEGS.find((x) => tt >= x.t0 && tt < x.t1);
  if (b !== legAtual) {
    legAtual = b;
    leg.innerHTML = b ? b.palavras.map((w) => `<span class="w">${w.p}</span>`).join(' ') : '';
  }
  if (b) {
    const ws = leg.querySelectorAll('.w');
    let agora = -1;
    b.palavras.forEach((w, i) => { if (tt >= w.ini) agora = i; });
    ws.forEach((el, i) => { el.className = 'w' + (i < agora ? ' dito' : i === agora ? ' agora' : ''); });
    leg.style.opacity = clamp(prog(tt, b.t0, 0.08)) * (1 - prog(tt, b.t1 - 0.06, 0.06));
  } else leg.style.opacity = 0;
}

renderAt(0);
window.renderAt = renderAt;
window.DURATION = DURATION;
window.CUES = CUES.sort((a, b) => a.t - b.t);
window.CENAS = CENAS.map((s) => ({ tipo: s.c.tipo, t0: s.t0, t1: s.t1 }));
window.READY = true;
