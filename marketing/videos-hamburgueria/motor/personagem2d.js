// Personagens 2D "recortados" para as histórias: cada quadro o personagem é desenhado num canvas (contorno grosso,
// cor chapada com sombra suave, expressão trocada por desenho) e o canvas vira a textura de um plano em pé no cenário 3D,
// sempre virado para a câmera, com a sombra do próprio desenho projetada no chão.
//
// Coordenadas do desenho: origem nos pés, y para cima, em "px de personagem" (cabeça no alto a ~1150 px).
export function criaKit2D(THREE, opcoes = {}) {
  const TINTA = '#1d1611';
  const CW = 1024, CH = 1536, PE = 1480;          // canvas e linha do chão
  const ALT = opcoes.altura ?? 2.2;               // altura do personagem no mundo
  const PX = ALT / 1150;
  const logoImg = opcoes.logo ?? null;
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rad = (g) => (g * Math.PI) / 180;

  // textura de papel (granulado leve que fica por cima das cores)
  const papel = document.createElement('canvas'); papel.width = papel.height = 256;
  { const c = papel.getContext('2d'); const im = c.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 128 + (rnd(i * 0.37) - 0.5) * 70; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0); }

  // ---------------------------------------------------------------- traço
  function contorno(c, lw = 11) { c.lineWidth = lw; c.strokeStyle = TINTA; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  function sombreia(c, cx, cy, r, forca = 1) {    // luz de cima à esquerda, sombra embaixo à direita (dentro do clip atual)
    const g = c.createRadialGradient(cx - r * 0.45, cy - r * 0.55, r * 0.1, cx, cy, r * 1.25);
    g.addColorStop(0, `rgba(255,255,255,${0.2 * forca})`); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(40,20,10,${0.22 * forca})`);
    c.fillStyle = g; c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    c.globalAlpha = 0.07; c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(papel, 'repeat'); c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  function forma(c, caminho, cor, o = {}) {       // preenche, sombreia por dentro e contorna
    c.beginPath(); caminho(c); c.fillStyle = cor; c.fill();
    if (o.sombra !== false) { c.save(); c.beginPath(); caminho(c); c.clip(); sombreia(c, o.cx ?? 0, o.cy ?? 0, o.r ?? 200, o.forca ?? 1); c.restore(); }
    c.beginPath(); caminho(c); contorno(c, o.lw ?? 11);
  }
  function macarrao(c, pts, grossura, cor) {      // braço/perna: traço grosso com contorno
    const caminho = () => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); if (pts.length === 3) c.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else c.lineTo(pts[1][0], pts[1][1]); };
    c.lineCap = 'round'; c.lineJoin = 'round';
    caminho(); c.lineWidth = grossura + 22; c.strokeStyle = TINTA; c.stroke();
    caminho(); c.lineWidth = grossura; c.strokeStyle = cor; c.stroke();
  }
  function gota(c, x, y, s = 1, cor = '#8fd6ff') {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.beginPath(); c.moveTo(0, -34); c.quadraticCurveTo(22, -4, 18, 10); c.arc(0, 10, 18, 0, Math.PI); c.quadraticCurveTo(-22, -4, 0, -34);
    c.fillStyle = cor; c.fill(); contorno(c, 7);
    c.beginPath(); c.ellipse(-6, 6, 5, 8, 0.3, 0, 7); c.fillStyle = 'rgba(255,255,255,.8)'; c.fill();
    c.restore();
  }

  // ---------------------------------------------------------------- expressões
  // olhos: ponto, anel, arregalado, meio, feliz, fechado, brilho, x, pisca | sob: neutra, brava, preocupada, alta, cetica
  // boca: reta, sorriso, sorrisao, triste, aberta, dentes, lado, lingua, tremida, o
  const EXPR = {
    neutro: { olhos: 'ponto', sob: 'neutra', boca: 'sorriso', bocaL: 0.6 },
    feliz: { olhos: 'feliz', sob: 'alta', boca: 'sorrisao' },
    orgulhoso: { olhos: 'meio', sob: 'cetica', boca: 'lado' },
    chocado: { olhos: 'arregalado', sob: 'alta', boca: 'o', suor: 2 },
    desespero: { olhos: 'arregalado', sob: 'preocupada', boca: 'dentes', suor: 4 },
    pensativo: { olhos: 'ponto', sob: 'cetica', boca: 'lado', olharY: 0.8 },
    determinado: { olhos: 'ponto', sob: 'brava', boca: 'dentes' },
    poder: { olhos: 'brilho', sob: 'brava', boca: 'dentes', suor: 2 },
    cansado: { olhos: 'fechado', sob: 'preocupada', boca: 'triste', suor: 3 },
    triste: { olhos: 'ponto', sob: 'preocupada', boca: 'triste', olharY: -0.6 },
    piscando: { olhos: 'pisca', sob: 'alta', boca: 'sorrisao' },
    calmo: { olhos: 'meio', sob: 'neutra', boca: 'sorriso', bocaL: 0.8 },
    bobo: { olhos: 'anel', sob: 'alta', boca: 'lingua' },
    nervoso: { olhos: 'anel', sob: 'preocupada', boca: 'tremida', suor: 2 },
    zonzo: { olhos: 'x', sob: 'preocupada', boca: 'aberta' },
  };

  function olho(c, x, y, tipo, lado, olhar, pisca) {
    c.save(); c.translate(x, y);
    if (pisca && !['x', 'feliz', 'fechado', 'brilho'].includes(tipo)) tipo = 'fechado';
    const ox = olhar[0] * 10, oy = -olhar[1] * 10;
    switch (tipo) {
      case 'ponto': c.beginPath(); c.ellipse(ox, oy, 15, 21, 0, 0, 7); c.fillStyle = TINTA; c.fill();
        c.beginPath(); c.arc(ox + 5, oy - 8, 5, 0, 7); c.fillStyle = '#fff'; c.fill(); break;
      case 'anel': c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fillStyle = '#fff'; c.fill(); contorno(c, 9);
        c.beginPath(); c.arc(ox * 1.6, oy * 1.6, 15, 0, 7); c.fillStyle = TINTA; c.fill(); break;
      case 'arregalado': c.beginPath(); c.arc(0, 0, 54, 0, 7); c.fillStyle = '#fff'; c.fill(); contorno(c, 10);
        c.beginPath(); c.arc(ox, oy, 9, 0, 7); c.fillStyle = TINTA; c.fill(); break;
      case 'meio': c.beginPath(); c.ellipse(ox, oy + 6, 16, 15, 0, 0, 7); c.fillStyle = TINTA; c.fill();
        c.beginPath(); c.moveTo(-26, -4); c.lineTo(26, lado * 0 - 4); contorno(c, 10); break;
      case 'feliz': c.beginPath(); c.arc(0, 10, 22, Math.PI * 1.1, Math.PI * 1.9); contorno(c, 11); break;
      case 'fechado': c.beginPath(); c.moveTo(-22, 4); c.quadraticCurveTo(0, 14, 22, 4); contorno(c, 10); break;
      case 'pisca': if (lado > 0) { c.beginPath(); c.arc(0, 10, 22, Math.PI * 1.1, Math.PI * 1.9); contorno(c, 11); }
        else { c.beginPath(); c.ellipse(0, 0, 15, 21, 0, 0, 7); c.fillStyle = TINTA; c.fill(); } break;
      case 'brilho': c.shadowColor = '#ffd23a'; c.shadowBlur = 40;
        c.beginPath(); c.arc(0, 0, 42, 0, 7); c.fillStyle = '#fff3b0'; c.fill(); c.shadowBlur = 0;
        c.beginPath(); c.arc(0, 0, 42, 0, 7); c.lineWidth = 10; c.strokeStyle = '#e8a10f'; c.stroke();
        c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fillStyle = '#e8a10f'; c.fill(); break;
      case 'x': c.beginPath(); c.moveTo(-20, -20); c.lineTo(20, 20); c.moveTo(20, -20); c.lineTo(-20, 20); contorno(c, 11); break;
    }
    c.restore();
  }
  function sobrancelha(c, x, y, tipo, lado, pelo) {
    const ang = { neutra: 0, brava: 22, preocupada: -20, alta: 0, cetica: lado < 0 ? -14 : 8 }[tipo] ?? 0;
    const dy = { alta: -26, cetica: lado < 0 ? -20 : 4, brava: 8, preocupada: -6 }[tipo] ?? 0;
    c.save(); c.translate(x, y + dy); c.rotate(rad(ang) * lado);
    c.beginPath(); c.moveTo(-30, 0); c.quadraticCurveTo(0, -8, 30, 0); c.lineWidth = 16; c.strokeStyle = pelo; c.lineCap = 'round'; c.stroke();
    c.restore();
  }
  function boca(c, x, y, tipo, larg = 1, aberta = 0) {
    c.save(); c.translate(x, y);
    const L = 42 * larg;
    switch (tipo) {
      case 'reta': c.beginPath(); c.moveTo(-L * 0.7, 0); c.lineTo(L * 0.7, 0); contorno(c, 10); break;
      case 'sorriso': c.beginPath(); c.moveTo(-L, -6); c.quadraticCurveTo(0, 26 + aberta * 10, L, -6); contorno(c, 10); break;
      case 'triste': c.beginPath(); c.moveTo(-L * 0.8, 12); c.quadraticCurveTo(0, -16, L * 0.8, 12); contorno(c, 10); break;
      case 'lado': c.beginPath(); c.moveTo(-L * 0.7, 6); c.quadraticCurveTo(L * 0.3, 10, L * 0.9, -10); contorno(c, 10); break;
      case 'tremida': c.beginPath(); c.moveTo(-L, 0); for (let i = 1; i <= 6; i++) c.lineTo(-L + (i * 2 * L) / 6, i % 2 ? -7 : 7); contorno(c, 9); break;
      case 'o': c.beginPath(); c.ellipse(0, 8, 20 + aberta * 6, 28 + aberta * 8, 0, 0, 7); c.fillStyle = '#4a1414'; c.fill(); contorno(c, 9); break;
      case 'aberta': c.beginPath(); c.ellipse(0, 8, 34, 26 + aberta * 10, 0, 0, 7); c.fillStyle = '#4a1414'; c.fill(); contorno(c, 9); break;
      case 'sorrisao': case 'lingua': {
        const h = 40 + aberta * 12;
        const cam = () => { c.beginPath(); c.moveTo(-L * 1.05, -6); c.lineTo(L * 1.05, -6); c.quadraticCurveTo(L * 0.9, h, 0, h); c.quadraticCurveTo(-L * 0.9, h, -L * 1.05, -6); c.closePath(); };
        cam(); c.fillStyle = '#4a1414'; c.fill();
        c.save(); cam(); c.clip();
        c.fillStyle = '#fff'; c.fillRect(-L * 1.1, -10, L * 2.2, 16);
        c.beginPath(); c.ellipse(tipo === 'lingua' ? 8 : 0, h - 2, L * 0.55, 20, 0, 0, 7); c.fillStyle = '#e0576a'; c.fill();
        c.restore(); cam(); contorno(c, 9);
        if (tipo === 'lingua') { c.beginPath(); c.ellipse(10, h + 18, 22, 26, 0, 0, 7); c.fillStyle = '#e0576a'; c.fill(); contorno(c, 8); }
        break;
      }
      case 'dentes': {
        const w = L * 2.1, h = 40;
        c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 12); c.fillStyle = '#fff'; c.fill(); contorno(c, 9);
        c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(w / 2, 0); for (let i = 1; i < 5; i++) { c.moveTo(-w / 2 + (i * w) / 5, -h / 2); c.lineTo(-w / 2 + (i * w) / 5, h / 2); }
        c.lineWidth = 5; c.strokeStyle = TINTA; c.stroke(); break;
      }
    }
    c.restore();
  }

  // ---------------------------------------------------------------- objetos que o personagem segura (desenhados)
  const SEGURA = {
    lanche: (c) => { c.save(); c.translate(0, -10);
      forma(c, (k) => { k.ellipse(0, -18, 62, 40, 0, Math.PI, 0); k.closePath(); }, '#e2a35a', { cx: 0, cy: -30, r: 60 });
      c.fillStyle = '#6fbf4a'; c.beginPath(); c.ellipse(0, -2, 70, 12, 0, 0, 7); c.fill(); contorno(c, 7);
      forma(c, (k) => k.roundRect(-62, 0, 124, 26, 12), '#6b3a22', { sombra: false, lw: 8 });
      forma(c, (k) => k.roundRect(-60, 24, 120, 22, 10), '#d99a4e', { sombra: false, lw: 8 });
      c.fillStyle = '#fff3d6'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(-36 + i * 12, -38 + (i % 2) * 8, 3, 6, 0.4, 0, 7); c.fill(); }
      c.restore(); },
    espatula: (c) => { c.save(); c.rotate(-0.4); forma(c, (k) => k.roundRect(-8, -110, 16, 110, 6), '#5a3a22', { sombra: false, lw: 7 });
      forma(c, (k) => k.roundRect(-38, -170, 76, 64, 10), '#c9ced4', { sombra: false, lw: 8 }); c.restore(); },
    jarra: (c) => { forma(c, (k) => { k.moveTo(-46, -80); k.lineTo(46, -80); k.lineTo(38, 40); k.lineTo(-38, 40); k.closePath(); }, '#8a5a36', { cx: 0, cy: -20, r: 70 }); },
    fita: (c) => { c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fillStyle = '#c9ced4'; c.fill(); contorno(c, 8); c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fillStyle = '#7a8088'; c.fill(); contorno(c, 6); },
    nota: (c) => { forma(c, (k) => k.roundRect(-60, -30, 120, 60, 8), '#4fb06d', { sombra: false, lw: 7 }); c.fillStyle = '#2d7a45'; c.font = '800 34px Poppins'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('R$', 0, 2); },
    calculadora: (c) => { forma(c, (k) => k.roundRect(-50, -74, 100, 140, 12), '#2c2f38', { sombra: false, lw: 8 });
      c.fillStyle = '#c9d6b8'; c.fillRect(-38, -62, 76, 30); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { c.fillStyle = '#e7e7ea'; c.fillRect(-36 + j * 26, -22 + i * 26, 20, 18); } },
  };

  // ---------------------------------------------------------------- o personagem
  function personagem(s = {}) {
    const esc = s.escala ?? 1;
    const cv = document.createElement('canvas'); cv.width = Math.round(CW * esc); cv.height = Math.round(CH * esc);
    const c = cv.getContext('2d');
    const textura = new THREE.CanvasTexture(cv); textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(CW * PX, CH * PX); geo.translate(0, (CH * PX) / 2 - (CH - PE) * PX, 0);
    const material = new THREE.MeshBasicMaterial({ map: textura, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false });
    const plano = new THREE.Mesh(geo, material);
    const g = new THREE.Group(); g.add(plano);
    // sombra: o mesmo desenho deitado no chão, na direção da luz
    const geoS = new THREE.PlaneGeometry(CW * PX, CH * PX); geoS.translate(0, (CH * PX) / 2 - (CH - PE) * PX, 0);
    const matS = new THREE.ShaderMaterial({
      uniforms: { map: { value: textura }, opacidade: { value: s.sombra ?? 0.34 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float opacidade; varying vec2 vUv;
        void main(){ float a = 0.0; for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++) a += texture2D(map, vUv + vec2(float(i),float(j))*0.006).a; a /= 25.0;
          gl_FragColor = vec4(0.0,0.0,0.0, a * opacidade * smoothstep(1.0, 0.25, vUv.y)); }` });
    const sombraM = new THREE.Mesh(geoS, matS); sombraM.renderOrder = -1;
    const piv = new THREE.Group(); piv.add(sombraM); sombraM.rotation.x = -Math.PI / 2; sombraM.position.y = 0.012;
    g.add(piv);

    const cor = { pele: s.pele ?? '#f2c49b', camisa: s.camisa ?? '#d8452f', calca: s.calca ?? '#2d3350', sapato: s.sapato ?? '#2a211c',
      pelo: s.pelo ?? '#3a2416', avental: s.avental ?? null, bone: s.bone ?? null };
    const fase = rnd(s.semente ?? 1) * 10;

    function desenha(e = {}) {
      const t = e.t ?? 0;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(esc, 0, 0, esc, (CW / 2) * esc, PE * esc);      // origem nos pés; y do desenho cresce para baixo (usamos -y)
      const ex = { ...(EXPR[e.expr] ?? EXPR.neutro), ...(e.rosto ?? {}) };
      const resp = Math.sin(t * 2.2 + fase) * 6;                     // respiração
      const passo = e.passo;
      const bob = passo != null ? Math.abs(Math.sin(passo)) * 16 : 0;
      const pulo = (e.pulo ?? 0) + bob;
      const sq = e.squash ?? 1;
      c.save(); c.translate(e.dx ?? 0, 0);
      // aura de "poder": chamas com contorno atrás do corpo
      if (e.aura) {
        const k = clamp(e.aura); c.save(); c.globalAlpha = k;
        [[1.0, '#ff7a12', 10], [0.8, '#ffc22a', 0], [0.58, '#fff2a8', 0]].forEach(([sc, corF, lw], camada) => {
          const rx = 310 * sc, ry = 560 * sc, cyA = -580, N = 13;
          const P = (a) => [Math.sin(a) * rx, cyA - Math.cos(a) * ry];
          c.beginPath();
          for (let i = 0; i < N; i++) {
            const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
            const [x0, y0] = P(a0), [x1, y1] = P(a1), [xm, ym] = P(am);
            const cima = 0.3 + 0.7 * (1 + Math.cos(am)) / 2;
            const fl = 0.75 + 0.25 * Math.sin(t * 15 + i * 2.3 + camada) + 0.12 * Math.sin(t * 23 + i);
            const tx = xm * 1.08 + Math.sin(t * 8 + i * 1.7) * 26, ty = ym - (100 + 190 * cima) * fl * sc;
            if (i === 0) c.moveTo(x0, y0);
            c.quadraticCurveTo(x0 + (tx - x0) * 0.2, (y0 + ty) / 2, tx, ty);
            c.quadraticCurveTo(x1 + (tx - x1) * 0.2, (y1 + ty) / 2, x1, y1);
          }
          c.closePath();
          if (camada === 0) { c.shadowColor = 'rgba(255,170,40,.9)'; c.shadowBlur = 60; }
          c.fillStyle = corF; c.fill(); c.shadowBlur = 0;
          if (lw) { c.lineWidth = lw; c.strokeStyle = '#7a2e06'; c.lineJoin = 'round'; c.stroke(); }
        });
        c.restore();
      }
      // pernas
      const pernas = [-1, 1].map((l) => {
        let px = l * 52, py = 0, jx = l * 50;
        if (passo != null) { const a = Math.sin(passo + (l > 0 ? Math.PI : 0)); px += a * 48; py = Math.max(0, Math.cos(passo + (l > 0 ? Math.PI : 0))) * 34; jx += a * 34; }
        if (e.sentado) { px = l * 70; py = 0; jx = l * 80; }
        return { quadril: [l * 50, -(300 + pulo)], joelho: [jx, -(160 + py * 0.6 + pulo * 0.5)], pe: [px, -py] };
      });
      for (const p of pernas) macarrao(c, [p.quadril, p.joelho, p.pe], 54, cor.calca);
      for (const p of pernas) { c.beginPath(); c.ellipse(p.pe[0] + 8 * Math.sign(p.pe[0] || 1), p.pe[1] - 8, 50, 28, 0, 0, 7); c.fillStyle = cor.sapato; c.fill(); contorno(c, 10); }
      // corpo (feijão)
      c.save(); c.translate(0, -(pulo)); c.rotate(rad(e.incl ?? 0)); c.scale(1 / Math.sqrt(sq), sq);
      const cy = -500 - resp * 0.3;
      const corpo = (k) => { k.moveTo(-120, -300); k.bezierCurveTo(-175, -330, -170, -640, -110, -700); k.bezierCurveTo(-60, -740, 60, -740, 110, -700);
        k.bezierCurveTo(170, -640, 175, -330, 120, -300); k.bezierCurveTo(60, -270, -60, -270, -120, -300); k.closePath(); };
      forma(c, corpo, cor.camisa, { cx: 0, cy, r: 230 });
      if (cor.avental) {
        const av = (k) => { k.moveTo(-95, -360); k.bezierCurveTo(-100, -300, 100, -300, 95, -360); k.lineTo(85, -600); k.lineTo(-85, -600); k.closePath(); };
        forma(c, av, cor.avental, { cx: 0, cy: -480, r: 160, forca: 0.6, lw: 9 });
        c.beginPath(); c.moveTo(-80, -600); c.quadraticCurveTo(-60, -690, -30, -715); c.moveTo(80, -600); c.quadraticCurveTo(60, -690, 30, -715); contorno(c, 9);
        if (s.faixa) { c.fillStyle = s.faixa; c.fillRect(-92, -560, 184, 22); c.strokeStyle = TINTA; c.lineWidth = 6; c.strokeRect(-92, -560, 184, 22); }
        if (s.bolsoLogo && logoImg) { c.save(); c.beginPath(); c.arc(0, -455, 44, 0, 7); c.clip(); c.drawImage(logoImg, -44, -499, 88, 88); c.restore(); c.beginPath(); c.arc(0, -455, 44, 0, 7); contorno(c, 7); }
      }
      if (s.jaqueta) { c.beginPath(); c.moveTo(0, -300); c.lineTo(0, -715); contorno(c, 8); }
      // braços (mão = ponta do macarrão)
      const bracos = [-1, 1].map((l) => {
        const [ang, dobra] = (l < 0 ? e.bE : e.bD) ?? [12, 0.15];
        const ombro = [l * 118, -650 - resp * 0.3];
        const Lb = 280, a = rad(ang);
        const mao = [ombro[0] + l * Math.sin(a) * Lb, ombro[1] + Math.cos(a) * Lb];
        const mx = (ombro[0] + mao[0]) / 2, my = (ombro[1] + mao[1]) / 2;
        const nx = -(mao[1] - ombro[1]), ny = mao[0] - ombro[0], nn = Math.hypot(nx, ny) || 1;
        const cotovelo = [mx + (nx / nn) * dobra * 110 * l, my + (ny / nn) * dobra * 110 * l];
        return { l, ombro, cotovelo, mao };
      });
      for (const b of bracos) {
        macarrao(c, [b.ombro, b.cotovelo, b.mao], 40, cor.camisa === cor.pele ? cor.pele : cor.pele);
        c.beginPath(); c.arc(b.ombro[0], b.ombro[1] + 18, 46, 0, 7); c.fillStyle = cor.camisa; c.fill(); contorno(c, 9);
      }
      c.restore();
      // cabeça
      const hc = [e.cabDx ?? 0, -(900 + pulo + resp * 0.5)], r = 212;
      c.save(); c.translate(hc[0], hc[1]); c.rotate(rad((e.cabInc ?? 0) + (e.incl ?? 0) * 0.5));
      forma(c, (k) => k.arc(0, 0, r, 0, 7), cor.pele, { cx: 0, cy: 0, r });
      if (s.cabelo && !cor.bone && !s.capacete) forma(c, (k) => { k.arc(0, 0, r + 4, Math.PI * 1.05, Math.PI * 1.95); k.quadraticCurveTo(r * 0.5, -r * 0.55, 0, -r * 0.62); k.quadraticCurveTo(-r * 0.5, -r * 0.5, -r * 1.0, -r * 0.2); k.closePath(); }, cor.pelo, { cx: 0, cy: -r * 0.7, r: r * 0.8, forca: 0.5, lw: 10 });
      if (s.coque) forma(c, (k) => k.arc(0, -r - 30, 62, 0, 7), cor.pelo, { cx: 0, cy: -r - 30, r: 60, lw: 10 });
      if (s.barba) forma(c, (k) => { k.arc(0, 0, r + 2, Math.PI * 0.08, Math.PI * 0.92); k.quadraticCurveTo(-r * 0.4, r * 0.05, 0, r * 0.2); k.quadraticCurveTo(r * 0.4, r * 0.05, r * Math.cos(Math.PI * 0.08), r * Math.sin(Math.PI * 0.08)); k.closePath(); }, cor.pelo, { cx: 0, cy: r * 0.6, r: r * 0.6, forca: 0.5, lw: 10 });
      // rosto
      const olhar = e.olhar ?? [0, ex.olharY ?? 0];
      const pisca = e.semPiscar ? false : ((t + fase) % 3.3) < 0.1;
      const yOlho = -18;
      for (const l of [-1, 1]) { olho(c, l * 74, yOlho, ex.olhos, l, olhar, pisca); sobrancelha(c, l * 76, yOlho - 74, ex.sob, l, s.corSob ?? TINTA); }
      if (s.oculos) { for (const l of [-1, 1]) { c.beginPath(); c.arc(l * 76, yOlho, 50, 0, 7); c.lineWidth = 11; c.strokeStyle = TINTA; c.stroke(); } c.beginPath(); c.moveTo(-26, yOlho - 6); c.lineTo(26, yOlho - 6); c.stroke(); }
      const falando = e.fala ? (Math.sin(t * 26 + fase) > 0 ? 1 : 0) : 0;
      let tb = ex.boca; if (falando && ['sorriso', 'reta', 'lado'].includes(tb)) tb = 'aberta';
      if (s.bigode) {
        boca(c, 0, 118, tb, ex.bocaL ?? 1, falando);
        forma(c, (k) => { k.moveTo(0, 62); k.bezierCurveTo(-30, 40, -90, 40, -118, 80); k.bezierCurveTo(-100, 110, -50, 100, 0, 84); k.bezierCurveTo(50, 100, 100, 110, 118, 80); k.bezierCurveTo(90, 40, 30, 40, 0, 62); k.closePath(); }, cor.pelo, { cx: 0, cy: 70, r: 90, forca: 0.6, lw: 9 });
      } else boca(c, 0, 100, tb, ex.bocaL ?? 1, falando);
      if (e.rubor || ex.rubor) for (const l of [-1, 1]) { c.beginPath(); c.ellipse(l * 130, 60, 34, 18, 0, 0, 7); c.fillStyle = 'rgba(240,90,90,.35)'; c.fill(); }
      // boné / capacete
      const bonePulo = e.bonePulo ?? 0;
      if (cor.bone) {
        c.save(); c.translate(0, -bonePulo * 160); c.rotate(rad(bonePulo * -18));
        forma(c, (k) => { k.moveTo(-r * 1.0, -r * 0.32); k.bezierCurveTo(-r * 1.02, -r * 1.25, r * 1.02, -r * 1.25, r * 1.0, -r * 0.32); k.quadraticCurveTo(0, -r * 0.48, -r * 1.0, -r * 0.32); k.closePath(); }, cor.bone, { cx: 0, cy: -r * 0.75, r: r * 0.8, lw: 11 });
        forma(c, (k) => k.ellipse(0, -r * 0.33, r * 1.08, 34, 0, 0, 7), cor.bone, { cx: 0, cy: -r * 0.3, r: r, forca: 0.8, lw: 10 });
        if (s.letraBone) { c.beginPath(); c.arc(0, -r * 0.72, 50, 0, 7); c.fillStyle = '#fff6e6'; c.fill(); contorno(c, 8); c.fillStyle = cor.bone; c.font = '900 64px Poppins'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.letraBone, 0, -r * 0.72 + 4); }
        if (s.logoBone && logoImg) { c.save(); c.beginPath(); c.arc(0, -r * 0.72, 56, 0, 7); c.clip(); c.drawImage(logoImg, -56, -r * 0.72 - 56, 112, 112); c.restore(); c.beginPath(); c.arc(0, -r * 0.72, 56, 0, 7); contorno(c, 8); }
        c.restore();
      }
      if (s.capacete) {
        forma(c, (k) => { k.arc(0, -10, r + 30, Math.PI * 0.92, Math.PI * 2.08); k.closePath(); }, s.capacete, { cx: 0, cy: -80, r: r + 30, lw: 12 });
        forma(c, (k) => k.roundRect(-r * 0.85, -r * 0.42, r * 1.7, r * 0.5, 30), '#2a3140', { cx: 0, cy: -r * 0.2, r: r, forca: 1.4, lw: 10 });
        c.beginPath(); c.moveTo(-r * 0.6, -r * 0.3); c.lineTo(-r * 0.25, -r * 0.3); c.lineWidth = 12; c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
      }
      // suor
      const nSuor = e.suor ?? ex.suor ?? 0;
      for (let i = 0; i < nSuor; i++) { const k = ((t * 1.4 + rnd(i + 3)) % 1); const l = i % 2 ? 1 : -1; gota(c, l * (r * 0.95 + rnd(i) * 30), -r * 0.4 + k * 120, 1.1 - k * 0.3); }
      c.restore();
      // o que está segurando
      for (const b of bracos) {
        const it = (b.l < 0 ? e.seguraE : e.seguraD);
        c.save(); c.translate(0, -pulo); c.rotate(rad(e.incl ?? 0));
        if (it && SEGURA[it]) { c.save(); c.translate(b.mao[0], b.mao[1]); SEGURA[it](c); c.restore(); }
        c.beginPath(); c.arc(b.mao[0], b.mao[1], 34, 0, 7); c.fillStyle = cor.pele; c.fill(); contorno(c, 10);
        if (e.joinha && b.l > 0) { c.beginPath(); c.ellipse(b.mao[0] + 6, b.mao[1] - 44, 13, 26, 0.15, 0, 7); c.fillStyle = cor.pele; c.fill(); contorno(c, 8); }
        c.restore();
      }
      c.restore();
      // interrogações
      if (e.interroga) {
        const k = clamp(e.interroga);
        [[-150, -1240, -0.25, 0.8], [60, -1330, 0.12, 1.15], [210, -1220, 0.3, 0.75]].forEach(([x, y, rr, sc], i) => {
          const kk = clamp(k * 3 - i * 0.6); if (kk <= 0) return;
          c.save(); c.translate(x, y + Math.sin(t * 5 + i) * 10); c.rotate(rr); c.scale(sc * kk, sc * kk);
          c.font = '900 210px Poppins'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 22; c.strokeStyle = TINTA; c.lineJoin = 'round';
          c.strokeText('?', 0, 0); c.fillStyle = '#ffd84d'; c.fillText('?', 0, 0); c.restore();
        });
      }
      textura.needsUpdate = true;
    }

    const api = {
      g, plano, sombra: sombraM, material, canvas: cv, desenha,
      // vira o plano para a câmera (só no eixo vertical) e põe a sombra na direção da luz
      vira(cam, luz = { ang: 0.6, comp: 0.55 }) {
        const p = new THREE.Vector3(); g.getWorldPosition(p);
        const cp = new THREE.Vector3(); cam.getWorldPosition(cp);
        plano.rotation.y = Math.atan2(cp.x - p.x, cp.z - p.z) - g.rotation.y;
        piv.rotation.y = luz.ang - g.rotation.y; sombraM.scale.set(1, luz.comp, 1);
      },
      tinta(corHex) { material.color.set(corHex); },
    };
    return api;
  }

  // recorte genérico (efeito, objeto desenhado): plano virado para a câmera com um canvas próprio
  function recorte(w, h, alturaMundo, desenhar) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(alturaMundo * w / h, alturaMundo); geo.translate(0, alturaMundo / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false }));
    const g = new THREE.Group(); g.add(m);
    return {
      g, m, c,
      desenha(...a) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); desenhar(c, w, h, ...a); tx.needsUpdate = true; },
      vira(cam) { const p = new THREE.Vector3(); g.getWorldPosition(p); const cp = new THREE.Vector3(); cam.getWorldPosition(cp); m.rotation.y = Math.atan2(cp.x - p.x, cp.z - p.z) - g.rotation.y; },
    };
  }

  return { personagem, recorte, EXPR, TINTA, PX, ALT, contorno, forma, gota, macarrao, sombreia };
}
