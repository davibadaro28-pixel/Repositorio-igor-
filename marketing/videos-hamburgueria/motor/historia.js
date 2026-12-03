// História animada em 3D, gerada inteira no motor (personagens, cenários, objetos, câmera e transições).
// Cena do tipo 'historia': c.tomadas = [{cena, dur, m: {marca: segundos desde o início da tomada}}].
// Cada tomada é uma função determinística do tempo (u = segundos desde o início da tomada), como o resto do motor.
export function instalaHistoria(K) {
  const { THREE, RoundedBoxGeometry, ENV, canvasTex, tex, cue, W, H, ESC3D, glCanvas, BASE } = K;

  // ---------------------------------------------------------------- utilidades
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const eo = (t) => 1 - Math.pow(1 - t, 3);
  const prog = (u, a, d) => clamp((u - a) / Math.max(d, 1e-6));
  const pulo = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const mat = (cor, o = {}) => new THREE.MeshStandardMaterial({
    color: cor, roughness: o.r ?? 0.62, metalness: o.m ?? 0, envMap: ENV, envMapIntensity: o.env ?? 0.45, map: o.map ?? null,
    emissive: o.em ?? 0x000000, emissiveIntensity: o.ei ?? 1, emissiveMap: o.emap ?? null,
    transparent: o.op != null, opacity: o.op ?? 1, side: o.side ?? THREE.FrontSide, depthWrite: o.dw ?? true });
  const luzMat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, color: o.cor ?? 0xffffff, transparent: !!o.transp, side: o.side ?? THREE.FrontSide });
  function M(geo, material, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const m = new THREE.Mesh(geo, material); m.position.set(...p); m.rotation.set(...r);
    if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s);
    return m;
  }
  const RB = (w, h, d, r = 0.05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  function textoTex(txt, o = {}) {
    const w = o.w ?? 1024, h = o.h ?? 256;
    return canvasTex(w, h, (c) => {
      if (o.fundo) { c.fillStyle = o.fundo; c.fillRect(0, 0, w, h); }
      c.font = o.fonte ?? `400 ${Math.round(h * 0.62)}px Anton`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const k = Math.min(1, (w - (o.contorno ?? 0) * 2 - 16) / c.measureText(txt).width);
      c.setTransform(k, 0, 0, k, w / 2, h / 2 + (o.dy ?? 4));
      if (o.contorno) { c.lineWidth = o.contorno; c.strokeStyle = o.corContorno ?? '#1a0f08'; c.lineJoin = 'round'; c.strokeText(txt, 0, 0); }
      if (o.brilho) { c.shadowColor = o.brilho; c.shadowBlur = h * 0.12; }
      c.fillStyle = o.cor ?? '#ffffff'; c.fillText(txt, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0);
    });
  }
  function rotulo3d(txt, o = {}) {   // texto que sempre olha para a câmera
    const t = textoTex(txt, { w: o.w ?? 512, h: o.h ?? 160, fonte: o.fonte ?? '800 96px Poppins', cor: o.cor ?? '#ffffff', contorno: o.contorno ?? 18, corContorno: o.corContorno ?? '#1a0f08' });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: o.depthTest ?? true }));
    s.scale.set(o.larg ?? 1.6, (o.larg ?? 1.6) * (o.h ?? 160) / (o.w ?? 512), 1);
    return s;
  }
  const sombraMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  const sombra = (r = 0.6, op) => { const m = M(new THREE.CircleGeometry(r, 32), op ? new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: op, depthWrite: false }) : sombraMat, [0, 0.015, 0], [-Math.PI / 2, 0, 0]); return m; };

  // ---------------------------------------------------------------- bonecos
  const EXPR = {
    neutro: { boca: 'sorriso', bocaL: 0.55 },
    feliz: { boca: 'sorriso', bocaL: 1.15, sobY: 0.035 },
    preocupado: { boca: 'triste', bocaL: 0.8, sobR: 0.38, suor: true },
    chocado: { boca: 'aberta', sobY: 0.08, pupila: 0.6, ab: [0.9, 1.6] },
    pensativo: { boca: 'reta', sobR: -0.15, sobY: 0.02 },
    determinado: { boca: 'sorriso', bocaL: 0.85, sobR: -0.32, sobY: -0.02 },
    piscando: { boca: 'sorriso', bocaL: 1.25, pisca: true, sobY: 0.03 },
    cansado: { boca: 'triste', bocaL: 0.6, sobR: 0.22, suor: true, palp: 0.45 },
    falando: { boca: 'aberta', ab: [0.7, 0.8] },
  };
  function boneco(o = {}) {
    const g = new THREE.Group();
    const corPele = o.pele ?? 0xf0c08e;
    const pele = mat(corPele, { r: 0.5 });
    const camisa = mat(o.camisa ?? 0xd8452f, { r: 0.78 });
    const calca = mat(o.calca ?? 0x2d3350, { r: 0.82 });
    const escuro = mat(0x1b1b20, { r: 0.5 });
    const pelo = mat(o.pelo ?? 0x3a2416, { r: 0.85 });
    const pernas = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(s * 0.17, 0.66, 0);
      p.add(M(new THREE.CapsuleGeometry(0.12, 0.36, 4, 12), calca, [0, -0.28, 0]));
      p.add(M(RB(0.26, 0.15, 0.4, 0.07), escuro, [0, -0.6, 0.06]));
      g.add(p); return p;
    });
    const tronco = new THREE.Group(); tronco.position.y = 0.66; g.add(tronco);
    tronco.add(M(new THREE.CapsuleGeometry(0.38, 0.42, 8, 20), camisa, [0, 0.44, 0]));
    if (o.avental) {
      const av = mat(o.avental, { r: 0.85 });
      tronco.add(M(RB(0.6, 0.68, 0.07, 0.03), av, [0, 0.3, 0.35]));
      [-1, 1].forEach((s) => tronco.add(M(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), av, [s * 0.2, 0.78, 0.3], [0.35, 0, s * -0.2])));
      if (o.faixa) tronco.add(M(RB(0.6, 0.07, 0.08, 0.02), mat(o.faixa, { r: 0.8 }), [0, 0.5, 0.36]));
    }
    const bracos = [-1, 1].map((s) => {
      const b = new THREE.Group(); b.position.set(s * 0.44, 0.8, 0);
      b.add(M(new THREE.CapsuleGeometry(0.1, 0.34, 4, 12), camisa, [0, -0.22, 0]));
      const mao = M(new THREE.SphereGeometry(0.125, 16, 12), pele, [0, -0.48, 0]); b.add(mao); b.mao = mao;
      b.rotation.z = s * 0.14; tronco.add(b); return b;
    });
    const cab = new THREE.Group(); cab.position.y = 1.42; tronco.add(cab);
    cab.add(M(new THREE.SphereGeometry(0.58, 40, 30), pele, [0, 0, 0], [0, 0, 0], [1, 0.95, 0.92]));
    [-1, 1].forEach((s) => cab.add(M(new THREE.SphereGeometry(0.12, 12, 10), pele, [s * 0.56, -0.02, 0], [0, 0, 0], [0.5, 1, 0.8])));
    cab.add(M(new THREE.SphereGeometry(0.1, 16, 12), mat(new THREE.Color(corPele).multiplyScalar(0.92).getHex(), { r: 0.45 }), [0, -0.06, 0.55], [0, 0, 0], [1.15, 0.9, 0.8]));
    const olhos = [-1, 1].map((s) => {
      const og = new THREE.Group(); og.position.set(s * 0.2, 0.1, 0.47);
      og.add(M(new THREE.SphereGeometry(0.13, 24, 18), mat(0xffffff, { r: 0.22 }), [0, 0, 0], [0, 0, 0], [0.85, 1.12, 0.55]));
      const pu = M(new THREE.SphereGeometry(0.068, 16, 12), mat(0x15151b, { r: 0.18 }), [0, 0, 0.055], [0, 0, 0], [1, 1, 0.6]); og.add(pu);
      pu.add(M(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0.026, 0.032, 0.045]));
      cab.add(og); og.pu = pu; return og;
    });
    const sobs = [-1, 1].map((s) => { const m = M(RB(0.22, 0.058, 0.06, 0.026, 2), pelo, [s * 0.2, 0.33, 0.5]); m.s = s; cab.add(m); return m; });
    const sorriso = M(new THREE.TorusGeometry(0.13, 0.03, 8, 28, Math.PI), mat(0x5b1d18, { r: 0.4 }), [0, -0.21, 0.5], [0, 0, Math.PI]); cab.add(sorriso);
    const aberta = M(new THREE.SphereGeometry(0.1, 18, 14), mat(0x3a0c0c, { r: 0.4 }), [0, -0.24, 0.49], [0, 0, 0], [1, 1.2, 0.45]); aberta.visible = false; cab.add(aberta);
    if (o.bigode) [-1, 1].forEach((s) => cab.add(M(new THREE.CapsuleGeometry(0.055, 0.13, 4, 8), pelo, [s * 0.085, -0.135, 0.545], [0, 0, s * 1.15])));
    if (o.barba) cab.add(M(new THREE.SphereGeometry(0.4, 24, 16, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), pelo, [0, 0.02, 0.06], [0, 0, 0], [1.2, 1.05, 1.15]));
    if (o.oculos) {
      const om = mat(0x1d1d22, { r: 0.35, m: 0.3 });
      [-1, 1].forEach((s) => cab.add(M(new THREE.TorusGeometry(0.15, 0.022, 8, 28), om, [s * 0.2, 0.1, 0.55])));
      cab.add(M(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), om, [0, 0.12, 0.57], [0, 0, Math.PI / 2]));
    }
    if (o.bone) {
      const bm = mat(o.bone, { r: 0.72 });
      cab.add(M(new THREE.SphereGeometry(0.6, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), bm, [0, 0.07, 0]));
      cab.add(M(new THREE.CylinderGeometry(0.47, 0.47, 0.05, 32, 1, false, -Math.PI / 2, Math.PI), bm, [0, 0.27, 0.18], [0.14, 0, 0], [1, 1, 1.35]));
      if (o.logoBone) cab.add(M(new THREE.CircleGeometry(0.14, 28), new THREE.MeshBasicMaterial({ map: o.logoBone }), [0, 0.43, 0.43], [-0.62, 0, 0]));
    }
    if (o.capacete) {
      cab.add(M(new THREE.SphereGeometry(0.66, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(o.capacete, { r: 0.3, env: 0.9 }), [0, 0.02, -0.03]));
      cab.add(M(new THREE.SphereGeometry(0.665, 32, 12, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.36, Math.PI * 0.16), mat(0x22252e, { r: 0.1, m: 0.4, env: 1.2, op: 0.85 }), [0, 0.02, -0.03]));
    }
    if (o.cabelo && !o.bone && !o.capacete) cab.add(M(new THREE.SphereGeometry(0.6, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.36), pelo, [0, 0.06, -0.02]));
    const suor = new THREE.Group();
    const gotaM = mat(0x8fd8ff, { r: 0.08, m: 0.1, env: 1 });
    suor.add(M(new THREE.SphereGeometry(0.07, 14, 10), gotaM)); suor.add(M(new THREE.ConeGeometry(0.068, 0.12, 14), gotaM, [0, 0.08, 0]));
    suor.position.set(0.44, 0.3, 0.36); suor.visible = false; cab.add(suor);
    g.add(sombra(0.62));
    const est = { pisca: false, palp: 0 };
    const api = { g, tronco, cab, bracos, pernas, olhos, sobs, sorriso, aberta, suor };
    api.expr = (nome, t = 0) => {
      const e = EXPR[nome] || EXPR.neutro;
      sorriso.visible = e.boca !== 'aberta'; aberta.visible = e.boca === 'aberta';
      sorriso.rotation.z = e.boca === 'triste' ? 0 : Math.PI;
      sorriso.position.y = e.boca === 'triste' ? -0.29 : -0.21;
      sorriso.scale.set(e.bocaL ?? 1, e.boca === 'reta' ? 0.18 : 1, 1);
      aberta.scale.set(e.ab?.[0] ?? 1, (e.ab?.[1] ?? 1.2) * (nome === 'falando' ? 0.6 + 0.6 * Math.abs(Math.sin(t * 11)) : 1), 0.45);
      sobs.forEach((s) => { s.position.y = 0.33 + (e.sobY ?? 0); s.rotation.z = -s.s * (e.sobR ?? 0); });
      olhos.forEach((o2) => o2.pu.scale.set(e.pupila ?? 1, e.pupila ?? 1, 0.6));
      suor.visible = !!e.suor; if (e.suor) { const k = (t * 0.8) % 1; suor.position.y = 0.3 - k * 0.3; suor.scale.setScalar(k < 0.85 ? 1 : (1 - k) / 0.15); }
      est.pisca = !!e.pisca; est.palp = e.palp ?? 0;
    };
    api.olhar = (x, y) => olhos.forEach((o2) => { o2.pu.position.x = x * 0.045; o2.pu.position.y = y * 0.05; });
    api.vida = (t, fase = 0) => {
      const piscar = ((t + fase) % 3.4) < 0.11;
      olhos.forEach((o2, i) => { o2.scale.y = (piscar || (est.pisca && i === 1)) ? 0.1 : 1 - est.palp * 0.45; });
      tronco.scale.set(1, 1 + 0.018 * Math.sin((t + fase) * 2.7), 1);
    };
    api.anda = (t, amp = 0.55) => {
      const a = Math.sin(t * 9) * amp;
      pernas[0].rotation.x = a; pernas[1].rotation.x = -a;
      bracos[0].rotation.x = -a * 0.8; bracos[1].rotation.x = a * 0.8;
      tronco.position.y = 0.66 + Math.abs(Math.cos(t * 9)) * 0.05;
    };
    api.parado = () => { pernas.forEach((p) => { p.rotation.set(0, 0, 0); }); bracos.forEach((b, i) => b.rotation.set(0, 0, (i ? 1 : -1) * 0.14)); tronco.position.y = 0.66; tronco.rotation.set(0, 0, 0); cab.rotation.set(0, 0, 0); };
    api.expr('neutro');
    return api;
  }

  // ---------------------------------------------------------------- objetos
  const ouro = mat(0xffc23a, { r: 0.28, m: 0.85, env: 1.3 });
  const geoMoeda = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24);
  const moeda = () => M(geoMoeda, ouro);
  const notaTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#4fb06d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2d7a45'; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#2d7a45'; c.font = '800 64px Poppins'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('R$', w / 2, h / 2 + 4); });
  const nota = () => M(new THREE.PlaneGeometry(0.5, 0.25), mat(0xffffff, { map: notaTex, side: THREE.DoubleSide, r: 0.9 }));

  function lanche(esc = 1) {   // hambúrguer em camadas (cada camada é um cilindro, para poder "cortar um pedaço")
    const g = new THREE.Group();
    const camadas = [
      { y: 0.0, r: 0.62, h: 0.2, cor: 0xd99a4e, nome: 'pao' },
      { y: 0.17, r: 0.66, h: 0.06, cor: 0x6fbf4a, nome: 'alface' },
      { y: 0.27, r: 0.6, h: 0.18, cor: 0x6b3a22, nome: 'carne' },
      { y: 0.39, r: 0.66, h: 0.04, cor: 0xffc531, nome: 'queijo' },
    ];
    for (const c of camadas) g.add(M(new THREE.CylinderGeometry(c.r, c.r * 0.97, c.h, 40), mat(c.cor, { r: c.nome === 'carne' ? 0.75 : 0.5 }), [0, c.y, 0]));
    const topo = M(new THREE.SphereGeometry(0.64, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe0a35a, { r: 0.45 }), [0, 0.42, 0], [0, 0, 0], [1, 0.72, 1]);
    g.add(topo);
    for (let i = 0; i < 22; i++) { const a = rnd(i) * Math.PI * 2, rr = 0.15 + rnd(i + 50) * 0.38; g.add(M(new THREE.SphereGeometry(0.025, 6, 4), mat(0xfff3d6), [Math.cos(a) * rr, 0.42 + Math.sqrt(Math.max(0, 0.41 - rr * rr)) * 0.72, Math.sin(a) * rr], [0, 0, 0], [1, 0.5, 1.6])); }
    g.scale.setScalar(esc);
    return g;
  }
  function fatia(esc = 1, abert = 0.7) {   // o "pedaço" do lanche (mesmas camadas, só um gomo)
    const g = new THREE.Group(); const t0 = -abert / 2;
    const cs = [[0.0, 0.62, 0.2, 0xd99a4e], [0.17, 0.66, 0.06, 0x6fbf4a], [0.27, 0.6, 0.18, 0x6b3a22], [0.39, 0.66, 0.04, 0xffc531]];
    for (const [y, r, h, cor] of cs) g.add(M(new THREE.CylinderGeometry(r, r * 0.97, h, 12, 1, false, t0, abert), mat(cor, { side: THREE.DoubleSide }), [0, y, 0]));
    g.add(M(new THREE.SphereGeometry(0.64, 12, 10, t0, abert, 0, Math.PI / 2), mat(0xe0a35a, { r: 0.45, side: THREE.DoubleSide }), [0, 0.42, 0], [0, 0, 0], [1, 0.72, 1]));
    g.scale.setScalar(esc); return g;
  }
  function moto(cor = 0xd8452f, motoqueiro = null) {
    const g = new THREE.Group(); const c = mat(cor, { r: 0.35, m: 0.2, env: 0.9 }); const esc = mat(0x1b1b20, { r: 0.55 });
    g.add(M(RB(1.5, 0.42, 0.42, 0.16), c, [0, 0.62, 0]));
    g.add(M(RB(0.7, 0.14, 0.38, 0.06), esc, [-0.18, 0.88, 0]));
    [0.72, -0.72].forEach((x) => { g.add(M(new THREE.TorusGeometry(0.3, 0.11, 10, 24), esc, [x, 0.34, 0])); g.add(M(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), mat(0x9aa3ad, { m: 0.8, r: 0.3 }), [x, 0.34, 0], [Math.PI / 2, 0, 0])); });
    g.add(M(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), esc, [0.68, 0.72, 0], [0, 0, -0.35]));
    g.add(M(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8), esc, [0.56, 1.06, 0], [Math.PI / 2, 0, 0]));
    g.add(M(new THREE.SphereGeometry(0.1, 12, 10), mat(0xfff1c2, { em: 0xfff1c2, ei: 2 }), [0.86, 0.78, 0]));
    const bau = M(RB(0.62, 0.58, 0.62, 0.08), mat(0xf4f1ea, { r: 0.5 }), [-0.66, 1.18, 0]); g.add(bau);
    bau.add(M(new THREE.PlaneGeometry(0.42, 0.42), luzMat(K.logoTex, { transp: true }), [0, 0.02, 0.312]));
    bau.add(M(new THREE.PlaneGeometry(0.42, 0.42), luzMat(K.logoTex, { transp: true }), [0, 0.02, -0.312], [0, Math.PI, 0]));
    if (motoqueiro) {
      motoqueiro.g.position.set(-0.05, 0.38, 0); motoqueiro.g.rotation.y = Math.PI / 2;
      motoqueiro.pernas.forEach((p) => { p.rotation.x = -1.35; }); motoqueiro.bracos.forEach((b) => { b.rotation.x = -1.2; b.rotation.z *= 0.4; });
      motoqueiro.g.children.forEach((ch) => { if (ch.geometry?.type === 'CircleGeometry') ch.visible = false; });
      g.add(motoqueiro.g);
    }
    g.add(sombra(1.1, 0.25));
    g.userData.rodas = g.children.filter((ch) => ch.geometry?.type === 'TorusGeometry');
    return g;
  }
  function balde() {
    const g = new THREE.Group();
    const lata = mat(0xb8c2cc, { r: 0.28, m: 0.75, env: 1.2, side: THREE.DoubleSide });
    g.add(M(new THREE.CylinderGeometry(1.05, 0.82, 1.7, 48, 1, true), lata, [0, 0.85, 0]));
    g.add(M(new THREE.CircleGeometry(0.82, 48), lata, [0, 0.02, 0], [-Math.PI / 2, 0, 0]));
    g.add(M(new THREE.TorusGeometry(1.05, 0.05, 10, 48), lata, [0, 1.7, 0], [Math.PI / 2, 0, 0]));
    g.add(M(new THREE.TorusGeometry(0.95, 0.025, 8, 40, Math.PI), mat(0x6c757d, { m: 0.8, r: 0.3 }), [0, 1.7, 0], [0, 0, 0], [1, 1.1, 1]));
    const furos = [[-0.45, 0.6], [0.05, 0.38], [0.5, 0.72]].map(([x, y], i) => {
      const f = M(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: 0x0b0b0e }), [0, 0, 0]);
      const ang = Math.asin(x / 0.95); const r = lerp(0.82, 1.05, y / 1.7) + 0.006;
      f.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r); f.rotation.y = ang; f.rotation.x = -0.13;
      const fita = M(RB(0.36, 0.3, 0.02, 0.02, 2), mat(0xc9ced4, { r: 0.4, m: 0.5 }), [0, 0, 0.01]); fita.visible = false; f.add(fita);
      g.add(f); f.userData = { i, fita, ang, y, r }; return f;
    });
    g.userData.furos = furos;
    const cheio = M(new THREE.CylinderGeometry(0.98, 0.98, 0.06, 40), ouro, [0, 0.4, 0]); g.add(cheio); g.userData.nivel = cheio;
    g.add(sombra(1.2, 0.35));
    return g;
  }
  function celularApp() {   // celular com um aplicativo de entrega genérico (sem marca)
    const g = new THREE.Group();
    g.add(M(RB(1.9, 3.8, 0.2, 0.28, 6), mat(0x14141a, { r: 0.25, m: 0.6, env: 1.2 })));
    const tela = canvasTex(500, 1000, (c, w, h) => {
      c.fillStyle = '#f3f1fb'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#5b3fd6'; c.fillRect(0, 0, w, 170); c.fillStyle = '#fff'; c.font = '800 46px Poppins'; c.fillText('App de entrega', 36, 110);
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(30, 210, w - 60, 330, 28); c.fill();
      c.fillStyle = '#1b1b24'; c.font = '700 38px Poppins'; c.fillText('Pedido #1042', 60, 275);
      c.fillStyle = '#6b6880'; c.font = '500 30px Poppins'; c.fillText('1x Smash Duplo', 60, 330); c.fillText('1x Batata frita', 60, 372);
      c.fillStyle = '#1b1b24'; c.font = '800 44px Poppins'; c.fillText('R$ 40,00', 60, 480);
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(30, 570, w - 60, 200, 28); c.fill();
      c.fillStyle = '#6b6880'; c.font = '500 30px Poppins'; c.fillText('Comissão do app', 60, 640);
      c.fillStyle = '#e23b3b'; c.font = '800 50px Poppins'; c.fillText('− R$ ...', 60, 720);
      c.fillStyle = '#5b3fd6'; c.beginPath(); c.roundRect(30, h - 170, w - 60, 110, 55); c.fill(); c.fillStyle = '#fff'; c.font = '700 36px Poppins'; c.textAlign = 'center'; c.fillText('Pedido aceito', w / 2, h - 102);
    });
    g.add(M(new THREE.PlaneGeometry(1.74, 3.6), luzMat(tela), [0, 0, 0.102]));
    return g;
  }
  function tablet(textura) {
    const g = new THREE.Group();
    g.add(M(RB(2.6, 1.72, 0.12, 0.12, 5), mat(0x17171c, { r: 0.25, m: 0.6, env: 1.2 })));
    const tela = M(new THREE.PlaneGeometry(2.42, 1.54), luzMat(textura), [0, 0, 0.062]); g.add(tela); g.userData.tela = tela;
    g.add(M(new THREE.CylinderGeometry(0.06, 0.08, 0.8, 10), mat(0x2b2b33, { m: 0.6, r: 0.3 }), [0, -0.9, -0.25], [0.35, 0, 0]));
    g.add(M(RB(0.8, 0.06, 0.5, 0.03), mat(0x2b2b33, { m: 0.6, r: 0.3 }), [0, -1.28, -0.38]));
    return g;
  }
  function calculadora() {
    const g = new THREE.Group();
    g.add(M(RB(0.9, 0.12, 1.25, 0.06), mat(0x2c2f38, { r: 0.4 })));
    const visor = canvasTex(400, 120, (c, w, h) => { c.fillStyle = '#c9d6b8'; c.fillRect(0, 0, w, h); });
    const vm = M(new THREE.PlaneGeometry(0.74, 0.22), luzMat(visor), [0, 0.065, -0.42], [-Math.PI / 2, 0, 0]); g.add(vm); g.userData.visor = vm;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.add(M(RB(0.15, 0.05, 0.15, 0.03, 2), mat(j === 3 ? 0xe0752f : 0xe7e7ea, { r: 0.4 }), [-0.27 + j * 0.18, 0.08, -0.15 + i * 0.18]));
    return g;
  }
  const visorVermelho = canvasTex(400, 120, (c, w, h) => { c.fillStyle = '#c9d6b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.font = '700 74px "Schibsted Grotesk"'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('− 3.240,00', w - 18, h / 2 + 4); });
  const visorNeutro = canvasTex(400, 120, (c, w, h) => { c.fillStyle = '#c9d6b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#28331f'; c.font = '700 74px "Schibsted Grotesk"'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('18.420,00', w - 18, h / 2 + 4); });

  // ---------------------------------------------------------------- cenários
  const SETS = {};
  function ceu(raio, cima, baixo, estrelas = true) {
    const t = canvasTex(512, 1024, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, cima); g.addColorStop(0.55, baixo); g.addColorStop(1, baixo); c.fillStyle = g; c.fillRect(0, 0, w, h);
      if (estrelas) for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + rnd(i) * 0.6})`; c.beginPath(); c.arc(rnd(i + 9) * w, rnd(i + 99) * h * 0.5, 0.6 + rnd(i + 7) * 1.6, 0, 7); c.fill(); }
    });
    return M(new THREE.SphereGeometry(raio, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
  }
  function listras(c1, c2, n = 10) { return canvasTex(512, 64, (c, w, h) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? c2 : c1; c.fillRect((i * w) / n, 0, w / n + 1, h); } }); }
  function loja(o) {
    const g = new THREE.Group();
    g.add(M(new THREE.BoxGeometry(7.2, 5.2, 0.5), mat(o.parede, { r: 0.85 }), [0, 2.6, -0.25]));
    g.add(M(new THREE.BoxGeometry(7.4, 0.35, 0.7), mat(o.detalhe, { r: 0.7 }), [0, 5.3, -0.2]));
    const vit = canvasTex(640, 360, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe3a6'); gr.addColorStop(1, '#ffb25c'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(120,60,20,.35)'; for (let i = 0; i < 3; i++) c.fillRect(30, 70 + i * 90, w - 60, 10);
      c.fillStyle = 'rgba(90,40,10,.45)'; c.fillRect(0, h - 70, w, 70);
    });
    g.add(M(new THREE.PlaneGeometry(3.4, 2.0), luzMat(vit), [-1.3, 1.95, 0.01]));
    g.add(M(new THREE.BoxGeometry(3.6, 0.14, 0.2), mat(o.detalhe), [-1.3, 0.92, 0.08]));
    g.add(M(new THREE.BoxGeometry(3.6, 0.12, 0.12), mat(o.detalhe), [-1.3, 3.0, 0.06]));
    const porta = canvasTex(256, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff1c9'); gr.addColorStop(1, '#ffbe6b'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    g.add(M(new THREE.PlaneGeometry(1.3, 2.55), luzMat(porta), [2.2, 1.28, 0.01]));
    g.add(M(new THREE.BoxGeometry(1.5, 0.14, 0.18), mat(o.detalhe), [2.2, 2.6, 0.06]));
    g.add(M(new THREE.BoxGeometry(7.2, 0.1, 1.9), mat(0xffffff, { map: listras(o.toldo[0], o.toldo[1]), r: 0.8 }), [0, 3.45, 0.85], [0.42, 0, 0]));
    const placa = textoTex(o.nome, { w: 1024, h: 220, cor: o.corNome ?? '#fff6e6', brilho: o.brilho ?? '#ffb347', fundo: o.fundoNome });
    g.add(M(RB(5.4, 1.08, 0.22, 0.12), mat(o.fundoPlaca ?? 0x1d1712, { r: 0.6 }), [0, 4.45, 0.12]));
    g.add(M(new THREE.PlaneGeometry(5.1, 1.0), luzMat(placa, { transp: true }), [0, 4.45, 0.24]));
    for (let i = 0; i <= 14; i++) {   // varal de lâmpadas
      const x = -3.4 + (i * 6.8) / 14, y = 3.95 - Math.sin((i / 14) * Math.PI) * 0.35;
      g.add(M(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd48a }), [x, y, 1.6]));
    }
    const l = new THREE.PointLight(0xffb15e, 26, 11, 1.6); l.position.set(0, 2.2, 1.8); g.add(l);
    return g;
  }
  function poste(x, z) {
    const g = new THREE.Group(); const m = mat(0x23262e, { r: 0.4, m: 0.6 });
    g.add(M(new THREE.CylinderGeometry(0.08, 0.11, 5, 10), m, [0, 2.5, 0]));
    g.add(M(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), m, [0.5, 4.95, 0], [0, 0, Math.PI / 2]));
    g.add(M(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }), [1.05, 4.8, 0]));
    const l = new THREE.PointLight(0xffe2a8, 22, 12, 1.5); l.position.set(1.05, 4.6, 0); g.add(l);
    g.position.set(x, 0, z); return g;
  }
  const CORES = [[0x3f7fd9, 0x26304a], [0x8a4fd1, 0x2f2a3d], [0x2fa37a, 0x2a2f3d], [0xe0a52d, 0x32354a], [0xd45f8e, 0x2c3045], [0x5bc0d8, 0x3a2f2a], [0xef7b3b, 0x2a3346], [0x9bbf3a, 0x322a3c]];
  const PELES = [0xf2c9a0, 0xd9a173, 0xa8704a, 0xf0c08e, 0x8d5a3b, 0xe8b48a];

  function montaRua() {
    const g = new THREE.Group();
    g.add(ceu(70, '#0b1030', '#3b2a5c'));
    g.add(M(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff3d2, fog: false }), [-22, 30, -50]));
    const asf = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#26262e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(255,255,255,${rnd(i) * 0.05})`; c.fillRect(rnd(i + 1) * w, rnd(i + 2) * h, 2, 2); } c.fillStyle = '#e8c35a'; for (let x = 0; x < w; x += 128) c.fillRect(x + 20, h / 2 - 6, 70, 12); });
    asf.wrapS = asf.wrapT = THREE.RepeatWrapping; asf.repeat.set(4, 1);
    g.add(M(new THREE.PlaneGeometry(90, 11), mat(0xffffff, { map: asf, r: 0.9 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    const calc = mat(0x8c8a92, { r: 0.9 });
    g.add(M(new THREE.BoxGeometry(90, 0.2, 4.5), calc, [0, 0.1, -7.75])); g.add(M(new THREE.BoxGeometry(90, 0.2, 4.5), calc, [0, 0.1, 7.75]));
    g.add(M(new THREE.PlaneGeometry(90, 30), mat(0x1c1a22), [0, -0.01, 0], [-Math.PI / 2, 0, 0]));
    const ze = loja({ nome: 'ZÉ BURGER', parede: 0xb8432f, detalhe: 0x5a1f14, toldo: ['#e23c2c', '#fff3e0'], fundoPlaca: 0x2a1410, brilho: '#ff9a3c' });
    ze.position.set(0, 0.2, -10); g.add(ze);
    const to = loja({ nome: 'TONINHO LANCHES', parede: 0x2f7d6a, detalhe: 0x173f35, toldo: ['#2f9e6e', '#f2fff7'], fundoPlaca: 0x10261f, brilho: '#5ef0b0', corNome: '#f2fff7' });
    to.position.set(1, 0.2, 10); to.rotation.y = Math.PI; g.add(to);
    [-14, 14].forEach((x) => { const vz = loja({ nome: x < 0 ? 'FARMÁCIA' : 'MERCADINHO', parede: 0x4a4a5c, detalhe: 0x2a2a36, toldo: ['#6a6a82', '#d9d9e6'], brilho: '#9fb4ff' }); vz.position.set(x - 0.5, 0.2, -10); g.add(vz); const vz2 = loja({ nome: x < 0 ? 'PADARIA' : 'BARBEARIA', parede: 0x5a4a3c, detalhe: 0x33261c, toldo: ['#a0783c', '#f5e6c8'], brilho: '#ffd08a' }); vz2.position.set(x + 1.5, 0.2, 10); vz2.rotation.y = Math.PI; g.add(vz2); });
    [-8, 8, 22].forEach((x) => { g.add(poste(x, -5.9)); const p = poste(x - 4, 5.9); p.rotation.y = Math.PI; g.add(p); });
    g.add(new THREE.HemisphereLight(0x5a6ad8, 0x2a1d30, 1.25));
    const lua = new THREE.DirectionalLight(0xb9c6ff, 1.1); lua.position.set(-10, 18, 8); g.add(lua);
    // Zé na porta, fila e motos
    const zeB = boneco({ camisa: 0xd8452f, avental: 0xfaf3e8, faixa: 0xd8452f, bone: 0xd8452f, bigode: true, pele: 0xf0c08e, logoBone: K.logoTex });
    zeB.g.position.set(2.2, 0.2, -8.9); g.add(zeB.g);
    const fila = [];
    for (let i = 0; i < 8; i++) {
      const [cm, cl] = CORES[i % CORES.length];
      const b = boneco({ camisa: cm, calca: cl, pele: PELES[i % PELES.length], cabelo: true, pelo: [0x2a1a10, 0x111111, 0x5a3a20, 0xc89a5a][i % 4], bone: i % 3 === 1 ? CORES[(i + 3) % 8][0] : null });
      b.g.position.set(3.6 + i * 1.05, 0.2, -7.4 + (i % 2) * 0.25); b.g.rotation.y = -Math.PI / 2 + 0.25; b.g.scale.setScalar(0.92 + rnd(i) * 0.12); g.add(b.g); fila.push(b);
    }
    const motos = [0, 1, 2].map((i) => { const mb = boneco({ camisa: 0x2b2f3a, capacete: [0xd8452f, 0xf2b632, 0x3f7fd9][i], pele: PELES[(i + 2) % 6] }); const m = moto([0xd8452f, 0x2f9e6e, 0x3f7fd9][i], mb); g.add(m); return m; });
    const toB = boneco({ camisa: 0x2f9e6e, avental: 0xf2fff7, faixa: 0x2f9e6e, bone: 0x2f9e6e, oculos: true, barba: true, pelo: 0x2a1a10, pele: 0xd9a173 });
    toB.g.position.set(-0.3, 0.2, 8.7); toB.g.rotation.y = Math.PI; g.add(toB.g);
    const balcao = M(RB(2.6, 1.05, 0.8, 0.06), mat(0x6b4a2f, { r: 0.7 }), [-0.3, 0.72, 8.0]); g.add(balcao);
    const poucos = [0, 1].map((i) => { const b = boneco({ camisa: CORES[i + 4][0], calca: CORES[i + 4][1], pele: PELES[i + 3], cabelo: true }); b.g.position.set(-2.4 - i * 1.2, 0.2, 7.0); b.g.rotation.y = Math.PI - 0.6; g.add(b.g); return b; });
    return { g, ze: zeB, fila, motos, to: toB, poucos };
  }
  function montaEscritorio() {
    const g = new THREE.Group();
    const piso = canvasTex(512, 512, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#7a5234' : '#83593a'; c.fillRect(0, (i * h) / 8, w, h / 8); } c.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(0, (i * h) / 8); c.lineTo(w, (i * h) / 8); c.stroke(); } });
    piso.wrapS = piso.wrapT = THREE.RepeatWrapping; piso.repeat.set(3, 3);
    g.add(M(new THREE.PlaneGeometry(16, 16), mat(0xffffff, { map: piso, r: 0.8 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    g.add(M(new THREE.PlaneGeometry(16, 8), mat(0x3b3550, { r: 0.95 }), [0, 4, -3.5]));
    g.add(M(new THREE.PlaneGeometry(16, 8), mat(0x342f47, { r: 0.95 }), [-5, 4, 0], [0, Math.PI / 2, 0]));
    const jan = canvasTex(400, 300, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1236'); gr.addColorStop(1, '#3b2a5c'); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(rnd(i) * w, rnd(i + 3) * h * 0.6, 2, 2); } c.fillStyle = '#1a1730'; for (let i = 0; i < 7; i++) c.fillRect(i * 60, h - 40 - rnd(i) * 80, 50, 200); });
    g.add(M(new THREE.PlaneGeometry(2.6, 1.9), luzMat(jan), [1.8, 3.4, -3.48]));
    g.add(M(new THREE.BoxGeometry(2.8, 2.1, 0.1), mat(0x221d30), [1.8, 3.4, -3.53]));
    const cal = canvasTex(256, 320, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8452f'; c.fillRect(0, 0, w, 70); c.fillStyle = '#fff'; c.font = '700 40px Poppins'; c.textAlign = 'center'; c.fillText('DEZ', w / 2, 50); c.fillStyle = '#222'; c.font = '800 130px Poppins'; c.fillText('31', w / 2, 220); });
    g.add(M(new THREE.PlaneGeometry(0.8, 1.0), luzMat(cal), [-2.0, 3.2, -3.47]));
    const mesa = mat(0x8a5a36, { r: 0.6 });
    g.add(M(RB(4.2, 0.16, 2.0, 0.05), mesa, [0, 1.55, 0]));
    [[-1.9, -0.8], [1.9, -0.8], [-1.9, 0.8], [1.9, 0.8]].forEach(([x, z]) => g.add(M(new THREE.BoxGeometry(0.14, 1.5, 0.14), mesa, [x, 0.75, z])));
    const zeB = boneco({ camisa: 0xd8452f, avental: 0xfaf3e8, faixa: 0xd8452f, bone: 0xd8452f, bigode: true, pele: 0xf0c08e, logoBone: K.logoTex });
    zeB.g.position.set(0, 0, -1.4); zeB.pernas.forEach((p) => (p.rotation.x = -1.4)); zeB.g.children.forEach((ch) => { if (ch.geometry?.type === 'CircleGeometry') ch.visible = false; });
    zeB.tronco.position.y = 0.95; g.add(zeB.g);
    g.add(M(RB(1.3, 0.12, 1.2, 0.05), mat(0x2a2430), [0, 0.95, -1.45]));
    const calc = calculadora(); calc.position.set(0.15, 1.7, 0.35); calc.rotation.x = 0.15; g.add(calc);
    const papel = new THREE.Group(); papel.position.set(-1.1, 1.65, 0.3); papel.rotation.y = 0.15; g.add(papel);
    const folha = M(new THREE.PlaneGeometry(1.0, 1.3), mat(0xe9e1cf, { r: 1, side: THREE.DoubleSide, env: 0.2 }), [0, 0, 0], [-Math.PI / 2, 0, 0]); papel.add(folha);
    const furosPapel = [[-0.25, -0.2], [0.2, 0.05], [-0.05, 0.35]].map(([x, z]) => { const f = M(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: 0x120d0a }), [x, 0.005, z], [-Math.PI / 2, 0, 0]); f.scale.setScalar(0.001); papel.add(f); return f; });
    const pilha = new THREE.Group(); pilha.position.set(1.4, 1.64, 0.1); g.add(pilha);
    const tickets = [];
    for (let i = 0; i < 16; i++) { const t = M(new THREE.BoxGeometry(0.55, 0.02, 0.75), mat(0xfffbf0, { r: 0.9 }), [rnd(i) * 0.06, i * 0.022, rnd(i + 3) * 0.06], [0, rnd(i + 5) * 0.5 - 0.25, 0]); pilha.add(t); tickets.push(t); }
    const lampada = new THREE.Group(); lampada.position.set(-1.6, 1.63, -0.55); g.add(lampada);
    lampada.add(M(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 20), mat(0x2b2b33, { m: 0.6, r: 0.3 })));
    lampada.add(M(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), mat(0x2b2b33, { m: 0.6, r: 0.3 }), [0, 0.45, 0]));
    lampada.add(M(new THREE.ConeGeometry(0.34, 0.4, 24, 1, true), mat(0x2f8f6a, { r: 0.5, side: THREE.DoubleSide }), [0.15, 0.95, 0.15], [0.6, 0, -0.4]));
    lampada.add(M(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c8 }), [0.18, 0.86, 0.18]));
    const luzMesa = new THREE.PointLight(0xffc787, 13, 9, 1.4); luzMesa.position.set(-1.2, 3.3, 0.4); g.add(luzMesa);
    const luzVerm = new THREE.PointLight(0xff2a1a, 0, 10, 1.3); luzVerm.position.set(0.5, 2.6, 1.8); g.add(luzVerm);
    g.add(new THREE.HemisphereLight(0x8a90c8, 0x2a1d18, 0.9));
    const recibo = M(new THREE.PlaneGeometry(0.42, 1), mat(0xfffbf0, { r: 0.9, side: THREE.DoubleSide, map: canvasTex(128, 512, (c, w, h) => { c.fillStyle = '#fffbf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#b3b3b3'; for (let i = 0; i < 18; i++) c.fillRect(14, 20 + i * 26, 60 + rnd(i) * 40, 6); c.fillStyle = '#c4161c'; c.font = '800 34px Poppins'; c.fillText('−3.240', 8, h - 24); }) }), [0.15, 1.78, 0.9]);
    recibo.rotation.x = -1.2; recibo.scale.set(1, 0.001, 1); g.add(recibo);
    return { g, ze: zeB, calc, papel, furosPapel, tickets, luzVerm, recibo };
  }
  function montaPalco(cores = ['#3a1d10', '#14090a']) {
    const g = new THREE.Group();
    const t = canvasTex(512, 512, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, w * 0.62); gr.addColorStop(0, cores[0]); gr.addColorStop(1, cores[1]); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    g.add(M(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    const chao = canvasTex(512, 512, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,190,120,.35)'); gr.addColorStop(0.6, 'rgba(120,60,30,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    g.add(M(new THREE.CircleGeometry(14, 64), new THREE.MeshBasicMaterial({ map: chao, transparent: true }), [0, 0.005, 0], [-Math.PI / 2, 0, 0]));
    g.add(new THREE.HemisphereLight(0xffe2c2, 0x2a1408, 1.15));
    const k = new THREE.DirectionalLight(0xffffff, 2.2); k.position.set(4, 8, 7); g.add(k);
    const rim = new THREE.DirectionalLight(0xff9a50, 1.8); rim.position.set(-6, 3, -6); g.add(rim);
    return g;
  }
  function montaMapa() {
    const g = new THREE.Group();
    g.add(ceu(60, '#1d3a6b', '#f2b37a', false));
    const chao = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#6fae55'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = ['#64a14c', '#79b85e', '#5c9446'][i % 3]; c.fillRect(rnd(i) * w, rnd(i + 1) * h, 30 + rnd(i + 2) * 80, 30 + rnd(i + 3) * 80); } });
    g.add(M(new THREE.PlaneGeometry(120, 120), mat(0xffffff, { map: chao, r: 0.95 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    const pts = [V(0, 0.05, 6), V(0, 0.05, -6), V(4, 0.05, -14), V(-2, 0.05, -24), V(6, 0.05, -34), V(0, 0.05, -46)];
    const curva = new THREE.CatmullRomCurve3(pts);
    const est = new THREE.Mesh(new THREE.TubeGeometry(curva, 200, 1.2, 4, false), mat(0x3a3a44, { r: 0.9 }));
    est.scale.y = 0.02; g.add(est);
    const casas = new THREE.Group(); g.add(casas);
    for (let i = 0; i < 90; i++) {
      const u = rnd(i * 3) * 0.96, p = curva.getPoint(u), tan = curva.getTangent(u); const lado = rnd(i * 7) > 0.5 ? 1 : -1;
      const n = V(-tan.z, 0, tan.x).normalize().multiplyScalar(lado * (2.4 + rnd(i * 5) * 4));
      const h = 0.8 + rnd(i * 11) * 1.4; const cor = [0xf2e3c9, 0xe9c79c, 0xd8e2ef, 0xf3d0c6, 0xcfe7d2][i % 5];
      const casa = new THREE.Group(); casa.position.set(p.x + n.x, 0, p.z + n.z); casa.rotation.y = rnd(i) * 3;
      casa.add(M(new THREE.BoxGeometry(1.2, h, 1.2), mat(cor, { r: 0.85 }), [0, h / 2, 0]));
      casa.add(M(new THREE.ConeGeometry(1.0, 0.7, 4), mat([0xb5462f, 0x7a4b3a, 0x3f6f9e][i % 3], { r: 0.8 }), [0, h + 0.35, 0], [0, Math.PI / 4, 0]));
      casas.add(casa);
    }
    g.add(new THREE.HemisphereLight(0xfff2d8, 0x4a6a3a, 1.4));
    const sol = new THREE.DirectionalLight(0xfff0d0, 2.2); sol.position.set(10, 20, 8); g.add(sol);
    const mb = boneco({ camisa: 0x2b2f3a, capacete: 0xd8452f, pele: 0xd9a173 });
    const m = moto(0xd8452f, mb); g.add(m);
    const etiquetas = [0.34, 0.64, 0.93].map((u) => { const s = rotulo3d('R$ 7,00', { larg: 3.2, cor: '#ffe27a' }); const p = curva.getPoint(u); s.position.set(p.x, 2.9, p.z); s.userData.u = u; g.add(s); return s; });
    return { g, curva, moto: m, etiquetas };
  }
  function montaCozinha() {
    const g = new THREE.Group();
    const azulejo = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#f4efe6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9d0c2'; c.lineWidth = 6; for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo((i * w) / 8, 0); c.lineTo((i * w) / 8, h); c.stroke(); c.beginPath(); c.moveTo(0, (i * h) / 8); c.lineTo(w, (i * h) / 8); c.stroke(); } });
    azulejo.wrapS = azulejo.wrapT = THREE.RepeatWrapping; azulejo.repeat.set(3, 2);
    g.add(M(new THREE.PlaneGeometry(16, 8), mat(0xffffff, { map: azulejo, r: 0.5 }), [0, 4, -3]));
    g.add(M(new THREE.PlaneGeometry(16, 16), mat(0x6e6a72, { r: 0.8 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    g.add(M(RB(6, 1.4, 1.6, 0.06), mat(0x9aa3ad, { r: 0.35, m: 0.7, env: 1 }), [0, 0.7, 0.6]));
    const chapa = M(RB(3.4, 0.12, 1.2, 0.04), mat(0x22242a, { r: 0.35, m: 0.6 }), [0, 1.46, 0.6]); g.add(chapa);
    const carnes = [];
    for (let i = 0; i < 6; i++) { const c = M(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 24), mat(0x6b3a22, { r: 0.8 }), [-1.3 + (i % 3) * 1.2, 1.58, 0.35 + Math.floor(i / 3) * 0.55]); g.add(c); carnes.push(c); }
    const trilho = M(new THREE.BoxGeometry(5, 0.06, 0.1), mat(0x9aa3ad, { m: 0.8, r: 0.3 }), [0, 3.2, -2.9]); g.add(trilho);
    const comandas = [];
    for (let i = 0; i < 12; i++) { const t = M(new THREE.PlaneGeometry(0.34, 0.5), mat(0xfffbf0, { r: 0.9, side: THREE.DoubleSide }), [-2.2 + i * 0.4, 2.92, -2.84], [0, 0, (rnd(i) - 0.5) * 0.2]); g.add(t); comandas.push(t); }
    const ze = boneco({ camisa: 0xd8452f, avental: 0xfaf3e8, faixa: 0xd8452f, bone: 0xd8452f, bigode: true, pele: 0xf0c08e, logoBone: K.logoTex });
    ze.g.position.set(0, 0, -0.75); g.add(ze.g);
    const espat = M(RB(0.34, 0.03, 0.3, 0.01), mat(0xc9ced4, { m: 0.8, r: 0.3 }), [0, -0.58, 0.12]); ze.bracos[1].add(espat);
    const torre = new THREE.Group(); torre.position.set(2.4, 1.46, 0.7); g.add(torre);
    const pilha = []; for (let i = 0; i < 7; i++) { const l = lanche(0.42); l.position.y = i * 0.42; torre.add(l); pilha.push(l); }
    const vapor = []; for (let i = 0; i < 14; i++) { const v = M(new THREE.SphereGeometry(0.16, 10, 8), mat(0xffffff, { op: 0.35, r: 1, dw: false }), [0, 0, 0]); g.add(v); vapor.push(v); }
    g.add(new THREE.HemisphereLight(0xfff0dc, 0x3a2a20, 1.2));
    const k = new THREE.DirectionalLight(0xffffff, 1.8); k.position.set(3, 7, 6); g.add(k);
    const fogo = new THREE.PointLight(0xff8a3a, 16, 6, 1.5); fogo.position.set(0, 1.9, 0.8); g.add(fogo);
    return { g, ze, carnes, comandas, pilha, vapor };
  }
  async function montaBalcao() {
    const g = new THREE.Group();
    g.add(M(new THREE.PlaneGeometry(16, 8), mat(0x2f7d6a, { r: 0.9 }), [0, 4, -3]));
    g.add(M(new THREE.PlaneGeometry(16, 16), mat(0x5a4636, { r: 0.85 }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    const quadro = canvasTex(800, 420, (c, w, h) => { c.fillStyle = '#1d2a25'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2fff7'; c.font = '400 64px Anton'; c.textAlign = 'center'; c.fillText('TONINHO LANCHES', w / 2, 90); c.font = '600 36px Poppins'; c.textAlign = 'left'; ['Smash Clássico', 'Smash Duplo', 'Cheese Bacon', 'Batata frita'].forEach((x, i) => { c.fillText(x, 70, 170 + i * 62); c.textAlign = 'right'; c.fillText(['22,90', '29,90', '38,90', '12,90'][i], w - 70, 170 + i * 62); c.textAlign = 'left'; }); });
    g.add(M(new THREE.PlaneGeometry(4.4, 2.3), luzMat(quadro), [0, 4.7, -2.97]));
    g.add(M(RB(6, 1.25, 1.4, 0.06), mat(0x6b4a2f, { r: 0.65 }), [0, 0.62, 0.7]));
    g.add(M(RB(6.2, 0.1, 1.6, 0.04), mat(0xe9e1d2, { r: 0.4 }), [0, 1.28, 0.7]));
    const to = boneco({ camisa: 0x2f9e6e, avental: 0xf2fff7, faixa: 0x2f9e6e, bone: 0x2f9e6e, oculos: true, barba: true, pelo: 0x2a1a10, pele: 0xd9a173 });
    to.g.position.set(-0.6, 0, -0.6); g.add(to.g);
    const TX = { pedido: await tex('d_pedidos_depois'), custo: await tex('g01_produtos'), taxa: await tex('d_bairros') };
    const logoTela = canvasTex(1024, 650, (c, w, h) => { c.fillStyle = '#1a1714'; c.fillRect(0, 0, w, h); c.drawImage(K.logoTex.image, w / 2 - 170, 90, 340, 340); c.fillStyle = '#fff6e6'; c.font = '800 84px "Schibsted Grotesk"'; c.textAlign = 'center'; c.fillText('Sua Hamburgueria', w / 2, 540); });
    TX.logo = logoTela;
    const tab = tablet(TX.pedido); tab.position.set(1.25, 2.35, 0.75); tab.rotation.y = -0.35; g.add(tab);
    const gaveta = new THREE.Group(); gaveta.position.set(-2.1, 1.33, 0.75); g.add(gaveta);
    gaveta.add(M(RB(1.3, 0.5, 1.0, 0.06), mat(0x2b2b33, { r: 0.35, m: 0.5 }), [0, 0.25, 0]));
    const notas = []; for (let i = 0; i < 10; i++) { const n = nota(); n.rotation.x = -Math.PI / 2; n.position.set(-0.35 + (i % 4) * 0.23, 0.52 + Math.floor(i / 4) * 0.03, -0.2 + (i % 3) * 0.2); n.rotation.z = rnd(i) - 0.5; n.scale.setScalar(0.001); gaveta.add(n); notas.push(n); }
    const cel = M(RB(0.5, 0.95, 0.06, 0.08), mat(0x14141a, { r: 0.3, m: 0.5 }), [2.6, 1.42, 1.2], [-1.3, 0, 0.3]); g.add(cel);
    cel.add(M(new THREE.PlaneGeometry(0.44, 0.88), luzMat(await tex('p01_menu')), [0, 0, 0.032]));
    g.add(new THREE.HemisphereLight(0xfff1de, 0x2a2018, 1.2));
    const k = new THREE.DirectionalLight(0xffffff, 1.9); k.position.set(3, 7, 7); g.add(k);
    const l = new THREE.PointLight(0xffc787, 18, 8, 1.4); l.position.set(-1, 3.2, 2.5); g.add(l);
    return { g, to, tab, TX, notas };
  }

  // ---------------------------------------------------------------- câmera e transições
  const cam = new THREE.PerspectiveCamera(42, W / H, 0.05, 400);
  function camera(base, chaves, u, d) {   // chaves: [[tFrac, [px,py,pz], [ax,ay,az], fov?]]
    const f = clamp(u / d);
    let i = 0; while (i < chaves.length - 2 && f > chaves[i + 1][0]) i++;
    const a = chaves[i], b = chaves[Math.min(i + 1, chaves.length - 1)];
    const k = b[0] > a[0] ? io(clamp((f - a[0]) / (b[0] - a[0]))) : 1;
    cam.position.set(base.x + lerp(a[1][0], b[1][0], k), base.y + lerp(a[1][1], b[1][1], k), base.z + lerp(a[1][2], b[1][2], k));
    cam.fov = lerp(a[3] ?? 42, b[3] ?? 42, k); cam.updateProjectionMatrix();
    cam.lookAt(base.x + lerp(a[2][0], b[2][0], k), base.y + lerp(a[2][1], b[2][1], k), base.z + lerp(a[2][2], b[2][2], k));
  }
  const tremor = (t, amp) => { cam.position.x += Math.sin(t * 37) * amp; cam.position.y += Math.sin(t * 29 + 1) * amp; };

  // ---------------------------------------------------------------- a cena
  const historia = async function historia(c, t0, L) {
    await document.fonts.load('800 80px Poppins');
    const raiz = new THREE.Group();
    const rua = montaRua(); raiz.add(rua.g);
    const esc = montaEscritorio(); esc.g.position.set(200, 0, 0); raiz.add(esc.g);
    const palco = montaPalco(); palco.position.set(400, 0, 0); raiz.add(palco);
    const mapa = montaMapa(); mapa.g.position.set(600, 0, 0); raiz.add(mapa.g);
    const coz = montaCozinha(); coz.g.position.set(800, 0, 0); raiz.add(coz.g);
    const bal = await montaBalcao(); bal.g.position.set(1000, 0, 0); raiz.add(bal.g);
    // objetos do palco (metáforas)
    const pObj = new THREE.Group(); palco.add(pObj);
    const cel = celularApp(); pObj.add(cel);
    const lan = lanche(1.25); pObj.add(lan);
    const pedaco = fatia(1.25, 0.75); pObj.add(pedaco);
    const rotComissao = rotulo3d('comissão', { larg: 2.4, cor: '#ff6b5b' }); pObj.add(rotComissao);
    const podio = new THREE.Group(); pObj.add(podio);
    const pods = [0, 1, 2].map((i) => {
      const gg = new THREE.Group(); gg.position.set((i - 1) * 1.6, 0, 0); gg.scale.setScalar(0.78); podio.add(gg);
      gg.add(M(RB(1.8, [1.4, 1.0, 0.7][i], 1.8, 0.08), mat([0xffc23a, 0xd9dde3, 0xd08a4a][i], { r: 0.35, m: 0.5, env: 1 }), [0, [0.7, 0.5, 0.35][i], 0]));
      const l = lanche(0.75); l.position.y = [1.4, 1.0, 0.7][i]; gg.add(l);
      const pilhaM = new THREE.Group(); pilhaM.position.set(0, [1.4, 1.0, 0.7][i], -1.6); gg.add(pilhaM);
      const ms = []; for (let k = 0; k < 14; k++) { const m = moeda(); m.position.y = 0.03 + k * 0.045; m.rotation.y = rnd(k + i * 20); pilhaM.add(m); ms.push(m); }
      return { gg, ms, l };
    });
    const medalha = rotulo3d('#1 MAIS VENDIDO', { larg: 1.45, w: 1024, cor: '#ffe27a' }); podio.add(medalha);
    const bal1 = balde(); pObj.add(bal1);
    const zeP = boneco({ camisa: 0xd8452f, avental: 0xfaf3e8, faixa: 0xd8452f, bone: 0xd8452f, bigode: true, pele: 0xf0c08e, logoBone: K.logoTex }); pObj.add(zeP.g);
    const jarra = M(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 20), mat(0x8a5a36, { r: 0.6 }), [0, -0.62, 0.15]); zeP.bracos[1].add(jarra);
    const moedas = []; for (let i = 0; i < 60; i++) { const m = moeda(); pObj.add(m); moedas.push(m); }
    const interroga = rotulo3d('?', { larg: 1.1, fonte: '800 140px Poppins', cor: '#ffd84d', w: 256, h: 256 }); rua.g.add(interroga);
    const zeCoca = rua.ze;

    const tomadas = c.tomadas; let acc = t0; const T = tomadas.map((x) => { const r = { ...x, a: acc, b: acc + x.dur, m: x.m || {} }; acc += x.dur; return r; });
    const t1 = acc;
    // efeitos sonoros por tomada
    const som = (tt, tipo) => cue(tt, tipo);
    for (const s of T) {
      const m = s.m;
      if (['vizinho', 'furo_app', 'furo_entrega', 'toninho', 'contas'].includes(s.cena)) som(s.a, 'whoosh');
      if (s.cena === 'abertura') { som(s.a + 0.15, 'whoosh'); }
      if (s.cena === 'vermelho') som(s.a + (m.verm ?? s.dur * 0.6), 'impact');
      if (s.cena === 'duvida') som(s.a + 0.15, 'pop');
      if (s.cena === 'contas') { const f = m.furos ?? s.dur * 0.7; [0, 0.18, 0.36].forEach((x) => som(s.a + f + x, 'stamp')); }
      if (s.cena === 'furo_app') som(s.a + (m.pedaco ?? s.dur * 0.5), 'slap');
      if (s.cena === 'furo_lanche') som(s.a + (m.menos ?? s.dur * 0.5), 'flip');
      if (s.cena === 'balde') som(s.a + 0.4, 'cash');
      if (s.cena === 'toninho') { som(s.a + (m.link ?? 1), 'ding'); som(s.a + (m.custo ?? 3), 'tick'); som(s.a + (m.taxa ?? 4.5), 'tick'); }
      if (s.cena === 'tapar') { const f = m.tapar ?? s.dur * 0.45; [0, 0.3, 0.6].forEach((x) => som(s.a + f + x, 'slap')); som(s.a + f + 1.0, 'success'); }
      if (s.cena === 'final') som(s.a + (m.usava ?? s.dur * 0.5), 'pop');
    }

    const BASE_RUA = V(0, 0, 0), BESC = V(200, 0, 0), BPAL = V(400, 0, 0), BMAP = V(600, 0, 0), BCOZ = V(800, 0, 0), BBAL = V(1000, 0, 0);
    function poseRua(tt) {
      rua.fila.forEach((b, i) => { b.vida(tt, i * 0.7); b.expr(i % 3 ? 'feliz' : 'neutro'); b.cab.rotation.y = Math.sin(tt * 0.7 + i) * 0.25; });
      rua.poucos.forEach((b, i) => { b.vida(tt, i); b.expr('neutro'); });
    }
    function motoRua(m, i, tt, base = 0) {   // motos saindo da porta do Zé e indo para a direita
      const ciclo = 3.4, k = ((tt + i * 1.13 + base) % ciclo) / ciclo;
      m.position.set(lerp(2.4, 26, io(k)), 0.0, lerp(-5.2, -2.4 + i * 1.2, clamp(k * 3)));
      m.rotation.y = lerp(-0.9, 0, clamp(k * 3)); m.userData.rodas.forEach((r) => (r.rotation.z = -tt * 14));
    }
    function esconde(lista) { [cel, lan, pedaco, rotComissao, podio, bal1, zeP.g, ...moedas].forEach((o) => (o.visible = false)); lista.forEach((o) => (o.visible = true)); }
    const filtro = (v) => { glCanvas.style.filter = v; };
    const iris = (r) => { glCanvas.style.clipPath = r >= 1 ? 'none' : `circle(${(r * 75).toFixed(2)}% at 50% 46%)`; };

    const CENARIO = { abertura: rua.g, vermelho: esc.g, rua: rua.g, vizinho: rua.g, duvida: rua.g, chapa: coz.g, contas: esc.g, furo_app: palco,
      furo_lanche: palco, furo_entrega: mapa.g, balde: palco, toninho: bal.g, tapar: palco, final: bal.g };
    const todos = [rua.g, esc.g, palco, mapa.g, coz.g, bal.g];
    const update = (tt) => {
      let s = T.find((x) => tt >= x.a && tt < x.b) || T[T.length - 1];
      todos.forEach((g) => (g.visible = g === CENARIO[s.cena]));
      const u = tt - s.a, d = s.dur, m = s.m;
      filtro('none'); iris(1);
      interroga.visible = false;
      // transições: desfoque no começo de tomadas com giro rápido, abertura em círculo depois dos "três furos"
      if (u < 0.22 && ['rua', 'vizinho', 'furo_entrega', 'toninho', 'chapa'].includes(s.cena)) filtro(`blur(${((1 - u / 0.22) * 14).toFixed(1)}px)`);
      if (s.cena === 'furo_app' && u < 0.5) iris(eo(u / 0.5));
      switch (s.cena) {
        case 'abertura': {
          poseRua(tt); rua.motos.forEach((mo, i) => motoRua(mo, i, tt, 0.5));
          rua.ze.vida(tt); rua.ze.expr('feliz', tt); rua.ze.g.rotation.y = 0.25;
          rua.ze.bracos[0].rotation.set(-0.3 + Math.sin(tt * 7) * 0.5, 0, -2.4); rua.ze.bracos[1].rotation.set(-1.1, 0, 0.2);
          camera(BASE_RUA, [[0, [-3.5, 0.7, 4.5], [1.6, 1.6, -9]], [1, [0.6, 1.9, -3.6], [2.0, 2.0, -9.5]]], u, d);
          tremor(tt, 0.012);
          break;
        }
        case 'vermelho': {
          const ze = esc.ze, fv = m.verm ?? d * 0.55;
          ze.vida(tt); const chocou = u > fv;
          ze.expr(chocou ? 'chocado' : 'pensativo', tt); ze.olhar(0, -0.6);
          ze.bracos.forEach((b, i) => b.rotation.set(-1.25, 0, (i ? 1 : -1) * 0.35));
          esc.calc.userData.visor.material.map = chocou ? visorVermelho : visorNeutro;
          esc.luzVerm.intensity = chocou ? 40 * (0.7 + 0.3 * Math.sin(tt * 14)) : 0;
          esc.recibo.scale.y = chocou ? eo(prog(u, fv, 0.5)) : 0.001;
          esc.recibo.position.z = 0.9 + (chocou ? eo(prog(u, fv, 0.5)) * 0.4 : 0);
          camera(BESC, [[0, [0.4, 2.6, 4.2], [0, 2.1, -0.6], 40], [fv / d, [0.2, 2.5, 3.1], [0, 2.3, -0.8], 38], [1, [0.05, 2.75, 1.65], [0, 2.75, -1.2], 34]], u, d);
          if (chocou) tremor(tt, 0.02 * (1 - prog(u, fv, 0.6)));
          break;
        }
        case 'rua': {
          poseRua(tt); rua.motos.forEach((mo, i) => motoRua(mo, i, tt));
          rua.ze.vida(tt); rua.ze.expr('feliz', tt); rua.ze.bracos[1].rotation.set(-1.1 + Math.sin(tt * 6) * 0.3, 0, 0.2);
          camera(BASE_RUA, [[0, [12, 7.5, 3.5], [3, 1.5, -8]], [1, [6.5, 2.6, -1.5], [3.4, 1.6, -7.6]]], u, d);
          break;
        }
        case 'vizinho': {
          poseRua(tt); rua.motos.forEach((mo, i) => motoRua(mo, i, tt));
          const to = rua.to; to.vida(tt); to.expr('feliz', tt);
          to.bracos[1].rotation.set(-1.0 + Math.sin(tt * 5) * 0.25, Math.sin(tt * 5) * 0.4, 0.3);
          const giro = eo(prog(u, 0, 0.35));
          const alvoZ = lerp(-9, 9, giro);
          camera(BASE_RUA, [[0, [1.4, 1.8, 0.6], [-0.6, 1.7, 9]], [1, [0.4, 2.0, 3.2], [-0.5, 1.8, 9]]], u, d);
          if (u < 0.35) { cam.position.set(1.4, 1.8, 0.6); cam.lookAt(lerp(2, -0.6, giro), 1.8, alvoZ); }
          break;
        }
        case 'duvida': {
          poseRua(tt); const ze = rua.ze; ze.vida(tt); ze.expr('pensativo', tt); ze.olhar(0.5, 0.7); ze.g.rotation.y = 0.15;
          ze.bracos[1].rotation.set(-0.2, 0, 2.6 + Math.sin(tt * 18) * 0.12); ze.bracos[0].rotation.set(0, 0, -0.14);
          rua.motos.forEach((mo, i) => mo.position.set(40 + i * 3, 0, -3)); interroga.visible = true; const k = pulo(prog(u, 0.05, 0.35));
          interroga.position.set(2.2 + 0.7, 3.55 + Math.sin(tt * 4) * 0.06, -8.6); interroga.scale.set(0.95 * k, 0.95 * k, 1);
          camera(BASE_RUA, [[0, [3.2, 2.9, -2.8], [2.55, 2.75, -8.9], 42], [1, [2.9, 3.0, -3.7], [2.55, 2.85, -8.9], 40]], u, d);
          break;
        }
        case 'chapa': {
          const ze = coz.ze, ft = m.trab ?? d * 0.45; ze.vida(tt); ze.expr(u > ft ? 'cansado' : 'determinado', tt);
          const vel = u > ft ? 22 : 13;
          ze.bracos[1].rotation.set(-1.25 + Math.sin(tt * vel) * 0.45, 0, 0.25); ze.bracos[0].rotation.set(-1.0 + Math.cos(tt * vel) * 0.35, 0, -0.3);
          coz.carnes.forEach((cc, i) => { const fl = Math.sin(tt * 6 + i * 1.7); cc.position.y = 1.58 + Math.max(0, fl) * 0.35; cc.rotation.x = Math.max(0, fl) * Math.PI; });
          coz.pilha.forEach((l, i) => (l.visible = i < 2 + Math.floor(prog(u, 0, d) * 6)));
          coz.vapor.forEach((v, i) => { const k = ((tt * 0.6 + rnd(i)) % 1); v.position.set(-1.4 + rnd(i + 4) * 2.8, 1.7 + k * 1.8, 0.4 + rnd(i + 9) * 0.6); v.scale.setScalar(0.6 + k * 1.4); v.material.opacity = 0.35 * (1 - k); });
          coz.comandas.forEach((cm, i) => (cm.rotation.z = Math.sin(tt * 3 + i) * 0.06));
          camera(BCOZ, [[0, [-3.2, 3.3, 4.4], [0, 2.0, -0.4], 40], [1, [2.6, 2.9, 3.6], [0.2, 2.0, -0.4], 38]], u, d);
          break;
        }
        case 'contas': {
          const ze = esc.ze, fp = m.pedido ?? d * 0.3, ff = m.furos ?? d * 0.7; ze.vida(tt); ze.expr(u > ff ? 'chocado' : 'pensativo', tt); ze.olhar(-0.2, -0.7);
          ze.bracos[0].rotation.set(-1.2, 0, -0.3); ze.bracos[1].rotation.set(-1.3 + Math.sin(tt * 10) * 0.12, 0, 0.35);
          esc.calc.userData.visor.material.map = visorNeutro; esc.luzVerm.intensity = 0; esc.recibo.scale.y = 0.001;
          esc.tickets.forEach((tk, i) => { const k = prog(u, fp + i * 0.08, 0.25); tk.position.x = lerp(-3 + (i % 3) * 0.2, rnd(i) * 0.06, eo(k)); tk.position.y = i * 0.022 + Math.sin(k * Math.PI) * 0.4; });
          esc.furosPapel.forEach((f, i) => f.scale.setScalar(Math.max(0.001, pulo(prog(u, ff + i * 0.18, 0.2)))));
          camera(BESC, [[0, [1.8, 3.4, 3.6], [0.2, 1.8, -0.2], 40], [ff / d, [-0.2, 3.5, 2.6], [-0.8, 1.7, 0.1], 38], [1, [-0.45, 3.5, 2.4], [-0.9, 1.7, 0.1], 38]], u, d);
          break;
        }
        case 'furo_app': {
          esconde([cel, lan, pedaco, rotComissao]); const fp = m.pedaco ?? d * 0.5;
          cel.position.set(-0.45, 2.7, -1.2); cel.rotation.set(0, 0.25 + Math.sin(tt) * 0.04, 0);
          lan.position.set(0.75, 0.55, 0.9); lan.rotation.y = 0.8 + tt * 0.3;
          const k = eo(prog(u, fp, 0.7));
          pedaco.position.set(lerp(0.75, -0.4, k), lerp(0.55, 2.4, k) + Math.sin(k * Math.PI) * 0.6, lerp(0.9, -0.9, k)); pedaco.rotation.y = lan.rotation.y + 0.0; pedaco.scale.setScalar(1.25 * (1 - k * 0.55));
          rotComissao.visible = u > fp + 0.3; rotComissao.position.set(-0.35, 4.95, -0.6); const kk = pulo(prog(u, fp + 0.3, 0.3)); rotComissao.scale.set(2.4 * kk, 2.4 * kk * 160 / 512, 1);
          camera(BPAL, [[0, [0.5, 2.6, 9.8], [0.1, 2.3, 0], 40], [1, [0.2, 2.8, 8.8], [0.1, 2.45, 0], 40]], u, d);
          break;
        }
        case 'furo_lanche': {
          esconde([podio]); podio.position.set(0, 0, 0); const fm = m.menos ?? d * 0.45;
          pods.forEach((p, i) => { p.l.rotation.y = tt * 0.5 + i; const alvo = i === 0 ? 3 : [14, 11][i - 1] ?? 10; const atual = i === 0 ? Math.round(lerp(14, alvo, eo(prog(u, fm, 0.8)))) : alvo; p.ms.forEach((mm, k) => (mm.visible = k < atual)); });
          medalha.position.set(-1.45, 2.75 + Math.sin(tt * 3) * 0.05, 0.3); { const lm = lerp(1.45, 2.1, eo(prog(u, fm, d - fm))); medalha.scale.set(lm, lm * 160 / 1024, 1); }
          camera(BPAL, [[0, [-1.5, 2.8, 5.0], [-1.5, 1.8, -0.4], 40], [fm / d, [-1.1, 3.3, 6.4], [-0.9, 1.6, -0.8], 44], [1, [-0.1, 4.9, 11.4], [-0.1, 1.3, -0.8], 48]], u, d);
          break;
        }
        case 'furo_entrega': {
          const fl = m.longe ?? d * 0.55; const k = clamp(u / d);
          const p = mapa.curva.getPoint(0.05 + k * 0.9), tg = mapa.curva.getTangent(0.05 + k * 0.9);
          mapa.moto.position.set(p.x, 0.05, p.z); mapa.moto.rotation.y = Math.atan2(-tg.z, tg.x); mapa.moto.userData.rodas.forEach((r) => (r.rotation.z = -tt * 16));
          mapa.etiquetas.forEach((e) => { const ch = (e.userData.u - 0.17) / 0.9 * d; const kk = pulo(prog(u, ch, 0.3)); e.scale.set(3.2 * kk, 3.2 * kk * 160 / 512, 1); });
          moedas.forEach((mm) => (mm.visible = false));
          const atras = V(-tg.x * 7, 6.5, -tg.z * 7);
          cam.position.set(BMAP.x + p.x + atras.x + 2, atras.y + (u > fl ? (u - fl) * 1.5 : 0), p.z + atras.z + 2);
          cam.fov = 44; cam.updateProjectionMatrix(); cam.lookAt(BMAP.x + p.x + tg.x * 2, 0.6, p.z + tg.z * 2);
          break;
        }
        case 'balde': {
          esconde([bal1, zeP.g, ...moedas]); const fv = m.vaza ?? d * 0.6;
          bal1.position.set(0, 0, 0); bal1.rotation.y = 0; bal1.userData.furos.forEach((f) => (f.userData.fita.visible = false)); bal1.userData.nivel.position.y = 0.35;
          zeP.g.position.set(-1.9, 0, 0.4); zeP.g.rotation.y = 0.9; zeP.vida(tt); zeP.expr(u > fv ? 'preocupado' : 'determinado', tt);
          zeP.bracos[1].rotation.set(-2.2 + Math.sin(tt * 3) * 0.1, 0, 0.7); zeP.bracos[0].rotation.set(-1.6, 0, -0.2); jarra.rotation.z = 1.2;
          moedas.forEach((mm, i) => {
            const fase = (tt * 0.9 + rnd(i)) % 1;
            if (i < 24) { mm.position.set(lerp(-0.6, -0.15, fase) + (rnd(i + 3) - 0.5) * 0.3, lerp(2.9, 1.5, fase * fase), lerp(0.3, 0, fase)); mm.rotation.set(tt * 6 + i, i, 0); }
            else { const f = bal1.userData.furos[i % 3], p0 = V(f.position.x, f.position.y, f.position.z), dir = V(Math.sin(f.userData.ang), 0, Math.cos(f.userData.ang)); const k = fase; mm.position.set(p0.x + dir.x * k * 1.6, Math.max(0.03, p0.y - k * k * 2.2), p0.z + dir.z * k * 1.6); mm.rotation.set(tt * 8 + i, 0, i); mm.visible = u > 0.3; }
          });
          camera(BPAL, [[0, [2.2, 3.0, 8.0], [-0.6, 1.4, 0], 40], [1, [3.2, 2.4, 6.6], [-0.3, 1.1, 0], 40]], u, d);
          break;
        }
        case 'toninho': {
          const to = bal.to, fl = m.link ?? d * 0.25, fc = m.custo ?? d * 0.6, fx = m.taxa ?? d * 0.8;
          to.vida(tt); to.expr(u > fl ? 'feliz' : 'neutro', tt); to.bracos[1].rotation.set(-1.0, 0, 0.45); to.bracos[0].rotation.set(-0.3, 0, -0.2);
          const tela = bal.tab.userData.tela; tela.material.map = u > fx ? bal.TX.taxa : u > fc ? bal.TX.custo : bal.TX.pedido;
          bal.notas.forEach((n, i) => n.scale.setScalar(Math.max(0.001, pulo(prog(u, fl + 0.2 + i * 0.12, 0.25)))));
          camera(BBAL, [[0, [-1.5, 2.8, 5.6], [-0.2, 2.2, 0], 40], [fl / d, [-0.4, 2.7, 4.6], [0.5, 2.3, 0.4], 38], [fc / d, [1.3, 2.55, 3.9], [1.1, 2.35, 0.7], 34], [1, [1.45, 2.5, 3.5], [1.15, 2.35, 0.7], 32]], u, d);
          break;
        }
        case 'tapar': {
          esconde([bal1, zeP.g, ...moedas]); const ft = m.tapar ?? d * 0.4;
          bal1.position.set(0, 0, 0);
          bal1.userData.furos.forEach((f, i) => { const k = prog(u, ft + i * 0.3, 0.12); f.userData.fita.visible = k > 0; f.userData.fita.scale.setScalar(Math.max(0.001, pulo(k))); });
          const cheio = prog(u, ft + 0.9, d - ft - 0.9); bal1.userData.nivel.position.y = lerp(0.35, 1.55, eo(cheio));
          zeP.g.position.set(-1.7, 0, 0.9); zeP.g.rotation.y = 0.7; zeP.vida(tt); zeP.expr(u > ft + 1 ? 'feliz' : 'determinado', tt);
          zeP.bracos[1].rotation.set(-1.4 + (u > ft && u < ft + 1 ? Math.sin(tt * 12) * 0.4 : 0), 0, 0.3); zeP.bracos[0].rotation.set(-0.2, 0, -0.14); jarra.rotation.z = 0;
          moedas.forEach((mm, i) => { mm.visible = i < 30 && u > ft + 0.9; const fase = (tt * 1.1 + rnd(i)) % 1; mm.position.set((rnd(i) - 0.5) * 0.9, lerp(3.4, 1.4, fase), (rnd(i + 5) - 0.5) * 0.9); mm.rotation.set(tt * 5 + i, i, 0); });
          camera(BPAL, [[0, [1.0, 2.8, 7.2], [-0.5, 1.1, 0], 40], [ft / d, [0.9, 1.9, 4.8], [0, 0.8, 0.3], 38], [1, [0.4, 3.6, 7.4], [-0.3, 1.3, 0], 40]], u, d);
          break;
        }
        case 'final': {
          const to = bal.to, fu = m.usava ?? d * 0.5;
          to.vida(tt); to.expr(u > fu ? 'piscando' : 'feliz', tt); to.olhar(0.2, 0.1);
          to.bracos[1].rotation.set(-1.3, 0, 0.5); to.bracos[0].rotation.set(u > fu ? -2.5 : -0.3, 0, -0.25);
          bal.tab.userData.tela.material.map = bal.TX.logo;
          bal.tab.rotation.y = lerp(-0.35, 0.0, eo(prog(u, fu, 0.5)));
          bal.notas.forEach((n) => n.scale.setScalar(1));
          camera(BBAL, [[0, [0.0, 3.0, 6.0], [0.2, 2.4, 0], 40], [fu / d, [0.4, 2.8, 5.8], [0.5, 2.4, 0.3], 40], [1, [1.25, 2.45, 5.6], [1.25, 2.35, 0.75], 40]], u, d);
          break;
        }
        default: camera(BASE_RUA, [[0, [0, 2, 6], [0, 2, 0]], [1, [0, 2, 6], [0, 2, 0]]], u, d);
      }
    };
    ESC3D.push({ t0, t1, raiz, update, cam, fundo: 0x0b1030 });
    return t1 - t0;
  };
  // peças reaproveitadas pela versão com personagens 2D (historia2.js)
  historia.kit = { clamp, lerp, io, eo, prog, pulo, rnd, V, mat, luzMat, M, RB, textoTex, rotulo3d, sombra, boneco, moeda, nota, lanche, fatia, moto, balde,
    celularApp, tablet, calculadora, visorVermelho, visorNeutro, ceu, listras, loja, poste, CORES, PELES, montaRua, montaEscritorio, montaPalco, montaMapa,
    montaCozinha, montaBalcao };
  return historia;
}
