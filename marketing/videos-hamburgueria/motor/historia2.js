// História com personagens 2D recortados dentro dos cenários 3D, no estilo dos "story clips" analisados quadro a quadro:
// câmera que segura (com um leve avanço) e dá golpes rápidos com borrão de movimento, dissolves de 7 quadros entre as tomadas,
// fundo desfocado pela profundidade, brilho nas luzes, cor por fase da história, vinheta e grão.
// Cena 'historia2': c.tomadas = [{cena, dur, m}], c.palavras = [[palavra, segundos desde o início da cena]].
// Tudo é função do tempo (renderAt(t) desenha qualquer quadro em qualquer ordem).
import { criaKit2D } from './personagem2d.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export function instalaHistoria2(K, historia) {
  const { THREE, cue, ESC3D, logoTex } = K;
  const kit = historia.kit;
  const { clamp, lerp, eo, prog, pulo, rnd, V, mat, M, RB, rotulo3d } = kit;
  const RW = 720, RH = 1280;          // resolução interna do 3D (a gradação final amplia para 1080x1920)
  const DISS = 7 / 30;                // dissolve entre tomadas
  const OBT = 0.6;                    // obturador do borrão de movimento, em quadros
  const q4 = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - 8 * (1 - x) ** 4);
  const sem = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ruido = (t, f) => Math.sin(t * f) * 0.6 + Math.sin(t * f * 2.3 + 1.7) * 0.3 + Math.sin(t * f * 4.7 + 0.4) * 0.1;

  // ---------------------------------------------------------------- pós-processamento
  const novoRT = (prof) => {
    const r = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: prof ? 4 : 0 });
    if (prof) { r.depthTexture = new THREE.DepthTexture(RW, RH); r.depthTexture.type = THREE.UnsignedIntType; }
    return r;
  };
  const rtCena = novoRT(true), rtSub = novoRT(true), rtAcc = novoRT(false), rtA = novoRT(false), rtB = novoRT(false), rtMix = novoRT(false);
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const passe = (uniforms, fs, o = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, ...o }));
  const pAcum = passe({ t: { value: null }, op: { value: 1 } },
    'uniform sampler2D t; uniform float op; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, op); }',
    { transparent: true, blending: THREE.NormalBlending });
  const pDof = passe({ tCor: { value: null }, tProf: { value: null }, texel: { value: new THREE.Vector2(1 / RW, 1 / RH) }, perto: { value: 0.05 }, longe: { value: 400 },
    foco: { value: 5 }, abert: { value: 8 }, maxCoc: { value: 15 } }, `
    uniform sampler2D tCor, tProf; uniform vec2 texel; uniform float perto, longe, foco, abert, maxCoc; varying vec2 vUv;
    float vz(float d){ return perto * longe / (longe - d * (longe - perto)); }
    float coc(float z){ return min(maxCoc, abert * abs(z - foco) / max(z, 0.001)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 base = texture2D(tCor, vUv);
      float zc = vz(texture2D(tProf, vUv).x); float cc = coc(zc);
      if (cc < 0.7) { gl_FragColor = vec4(base.rgb, 1.0); return; }
      vec3 acc = base.rgb; float ws = 1.0; float gira = hash(gl_FragCoord.xy) * 6.2831;
      for (int i = 0; i < 28; i++) {
        float fi = float(i); float r = sqrt((fi + 0.5) / 28.0) * cc; float a = fi * 2.39996 + gira;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * texel;
        vec3 cs = texture2D(tCor, uv).rgb; float zs = vz(texture2D(tProf, uv).x); float ks = coc(zs);
        float w = zs > zc * 0.96 ? 1.0 : clamp(ks - r + 0.5, 0.0, 1.0);
        w *= 1.0 + 1.6 * max(0.0, dot(cs, vec3(0.2126, 0.7152, 0.0722)) - 0.9);
        acc += cs * w; ws += w;
      }
      gl_FragColor = vec4(acc / ws, 1.0);
    }`);
  const pMix = passe({ tA: { value: null }, tB: { value: null }, k: { value: 0 } },
    'uniform sampler2D tA, tB; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = vec4(mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, k), 1.0); }');
  const pGrade = passe({ t: { value: null }, expo: { value: 1 }, sat: { value: 1.05 }, tint: { value: new THREE.Vector3(1, 1, 1) }, vin: { value: 0.5 },
    grao: { value: 0.045 }, tempo: { value: 0 }, res: { value: new THREE.Vector2(1080, 1920) }, fade: { value: 1 } }, `
    uniform sampler2D t; uniform float expo, sat, vin, grao, tempo, fade; uniform vec3 tint; uniform vec2 res; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 neutro(vec3 c){   // Khronos PBR Neutral: mantém as cores chapadas e só comprime os brilhos
      float x = min(c.r, min(c.g, c.b)); float off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off;
      float pico = max(c.r, max(c.g, c.b)); if (pico < 0.76) return c;
      float d = 0.24; float np = 1.0 - d * d / (pico + d - 0.76); c *= np / pico;
      float g = 1.0 - 1.0 / (0.15 * (pico - np) + 1.0); return mix(c, vec3(np), g);
    }
    vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec3 c = texture2D(t, vUv).rgb * expo * tint;
      c = neutro(max(c, 0.0));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, sat), 0.0);
      vec2 q = vUv - 0.5; q.x *= 0.5625 * 1.15;
      c *= mix(1.0, smoothstep(0.78, 0.18, length(q) * 1.15), vin);
      c = srgb(clamp(c * fade, 0.0, 1.0));
      c += (hash(floor(vUv * res) + fract(tempo * 7.13) * vec2(91.7, 47.3)) - 0.5) * grao;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.42, 0.5, 1.0);
  const tamanho = new THREE.Vector2();

  // ---------------------------------------------------------------- personagens 2D
  const K2 = criaKit2D(THREE, { altura: 2.3, logo: logoTex.image });
  let DESENHAR = true, TINTA = 0xffffff, LUZ = { ang: 0.6, comp: 0.5 };
  const ATIVOS = [];
  const ELENCO = [];
  function ator(opcoes, escala = 1) {
    const p = K2.personagem({ ...opcoes, escala });
    p.pose = (e) => { if (DESENHAR) p.desenha(e); p.g.visible = true; p.material.color.set(TINTA); ATIVOS.push(p); return p; };
    ELENCO.push(p);
    return p;
  }
  const ZE = { pele: '#f2c49b', camisa: '#d8452f', avental: '#faf3e8', faixa: '#d8452f', bone: '#d8452f', letraBone: 'Z', bigode: true, pelo: '#4a2a18', calca: '#2d3350', semente: 1 };
  const TO = { pele: '#c98e62', camisa: '#2f9e6e', avental: '#f2fff7', faixa: '#2f9e6e', bone: '#2f9e6e', letraBone: 'T', oculos: true, barba: true, pelo: '#2a1a10', calca: '#2b3040', semente: 5 };
  const CLI = [['#3f7fd9', '#26304a', '#f2c9a0', '#2a1a10'], ['#8a4fd1', '#2f2a3d', '#8d5a3b', '#111111'], ['#2fa37a', '#2a2f3d', '#e8b48a', '#5a3a20'],
    ['#e0a52d', '#32354a', '#a8704a', '#c89a5a'], ['#d45f8e', '#2c3045', '#f0c08e', '#2a1a10'], ['#5bc0d8', '#3a2f2a', '#d9a173', '#111111'],
    ['#ef7b3b', '#2a3346', '#f2c9a0', '#5a3a20'], ['#9bbf3a', '#322a3c', '#8d5a3b', '#2a1a10']];
  const cliente = (i, esc = 0.5) => { const [cm, cl, pe, pl] = CLI[i % CLI.length]; return ator({ camisa: cm, calca: cl, pele: pe, pelo: pl, cabelo: i % 3 !== 1, coque: i % 4 === 2, bone: i % 3 === 1 ? CLI[(i + 3) % 8][0] : null, semente: 10 + i }, esc); };

  // ---------------------------------------------------------------- câmera: segura e golpeia
  const cam = new THREE.PerspectiveCamera(38, RW / RH, 0.05, 400);
  const pose = (k, u) => (k.fn ? k.fn(u) : { p: V(...k.p), a: V(...k.a), f: k.f ?? 38, r: k.r ?? 0 });
  function segura(k, u) {          // a câmera nunca para: avança devagar na direção do alvo e pode deslizar
    const P = pose(k, u); if (k.fn) return P;
    const dt = Math.max(0, u - k.t);
    P.p.addScaledVector(P.a.clone().sub(P.p), Math.min(0.5, (k.push ?? 0.035) * dt));
    if (k.dv) { const d = V(...k.dv).multiplyScalar(dt); P.p.add(d); if (!k.alvoFixo) P.a.add(d); }
    if (k.da) P.a.add(V(...k.da).multiplyScalar(dt));
    P.f *= 1 - (k.zoom ?? 0) * dt; P.r += (k.dr ?? 0) * dt;
    return P;
  }
  function interpola(A, B, k) {    // direção em coordenadas esféricas: um giro de 180° passa pelo lado, não pelo meio
    const dA = A.a.clone().sub(A.p), dB = B.a.clone().sub(B.p), lA = dA.length(), lB = dB.length();
    const yA = Math.atan2(dA.x, dA.z); let yB = Math.atan2(dB.x, dB.z);
    while (yB - yA > Math.PI) yB -= 2 * Math.PI; while (yB - yA < -Math.PI) yB += 2 * Math.PI;
    const pA = Math.asin(clamp(dA.y / lA, -1, 1)), pB = Math.asin(clamp(dB.y / lB, -1, 1));
    const y = lerp(yA, yB, k), pt = lerp(pA, pB, k), l = lerp(lA, lB, k), p = A.p.clone().lerp(B.p, k);
    return { p, a: p.clone().add(V(Math.sin(y) * Math.cos(pt), Math.sin(pt), Math.cos(y) * Math.cos(pt)).multiplyScalar(l)), f: lerp(A.f, B.f, k), r: lerp(A.r, B.r, k) };
  }
  function trilho(ch, u) {          // ch: [{t, p, a, f, r, g (duração do golpe que chega nesta chave), push, dv, da, zoom, fn}]
    let i = 0; for (let j = 1; j < ch.length; j++) if (u >= ch[j].t - (ch[j].g ?? 0.4)) i = j;
    const k = ch[i], g = k.g ?? 0.4;
    if (i > 0 && u < k.t) return interpola(segura(ch[i - 1], k.t - g), pose(k, u), (k.ease ?? q4)(clamp((u - (k.t - g)) / g)));
    return segura(k, u);
  }
  const treme = (P, tt, amp) => { if (amp <= 0) return P; const d = V(ruido(tt, 31), ruido(tt + 3, 27), 0).multiplyScalar(amp); P.p.add(d); P.a.add(d.multiplyScalar(0.4)); return P; };
  function poeCam(P) { cam.position.copy(P.p); cam.up.set(0, 1, 0); cam.lookAt(P.a); if (P.r) cam.rotateZ(P.r); cam.fov = P.f; cam.updateProjectionMatrix(); }
  function movimento(P0, P1) {     // quantos px a imagem anda por quadro (no plano de foco)
    const d0 = P0.a.clone().sub(P0.p), d1 = P1.a.clone().sub(P1.p), l = d1.length();
    const ang = d0.normalize().angleTo(d1.normalize()) + P0.p.distanceTo(P1.p) / Math.max(l, 0.5) + Math.abs(P1.f - P0.f) / P1.f * 0.6 + Math.abs(P1.r - P0.r) * 0.5;
    return (ang * RH) / ((P1.f * Math.PI) / 180);
  }

  return async function historia2(c, t0, L) {
    await document.fonts.load('900 80px Poppins'); await document.fonts.load('800 80px Poppins');
    const raiz = new THREE.Group();
    const cena = new THREE.Scene(); cena.environment = K.ENV; cena.add(raiz);

    // ------------------------------------------------ cenários (os mesmos da primeira versão, sem os bonecos 3D)
    const acende = (g, kSem = 4, kCom = 1.5) => { const vistos = new Set(); g.traverse((o) => { const m = o.material; if (!m || vistos.has(m) || !m.isMeshBasicMaterial || m.side === THREE.BackSide) return; vistos.add(m); m.color.multiplyScalar(m.map ? kCom : kSem); }); };
    const rua = kit.montaRua(); raiz.add(rua.g);
    [rua.ze.g, rua.to.g, ...rua.fila.map((b) => b.g), ...rua.poucos.map((b) => b.g), ...rua.motos].forEach((o) => (o.visible = false));
    acende(rua.g);
    rua.g.children.forEach((o) => { if (o.position.x === 8 && o.position.z === -5.9) o.position.x = 15; });   // poste que tapava a fila
    // prédios nos vãos da rua e uma linha de prédios altos ao fundo (janelas acesas viram bokeh no desfoque)
    function predio(w, h, cor, sem0) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * h / w);
      const em = document.createElement('canvas'); em.width = cv.width; em.height = cv.height;
      const x = cv.getContext('2d'), e = em.getContext('2d');
      x.fillStyle = cor; x.fillRect(0, 0, cv.width, cv.height); e.fillStyle = '#000'; e.fillRect(0, 0, em.width, em.height);
      const nx = Math.max(2, Math.round(w / 1.4)), ny = Math.max(2, Math.round(h / 1.6)), cw = cv.width / nx, ch = cv.height / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny - 1; j++) {
        const aceso = rnd(sem0 * 31 + i * 7 + j * 13) > 0.45, cj = ['#ffd58a', '#ffe9b8', '#ffc46b', '#bfe3ff'][Math.floor(rnd(sem0 + i + j * 3) * 4)];
        x.fillStyle = aceso ? cj : 'rgba(10,12,30,.75)'; x.fillRect(i * cw + cw * 0.22, j * ch + ch * 0.25, cw * 0.56, ch * 0.5);
        if (aceso) { e.fillStyle = cj; e.fillRect(i * cw + cw * 0.22, j * ch + ch * 0.25, cw * 0.56, ch * 0.5); }
      }
      const tx = new THREE.CanvasTexture(cv), te = new THREE.CanvasTexture(em); tx.colorSpace = te.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Group();
      g.add(M(new THREE.BoxGeometry(w, h, 3), [mat(cor, { r: 0.9 }), mat(cor, { r: 0.9 }), mat(cor, { r: 0.9 }), mat(cor, { r: 0.9 }),
        new THREE.MeshStandardMaterial({ map: tx, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.9 }), mat(cor, { r: 0.9 })], [0, h / 2, -1.5]));
      g.add(M(new THREE.BoxGeometry(w + 0.3, 0.3, 3.3), mat(0x1c1a26, { r: 0.8 }), [0, h, -1.5]));
      return g;
    }
    const CP = ['#3a3550', '#4a3a3a', '#2f3a4a', '#453a52', '#3d4a44'];
    [[6.75, 6.0, 7, -1], [-7.25, 7.0, 8.5, -1], [21.0, 7.5, 9, -1], [-22.0, 7.5, 7.5, -1], [-5.75, 6.2, 8, 1], [8.25, 7.2, 6.5, 1], [23, 7.5, 9.5, 1], [-20, 7.5, 8, 1]].forEach(([x, w2, h2, lado], i) => {
      const b = predio(w2, h2, CP[i % 5], i + 1); b.position.set(x, 0.2, lado * 10.02); if (lado > 0) b.rotation.y = Math.PI; rua.g.add(b); });
    for (let i = 0; i < 14; i++) { for (const lado of [-1, 1]) { const w2 = 5 + rnd(i * 3 + lado) * 4, h2 = 11 + rnd(i * 5 + lado) * 9;
      const b = predio(w2, h2, CP[(i + 2) % 5], 40 + i * 2 + lado); b.position.set(-36 + i * 5.6, 0, lado * 17); if (lado > 0) b.rotation.y = Math.PI; rua.g.add(b); } }
    const esc = kit.montaEscritorio(); esc.g.position.set(200, 0, 0); raiz.add(esc.g); esc.ze.g.visible = false;
    esc.g.traverse((o) => { if (o.geometry?.type === 'PlaneGeometry' && o.position.x === -2.0 && o.position.y === 3.2) o.visible = false; });   // o calendário antigo
    const palco = kit.montaPalco(); palco.position.set(400, 0, 0); raiz.add(palco);
    const mapa = kit.montaMapa(); mapa.g.position.set(600, 0, 0); raiz.add(mapa.g);
    const coz = kit.montaCozinha(); coz.g.position.set(800, 0, 0); raiz.add(coz.g); coz.ze.g.visible = false;
    const bal = await kit.montaBalcao(); bal.g.position.set(1000, 0, 0); raiz.add(bal.g); bal.to.g.visible = false;
    const SETS = { rua: rua.g, esc: esc.g, palco, mapa: mapa.g, coz: coz.g, bal: bal.g };
    const FUNDO = { rua: 0x0b1030, esc: 0x1a1626, palco: 0x14090a, mapa: 0x1d3a6b, coz: 0x2a2420, bal: 0x1c2a24 };

    // ------------------------------------------------ elenco
    const ze = ator(ZE, 1); rua.g.add(ze.g);
    const to = ator(TO, 1); rua.g.add(to.g);
    const fila = Array.from({ length: 8 }, (_, i) => { const p = cliente(i); rua.g.add(p.g); return p; });
    const poucos = [0, 1].map((i) => { const p = cliente(i + 4); rua.g.add(p.g); return p; });
    const motos = [0, 1, 2].map((i) => {
      const m = kit.moto([0xd8452f, 0x2f9e6e, 0x3f7fd9][i], null); rua.g.add(m);
      const mb = ator({ camisa: '#2b2f3a', calca: '#22252e', capacete: ['#d8452f', '#f2b632', '#3f7fd9'][i], pele: ['#e8b48a', '#8d5a3b', '#d9a173'][i], jaqueta: true, semente: 20 + i }, 0.5);
      rua.g.add(mb.g); return { m, mb };
    });
    const zeE = ator(ZE, 1); esc.g.add(zeE.g);
    esc.papel.children[0].material.color.set(0x9a9284); esc.furosPapel.forEach((f) => { f.material.color.set(0x000000); f.position.y = 0.012; });
    // calendário que vira as folhas no "fim de mês"
    const folhaTex = (n) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320; const x = cv.getContext('2d');
      x.fillStyle = '#fffdf6'; x.fillRect(0, 0, 256, 320); x.fillStyle = '#d8452f'; x.fillRect(0, 0, 256, 74); x.fillStyle = '#fff'; x.font = '800 44px Poppins'; x.textAlign = 'center'; x.fillText('DEZ', 128, 54);
      x.fillStyle = '#231a14'; x.font = '900 150px Poppins'; x.fillText(String(n), 128, 250); x.strokeStyle = '#1d1611'; x.lineWidth = 10; x.strokeRect(5, 5, 246, 310);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const calBase = M(new THREE.PlaneGeometry(1.0, 1.25), new THREE.MeshBasicMaterial({ map: folhaTex(28), color: 0xb8b2a8 }), [-2.0, 3.2, -3.43]); esc.g.add(calBase);
    const calTex = [28, 29, 30, 31].map(folhaTex);
    const folhas = [0, 1, 2].map((i) => { const f = M(new THREE.PlaneGeometry(1.0, 1.25), new THREE.MeshBasicMaterial({ map: calTex[i], side: THREE.DoubleSide, color: 0xb8b2a8 }), [0, 0, 0]); esc.g.add(f); return f; });

    // palco das metáforas, mapa, cozinha e balcão
    const zeC = ator(ZE, 1); coz.g.add(zeC.g);
    const zeP = ator(ZE, 1); palco.add(zeP.g);
    const zeM = ator(ZE, 1); mapa.g.add(zeM.g);
    const toB = ator(TO, 1); bal.g.add(toB.g);
    const cel = kit.celularApp(); palco.add(cel);
    const lan = kit.lanche(1.25); palco.add(lan);
    const pedaco = kit.fatia(1.25, 0.75); palco.add(pedaco);
    const rotComissao = rotulo3d('comissão', { larg: 2.4, cor: '#ff6b5b' }); palco.add(rotComissao);
    const podio = new THREE.Group(); palco.add(podio);
    const pods = [0, 1, 2].map((i) => {
      const gg = new THREE.Group(); gg.position.set((i - 1) * 1.6, 0, 0); gg.scale.setScalar(0.78); podio.add(gg);
      const alt = [1.4, 1.0, 0.7][i];
      gg.add(M(RB(1.8, alt, 1.8, 0.08), mat([0xffc23a, 0xd9dde3, 0xd08a4a][i], { r: 0.35, m: 0.5, env: 1 }), [0, alt / 2, 0]));
      const l = kit.lanche(0.75); l.position.y = alt; gg.add(l);
      const pm = new THREE.Group(); pm.position.set(0, alt, -1.6); gg.add(pm);
      const ms = []; for (let k = 0; k < 14; k++) { const m = kit.moeda(); m.position.y = 0.03 + k * 0.045; m.rotation.y = rnd(k + i * 20); pm.add(m); ms.push(m); }
      return { gg, ms, l, alt };
    });
    const medalha = rotulo3d('#1 MAIS VENDIDO', { larg: 1.45, w: 1024, cor: '#ffe27a' }); podio.add(medalha);
    const balde = kit.balde(); palco.add(balde);
    balde.traverse((o) => { if (o.material?.envMapIntensity > 1) { o.material = o.material.clone(); o.material.envMapIntensity = 0.55; o.material.color.multiplyScalar(0.8); } });
    const moedasP = Array.from({ length: 60 }, () => { const m = kit.moeda(); palco.add(m); return m; });
    const caindo = Array.from({ length: 22 }, () => { const m = kit.moeda(); podio.add(m); return m; });
    const PALCO = [cel, lan, pedaco, rotComissao, podio, balde, ...moedasP];
    const soPalco = (lista) => { PALCO.forEach((o) => (o.visible = false)); lista.forEach((o) => (o.visible = true)); };
    mapa.moto.visible = false;
    const motoM = kit.moto(0xd8452f, null); mapa.g.add(motoM);
    const mbM = ator({ camisa: '#2b2f3a', calca: '#22252e', capacete: '#d8452f', pele: '#d9a173', jaqueta: true, semente: 31 }, 0.6); mapa.g.add(mbM.g);
    const moedasM = Array.from({ length: 26 }, () => { const m = kit.moeda(); mapa.g.add(m); return m; });
    const brilhos = K2.recorte(256, 256, 1.0, (x, w2, h2, k) => {   // estrelinhas desenhadas (o balde enchendo)
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + k * 2, r = 70 + 40 * Math.sin(k * 6 + i); const cx = w2 / 2 + Math.cos(a) * r, cy = h2 / 2 + Math.sin(a) * r * 0.7, sc = 0.5 + 0.5 * Math.abs(Math.sin(k * 8 + i * 1.3));
        x.save(); x.translate(cx, cy); x.scale(sc, sc); x.beginPath(); for (let j = 0; j < 8; j++) { const rr = j % 2 ? 9 : 26, aa = (j * Math.PI) / 4; x.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
        x.closePath(); x.fillStyle = '#fff3a0'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#1d1611'; x.stroke(); x.restore(); } });
    palco.add(brilhos.g);
    // mão (ou bolso) do desenho 2D no mundo, depois que o plano virou para a câmera
    const maoMundo = (p, l, ang, dobra = 0) => { const a = (ang * Math.PI) / 180; p.g.updateMatrixWorld(true);
      return p.plano.localToWorld(V(l * (118 + Math.sin(a) * 280) * K2.PX, (650 - Math.cos(a) * 280) * K2.PX, 0.02)); };
    const bolsoMundo = (p) => { p.g.updateMatrixWorld(true); return p.plano.localToWorld(V(0, 455 * K2.PX, 0.05)); };

    // ------------------------------------------------ tomadas
    const tomadas = c.tomadas; let acc = t0;
    const pal = (c.palavras || []).map(([p, x]) => ({ p: sem(p), t: t0 + x }));
    const T = tomadas.map((x, i) => { const r = { ...x, i, a: acc, b: acc + x.dur, m: x.m || {} }; acc += x.dur; return r; });
    const t1 = acc;
    // tempo (desde o início da tomada) da palavra; n = qual ocorrência dentro da tomada
    const w = (s, txt, n = 0, padrao = s.dur * 0.5) => { const alvo = sem(txt); const lista = pal.filter((x) => x.p === alvo && x.t >= s.a - 0.15 && x.t < s.b + 0.2); return lista[n] ? lista[n].t - s.a : padrao; };

    const BE = V(200, 0, 0);
    const em = (b, x, y, z) => [b.x + x, b.y + y, b.z + z];
    // moto: posição ao longo do tempo (sai parada e acelera para +x)
    const motoEm = (i, u, u0, x0, z0, z1 = z0) => { const tau = Math.max(0, u - u0); const x = x0 + 3.2 * tau * tau + 2 * tau; return { x, z: lerp(z0, z1, clamp(tau * 1.2)), tau }; };
    function poeMoto(k, x, z, tt, vel = 1) {
      const { m, mb } = motos[k]; m.visible = true; m.position.set(x, 0, z); m.rotation.y = 0; m.userData.rodas.forEach((r) => (r.rotation.z = -tt * 16 * vel));
      mb.g.position.set(x - 0.12, 0.34, z); mb.pose({ t: tt, expr: 'determinado', sentado: true, bE: [78, 0.15], bD: [78, -0.15], semPiscar: false });
    }
    const escondeMotos = () => motos.forEach(({ m, mb }) => { m.visible = false; mb.g.visible = false; });
    function poseFila(tt, olhaPorta = true) {
      fila.forEach((p, i) => {
        p.g.position.set(3.7 + i * 1.0, 0.2, -7.5 + (i % 2) * 0.3); p.g.scale.setScalar(0.94 + rnd(i) * 0.12);
        const segura = i % 3 === 0 ? 'lanche' : null;
        p.pose({ t: tt + i * 0.37, expr: i % 3 === 2 ? 'neutro' : 'feliz', olhar: olhaPorta ? [-0.8, 0] : [0, 0], pulo: Math.max(0, Math.sin(tt * 3 + i * 1.3)) * 10,
          bE: [18, 0.2], bD: segura ? [55, 0.5] : [14, -0.2], seguraD: segura, cabInc: Math.sin(tt * 1.5 + i) * 4 });
      });
    }

    const GRADE = {
      noite: { expo: 1.05, sat: 1.1, tint: [0.95, 0.98, 1.07], vin: 0.55, grao: 0.05 },
      escritorio: { expo: 1.05, sat: 1.05, tint: [1.05, 1.0, 0.93], vin: 0.6, grao: 0.05 },
      alarme: { expo: 1.1, sat: 1.15, tint: [1.28, 0.82, 0.78], vin: 0.7, grao: 0.06 },
      quente: { expo: 1.05, sat: 1.12, tint: [1.06, 1.0, 0.9], vin: 0.5, grao: 0.045 },
      neutro: { expo: 1.0, sat: 1.05, tint: [1, 1, 1], vin: 0.5, grao: 0.045 },
    };

    // cada tomada: set, cam(u, s, tt) -> pose, anima(u, tt, s), grade(u, s), dof {abert}, borrao(u, s) -> n mínimo de subquadros
    const TOM = {
      abertura: {
        set: 'rua', tinta: 0xe9ecff, luz: { ang: 0.5, comp: 0.45 }, grade: () => GRADE.noite, abert: 11,
        cam: (u, s) => { const fd = w(s, 'dobro', 0, 1.18);
          return trilho([{ t: 0, p: [1.0, 1.45, -4.3], a: [2.2, 1.75, -8.6], f: 34, r: 0.035, push: 0.07 },
            { t: fd, g: 0.42, p: [13.6, 3.3, -1.9], a: [2.8, 1.6, -8.5], f: 40, r: 0, push: 0.025, dv: [-0.3, 0, 0] }], u); },
        anima: (u, tt, s) => {
          const fd = w(s, 'dobro', 0, 1.18);
          ze.g.position.set(2.2, 0.2, -8.65);
          const kj = eo(prog(u, 0.3, 0.35));
          ze.pose({ t: tt, expr: 'orgulhoso', bE: [16, 0.15], bD: [lerp(14, 148, kj), lerp(0, 0.45, kj)], joinha: kj > 0.6, incl: -3 * kj, cabInc: 4 });
          poseFila(tt);
          escondeMotos(); const mp = motoEm(0, u, fd - 0.35, 2.6, -4.8, -3.6); if (mp.x < 30) poeMoto(0, mp.x, mp.z, tt, 1 + mp.tau);
        },
        borrao: (u, s) => { const fd = w(s, 'dobro', 0, 1.18); return u > fd && u < fd + 0.9 ? 5 : 1; },
        sons: (s) => [[s.a + w(s, 'dobro', 0, 1.18) - 0.35, 'whoosh']],
      },
      vermelho: {
        set: 'esc', luz: { ang: -0.8, comp: 0.5 }, abert: 9,
        tinta: (u, s) => (u > (s.m.verm ?? 1.98) ? 0xffb6ad : 0xfff3e2),
        grade: (u, s) => { const fv = s.m.verm ?? 1.98; if (u < fv) return GRADE.escritorio; const pul = 0.5 + 0.5 * Math.sin((u - fv) * 14);
          return { ...GRADE.alarme, expo: 1.05 + 0.12 * pul }; },
        cam: (u, s, tt) => { const ff = w(s, 'fim', 0, 0.66), fq = w(s, 'quem', 0, 1.5), fv = s.m.verm ?? 1.98, fe = w(s, 'era', 0, 2.5);
          const P = trilho([
            { t: 0, p: em(BE, 1.3, 3.4, 4.8), a: em(BE, 0, 2.3, -1.2), f: 36, push: 0.04 },
            { t: ff + 0.08, g: 0.3, p: em(BE, -0.9, 3.0, 0.2), a: em(BE, -2.0, 3.15, -3.43), f: 34, push: 0.05, r: -0.03 },
            { t: fq, g: 0.32, p: em(BE, 0.7, 2.9, 2.3), a: em(BE, 0.05, 2.25, -1.2), f: 34, push: 0.05 },
            { t: fv, g: 0.16, p: em(BE, 0.15, 3.05, 1.6), a: em(BE, 0.15, 1.75, -0.07), f: 40, push: 0.04 },
            { t: fe, g: 0.2, p: em(BE, 0.0, 2.6, 1.05), a: em(BE, 0.0, 2.5, -1.25), f: 34, push: 0.06, r: 0.04 }], u);
          return treme(P, tt, u > fv ? 0.035 * Math.max(0.25, 1 - (u - fv) * 1.2) : 0); },
        anima: (u, tt, s) => {
          const fv = s.m.verm ?? 1.98, ff = w(s, 'fim', 0, 0.66), fe = w(s, 'era', 0, 2.5);
          zeE.g.position.set(0, 0.72, -1.25);
          const chocou = u > fv, desesp = u > fe;
          const dig = Math.sin(tt * 22) * 9;
          zeE.pose({ t: tt, expr: desesp ? 'desespero' : chocou ? 'chocado' : 'pensativo', olhar: chocou ? [0, 0] : [0.1, -0.9],
            bE: desesp ? [158, 0.75] : [52, 0.45], bD: desesp ? [158, 0.75] : [58 + (chocou ? 0 : dig), 0.35],
            bonePulo: chocou ? pulo(prog(u, fv, 0.25)) * (1 - prog(u, fv + 0.4, 0.4)) * 0.7 : 0, suor: chocou ? 4 : 0, cabInc: desesp ? Math.sin(tt * 30) * 3 : 0 });
          esc.calc.userData.visor.material.map = chocou ? kit.visorVermelho : kit.visorNeutro;
          esc.luzVerm.intensity = chocou ? 45 * (0.65 + 0.35 * Math.sin(tt * 14)) : 0;
          esc.recibo.scale.y = chocou ? eo(prog(u, fv, 0.5)) : 0.001; esc.recibo.position.z = 0.9 + (chocou ? eo(prog(u, fv, 0.5)) * 0.4 : 0);
          // folhas do calendário: 28, 29 e 30 saem voando, fica o 31
          const ini = ff + 0.18;
          let dia = 0;
          folhas.forEach((f, i) => { const k = prog(u, ini + i * 0.26, 0.42); if (u > ini + i * 0.26) dia = i + 1;
            f.visible = k > 0 && k < 1; f.position.set(-2.0 + k * 1.1 + Math.sin(k * 5 + i) * 0.15, 3.2 + Math.sin(k * Math.PI) * 0.5 - k * k * 1.6, -3.42 + k * 1.6);
            f.rotation.set(-k * 1.2, k * (i % 2 ? 2.2 : -2.4), k * (i % 2 ? 1.4 : -1.1)); });
          calBase.material.map = calTex[dia];
        },
        borrao: (u, s) => (Math.abs(u - (s.m.verm ?? 1.98)) < 0.2 ? 3 : 1),
        sons: (s) => [[s.a + w(s, 'fim', 0, 0.66) - 0.15, 'whoosh'], ...[0, 1, 2].map((i) => [s.a + w(s, 'fim', 0, 0.66) + 0.18 + i * 0.26, 'flip']),
          [s.a + (s.m.verm ?? 1.98), 'impact']],
      },
      rua: {
        set: 'rua', tinta: 0xe9ecff, luz: { ang: 0.5, comp: 0.45 }, grade: () => GRADE.noite, abert: 9,
        cam: (u, s) => { const ffi = w(s, 'fila', 0, 1.68), fm = w(s, 'motoboy', 0, 2.74), fs = w(s, 'sem', 0, 3.4);
          const segue = (uu) => { const mp = motoEm(0, uu, fm - 0.25, 2.6, -4.7, -3.6); return { p: V(6.8, 1.9, 2.4), a: V(mp.x + 0.6, 1.0, mp.z), f: 38, r: 0 }; };
          return trilho([
            { t: 0, p: [9.5, 10.5, 9.5], a: [3.5, 1.4, -8], f: 44, push: 0, dv: [-0.35, -0.75, -0.7], alvoFixo: true },
            { t: ffi, g: 0.45, p: [9.8, 1.55, -4.3], a: [4.4, 1.5, -7.4], f: 36, push: 0.02, dv: [-0.55, 0, 0] },
            { t: fm + 0.05, g: 0.3, fn: segue },
            { t: fs + 0.05, g: 0.28, p: [9.0, 1.7, 1.2], a: [2.6, 1.1, -5.2], f: 36, push: 0.03 }], u); },
        anima: (u, tt, s) => {
          const fm = w(s, 'motoboy', 0, 2.74), fs = w(s, 'sem', 0, 3.4);
          ze.g.position.set(2.2, 0.2, -8.65);
          ze.pose({ t: tt, expr: 'feliz', bE: [16, 0.15], bD: [120 + Math.sin(tt * 7) * 25, 0.5], cabInc: 3 });
          poseFila(tt);
          escondeMotos();
          const m0 = motoEm(0, u, fm - 0.25, 2.6, -4.7, -3.6); if (m0.x < 40) poeMoto(0, m0.x, m0.z, tt, 1 + m0.tau);
          const m1 = motoEm(1, u, fs - 0.2, 1.2, -4.8, -2.2); if (m1.x < 40) poeMoto(1, m1.x, m1.z, tt, 1 + m1.tau);
          const m2 = motoEm(2, u, fs + 0.25, 0.2, -4.6, -3.0); if (m2.x < 40) poeMoto(2, m2.x, m2.z, tt, 1 + m2.tau);
        },
        borrao: (u, s) => { const fs = w(s, 'sem', 0, 3.4); return u > fs && u < fs + 1.0 ? 5 : 1; },
        sons: (s) => [[s.a + w(s, 'fila', 0, 1.68) - 0.3, 'whoosh'], [s.a + w(s, 'motoboy', 0, 2.74) - 0.1, 'whoosh'], [s.a + w(s, 'sem', 0, 3.4), 'whoosh'], [s.a + w(s, 'sem', 0, 3.4) + 0.45, 'whoosh']],
      },
      vizinho: {
        set: 'rua', tinta: 0xe6efff, luz: { ang: 2.6, comp: 0.45 }, grade: () => ({ ...GRADE.noite, sat: 0.95, tint: [0.92, 0.98, 1.08] }), abert: 10,
        cam: (u, s) => { const ft = w(s, 'Toninho', 0, 1.36), fme = w(s, 'metade', 0, 1.78);
          return trilho([
            { t: 0, p: [2.0, 1.75, -1.2], a: [2.4, 1.7, -6.5], f: 38, push: 0 },
            { t: 0.36, g: 0.34, p: [0.9, 1.85, 2.2], a: [-0.3, 1.8, 8.7], f: 38, push: 0.03 },
            { t: ft, g: 0.32, p: [-0.2, 2.15, 5.5], a: [-0.3, 2.0, 8.7], f: 32, push: 0.05 },
            { t: fme + 0.1, g: 0.4, p: [3.8, 3.3, 0.6], a: [-0.8, 1.2, 8.2], f: 40, push: 0.02, dv: [-0.2, 0, 0] }], u); },
        anima: (u, tt, s) => {
          const fme = w(s, 'metade', 0, 1.78);
          to.g.position.set(-0.3, 0.2, 8.75);
          to.pose({ t: tt, expr: u > fme ? 'calmo' : 'feliz', bE: [16, 0.2], bD: [150 + Math.sin(tt * 6) * 18, 0.35], cabInc: Math.sin(tt * 2) * 3 });
          poucos.forEach((p, i) => { p.g.position.set(-2.5 - i * 1.25, 0.2, 7.1 + i * 0.2); p.pose({ t: tt + i, expr: i ? 'neutro' : 'feliz', bE: [14, 0.2], bD: i ? [16, 0.2] : [60, 0.5], seguraD: i ? null : 'lanche' }); });
          escondeMotos(); const m0 = motoEm(0, u, -2.0, 2.6, -4.7, -3.6); if (m0.x < 40) poeMoto(0, m0.x, m0.z, tt, 2);
          poseFila(tt);
          ze.g.position.set(2.2, 0.2, -8.65); ze.pose({ t: tt, expr: 'feliz', bE: [16, 0.15], bD: [120, 0.5] });
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + w(s, 'Toninho', 0, 1.36) - 0.25, 'whoosh']],
      },
      duvida: {
        set: 'rua', tinta: 0xeef0ff, luz: { ang: 0.5, comp: 0.45 }, grade: () => ({ ...GRADE.noite, sat: 1.05 }), abert: 12,
        cam: (u, s) => { const fp = w(s, 'pode', 0, 0.6);
          return trilho([{ t: 0, p: [2.95, 2.0, -5.0], a: [2.2, 2.25, -8.65], f: 34, push: 0.05 },
            { t: fp, g: 0.22, p: [2.6, 2.3, -6.05], a: [2.2, 2.35, -8.65], f: 34, r: -0.05, push: 0.05 }], u); },
        anima: (u, tt, s) => {
          ze.g.position.set(2.2, 0.2, -8.65);
          ze.pose({ t: tt, expr: 'pensativo', olhar: [0.5, 0.9], bE: [16, 0.15], bD: [163 + Math.sin(tt * 20) * 5, 0.95], interroga: eo(prog(u, 0.08, 0.5)), cabInc: -6 });
          poseFila(tt, false);
          escondeMotos();
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.12, 'pop'], [s.a + w(s, 'pode', 0, 0.6) - 0.1, 'whoosh']],
      },
    };
    const BC = V(800, 0, 0), BP = V(400, 0, 0), BM = V(600, 0, 0), BB = V(1000, 0, 0);
    // nível de moedas dentro do balde (o disco acompanha a parede inclinada)
    const nivel = (y) => { const n = balde.userData.nivel, r = (0.82 + (0.23 * y) / 1.7) * 0.97; n.position.y = y; n.scale.set(r / 0.98, 1, r / 0.98); };
    // câmera de frente para a tela do tablet do Toninho: dx = deslocamento na tela, d = distância
    const tela = (dx, d) => { const c0 = V(1000 + 1.25, 2.35, 0.75), n = V(Math.sin(-0.35), 0, Math.cos(-0.35)), dir = V(Math.cos(-0.35), 0, -Math.sin(-0.35));
      const alvo = c0.clone().addScaledVector(dir, dx); const p = alvo.clone().addScaledVector(n, d); p.y += 0.12; return { p: [p.x, p.y, p.z], a: [alvo.x, alvo.y, alvo.z] }; };
    const logoFinal = (() => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 650; const x = cv.getContext('2d');
      x.fillStyle = '#1a1714'; x.fillRect(0, 0, 1024, 650); x.drawImage(logoTex.image, 512 - 200, 50, 400, 400);
      x.fillStyle = '#fff6e6'; x.font = '800 60px "Schibsted Grotesk", Poppins'; x.textAlign = 'center'; x.fillText('Sua Hamburgueria', 512, 540);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    Object.assign(TOM, {
      chapa: {
        set: 'coz', luz: { ang: 0.9, comp: 0.5 }, abert: 9,
        tinta: (u, s) => (u > w(s, 'trabalhava', 0, 1.92) - 0.1 ? 0xffe2c0 : 0xfff4e6),
        grade: (u, s) => (u > w(s, 'trabalhava', 0, 1.92) - 0.1 ? { ...GRADE.quente, sat: 1.22, tint: [1.12, 0.98, 0.84], expo: 1.08 } : GRADE.quente),
        cam: (u, s, tt) => { const fo = w(s, 'otimo', 0, 0.96), ft = w(s, 'trabalhava', 0, 1.92), fd = w(s, 'todo', 0, 2.82);
          const P = trilho([
            { t: 0, p: em(BC, 2.4, 2.7, 4.6), a: em(BC, 1.2, 2.1, 0.2), f: 36, push: 0.04, dv: [-0.25, 0, 0] },
            { t: fo, g: 0.3, p: em(BC, 0.9, 2.5, 3.6), a: em(BC, 0.2, 2.35, -0.75), f: 34, push: 0.05 },
            { t: ft, g: 0.32, p: em(BC, -0.5, 1.55, 3.0), a: em(BC, 0.0, 2.45, -0.75), f: 38, push: 0.04, dr: 0.02, r: -0.04 },
            { t: fd, g: 0.22, p: em(BC, 0.05, 2.6, 2.3), a: em(BC, 0.0, 2.45, -0.75), f: 36, push: 0.06 }], u);
          return treme(P, tt, u > ft ? 0.012 : 0); },
        anima: (u, tt, s) => {
          const fo = w(s, 'otimo', 0, 0.96), ft = w(s, 'trabalhava', 0, 1.92);
          zeC.g.position.set(0, 0.45, -0.75);
          const poder = u > ft - 0.1, vel = poder ? 26 : 12;
          if (!poder) zeC.pose({ t: tt, expr: u > fo ? 'orgulhoso' : 'feliz', bE: [16, 0.2], bD: [lerp(30, 140, eo(prog(u, 0.2, 0.4))), 0.4], seguraD: 'lanche', joinha: false, cabInc: 4 });
          else zeC.pose({ t: tt, expr: 'poder', aura: eo(prog(u, ft - 0.1, 0.3)), bE: [70 + Math.sin(tt * vel) * 30, 0.5], bD: [95 + Math.cos(tt * vel) * 35, 0.5], seguraD: 'espatula', seguraE: 'espatula', cabInc: Math.sin(tt * 13) * 3 });
          coz.carnes.forEach((cc, i) => { const fl = Math.sin(tt * (poder ? 11 : 5) + i * 1.7); cc.position.y = 1.58 + Math.max(0, fl) * (poder ? 0.6 : 0.3); cc.rotation.x = Math.max(0, fl) * Math.PI; });
          coz.pilha.forEach((l, i) => (l.visible = i < 2 + Math.floor(prog(u, 0.3, s.dur) * 6)));
          coz.vapor.forEach((v, i) => { const k = ((tt * 0.6 + rnd(i)) % 1); v.position.set(-1.4 + rnd(i + 4) * 2.8, 1.7 + k * 1.8, 0.4 + rnd(i + 9) * 0.6); v.scale.setScalar(0.6 + k * 1.4); v.material.opacity = 0.35 * (1 - k); });
          coz.comandas.forEach((cm, i) => (cm.rotation.z = Math.sin(tt * (poder ? 9 : 3) + i) * (poder ? 0.18 : 0.06)));
        },
        borrao: (u, s) => (u > w(s, 'trabalhava', 0, 1.92) ? 3 : 1),
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + w(s, 'otimo', 0, 0.96) - 0.2, 'whoosh'], [s.a + w(s, 'trabalhava', 0, 1.92) - 0.1, 'impact'], [s.a + w(s, 'todo', 0, 2.82) - 0.15, 'whoosh']],
      },
      contas: {
        set: 'esc', luz: { ang: -0.8, comp: 0.5 }, abert: 9, tinta: 0xfff1de, grade: () => GRADE.escritorio,
        cam: (u, s) => { const fp = s.m.pedido ?? 1.92, fa = w(s, 'achou', 0, 3.1), ff = w(s, 'furos', 0, 3.78);
          const furo = V(200 - 1.1 + 0.205, 1.66, 0.32);
          return trilho([
            { t: 0, p: em(BE, 1.6, 3.5, 4.4), a: em(BE, 0, 2.3, -1.0), f: 38, push: 0.03, dv: [-0.15, 0, 0] },
            { t: fp, g: 0.3, p: em(BE, 2.2, 2.65, 1.9), a: em(BE, 1.4, 1.8, 0.1), f: 36, push: 0.04 },
            { t: fa, g: 0.28, p: em(BE, 0.25, 2.85, 1.2), a: em(BE, 0.0, 2.5, -1.25), f: 34, push: 0.05 },
            { t: ff - 0.05, g: 0.24, p: [furo.x, 3.25, furo.z + 0.75], a: [furo.x, furo.y, furo.z], f: 38, push: 0.02 },
            { t: s.dur, g: 0.5, p: [furo.x, furo.y + 0.11, furo.z + 0.02], a: [furo.x, furo.y - 0.2, furo.z], f: 26, push: 0.3, ease: (x) => x * x * x }], u); },
        anima: (u, tt, s) => {
          const fp = s.m.pedido ?? 1.92, ff = s.m.furos ?? 3.38, fa = w(s, 'achou', 0, 3.1);
          zeE.g.position.set(0, 0.72, -1.25);
          zeE.pose({ t: tt, expr: u > w(s, 'tres', 0, 3.38) ? 'chocado' : 'pensativo', olhar: [-0.2, -0.8], bE: [52, 0.45], bD: [58 + Math.sin(tt * 22) * 9, 0.35], suor: u > fa ? 2 : 0 });
          esc.calc.userData.visor.material.map = kit.visorNeutro; esc.luzVerm.intensity = 0; esc.recibo.scale.y = 0.001;
          calBase.material.map = calTex[3]; folhas.forEach((f) => (f.visible = false));
          esc.tickets.forEach((tk, i) => { const k = prog(u, fp + i * 0.08, 0.25); tk.position.x = lerp(-3 + (i % 3) * 0.2, rnd(i) * 0.06, eo(k)); tk.position.y = i * 0.022 + Math.sin(k * Math.PI) * 0.4; });
          esc.furosPapel.forEach((f, i) => f.scale.setScalar(Math.max(0.001, pulo(prog(u, w(s, 'furos', 0, 3.78) - 0.3 + i * 0.16, 0.2)) * (i === 1 ? 1.15 : 1))));
        },
        borrao: () => 1,
        sons: (s) => [[s.a + (s.m.pedido ?? 1.92) - 0.15, 'whoosh'], ...Array.from({ length: 8 }, (_, i) => [s.a + (s.m.pedido ?? 1.92) + i * 0.16, 'flip']),
          [s.a + w(s, 'achou', 0, 3.1) - 0.2, 'whoosh'], ...[0, 1, 2].map((i) => [s.a + w(s, 'furos', 0, 3.78) - 0.3 + i * 0.16, 'stamp']), [s.b - 0.35, 'whoosh']],
      },
      furo_app: {
        set: 'palco', luz: { ang: 0.4, comp: 0.6 }, abert: 8, tinta: 0xfff0e0, grade: () => ({ ...GRADE.quente, vin: 0.7 }),
        cam: (u, s) => { const fa = w(s, 'aplicativo', 0, 1.56), fp = s.m.pedaco ?? 2.6, fc = w(s, 'comissao', 0, 4.46);
          return trilho([
            { t: 0, p: em(BP, 0.2, 2.9, 8.4), a: em(BP, 0.0, 2.1, 0), f: 40, push: 0.03 },
            { t: fa, g: 0.3, p: em(BP, -0.5, 2.8, 4.9), a: em(BP, -0.45, 2.7, -1.2), f: 36, push: 0.05 },
            { t: fp - 0.1, g: 0.3, p: em(BP, 1.3, 1.9, 4.4), a: em(BP, 0.7, 1.0, 0.8), f: 38, push: 0.04 },
            { t: fc, g: 0.3, p: em(BP, 0.4, 3.4, 8.2), a: em(BP, 0.0, 2.6, -0.4), f: 40, push: 0.025 }], u); },
        anima: (u, tt, s) => {
          const fp = s.m.pedaco ?? 2.6, fc = w(s, 'comissao', 0, 4.46); soPalco([cel, lan, pedaco, rotComissao]);
          cel.position.set(-0.45, 2.7, -1.2); cel.rotation.set(0, 0.25 + Math.sin(tt) * 0.04, 0);
          lan.position.set(0.75, 0.55, 0.9); lan.rotation.y = 0.8 + tt * 0.3;
          const k = eo(prog(u, fp, 0.7));
          pedaco.position.set(lerp(0.75, -0.4, k), lerp(0.55, 2.4, k) + Math.sin(k * Math.PI) * 0.6, lerp(0.9, -0.9, k)); pedaco.rotation.y = lan.rotation.y; pedaco.scale.setScalar(1.25 * (1 - k * 0.55));
          rotComissao.visible = u > fc - 0.1; const kk = pulo(prog(u, fc - 0.1, 0.3)); rotComissao.position.set(-0.4, 5.0, -0.6); rotComissao.scale.set(2.4 * kk, 2.4 * kk * 160 / 512, 1);
          zeP.g.position.set(2.2, 0, -0.5);
          const pegou = u > fp + 0.15;
          zeP.pose({ t: tt, expr: pegou ? 'desespero' : u > w(s, 'aplicativo', 0, 1.56) ? 'neutro' : 'feliz', olhar: pegou ? [-0.9, 0.2] : [-0.6, -0.4],
            bE: pegou ? [lerp(20, 110, eo(prog(u, fp + 0.15, 0.25))), 0.1] : [16, 0.2], bD: pegou ? [150, 0.7] : [16, 0.2], suor: pegou ? 3 : 0, incl: pegou ? -6 : 0 });
        },
        borrao: (u, s) => (Math.abs(u - (s.m.pedaco ?? 2.6) - 0.3) < 0.3 ? 3 : 1),
        sons: (s) => [[s.a + w(s, 'aplicativo', 0, 1.56) - 0.2, 'whoosh'], [s.a + w(s, 'aplicativo', 0, 1.56) + 0.1, 'ding'], [s.a + (s.m.pedaco ?? 2.6), 'slap'], [s.a + w(s, 'comissao', 0, 4.46) - 0.1, 'pop']],
      },
      furo_lanche: {
        set: 'palco', luz: { ang: 0.4, comp: 0.6 }, abert: 9, tinta: 0xfff0e0, grade: (u, s) => (u > (s.m.menos ?? 2.44) ? { ...GRADE.quente, sat: 0.9, tint: [0.98, 0.98, 1.04] } : GRADE.quente),
        cam: (u, s) => { const fv = w(s, 'vendia', 0, 1.14), fm = s.m.menos ?? 2.44;
          return trilho([
            { t: 0, p: em(BP, 0.2, 3.1, 6.6), a: em(BP, -0.4, 1.7, -0.4), f: 40, push: 0.03 },
            { t: fv, g: 0.3, p: em(BP, -1.1, 2.6, 4.3), a: em(BP, -1.3, 2.05, -0.4), f: 36, push: 0.04 },
            { t: fm, g: 0.26, p: em(BP, -0.2, 2.7, 3.2), a: em(BP, -1.3, 1.35, -1.3), f: 38, push: 0.04 }], u); },
        anima: (u, tt, s) => {
          const fm = s.m.menos ?? 2.44; soPalco([podio]); podio.position.set(0, 0, 0);
          pods.forEach((p, i) => { p.l.rotation.y = tt * 0.5 + i; const resta = i === 0 ? Math.round(lerp(14, 3, eo(prog(u, fm, 0.8)))) : [14, 11][i - 1] ?? 10; p.ms.forEach((mm, k) => (mm.visible = k < resta)); });
          caindo.forEach((m, i) => { const k = prog(u, fm + i * 0.035, 0.6); m.visible = k > 0 && k < 1; m.position.set(-1.6 * 0.78 + (rnd(i) - 0.5) * 0.5, 1.4 * 0.78 + 0.6 - k * k * 2.2, -1.25 + k * 0.9); m.rotation.set(tt * 7 + i, i, 0); });
          medalha.position.set(-1.25, 2.3 + Math.sin(tt * 3) * 0.04, 0.3); { const lm = lerp(1.15, 1.35, eo(prog(u, fm, s.dur - fm))); medalha.scale.set(lm, lm * 160 / 1024, 1); }
          zeP.g.position.set(1.0, 0, 1.0);
          zeP.pose({ t: tt, expr: u > fm + 0.2 ? 'triste' : 'orgulhoso', olhar: [-0.8, 0], bE: u > fm + 0.2 ? [12, 0.1] : [140, 0.4], bD: [16, 0.2], joinha: false });
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + w(s, 'vendia', 0, 1.14) - 0.2, 'whoosh'], [s.a + (s.m.menos ?? 2.44), 'flip'], [s.a + (s.m.menos ?? 2.44) + 0.15, 'cash']],
      },
      furo_entrega: {
        set: 'mapa', luz: { ang: 1.0, comp: 0.7 }, abert: 7, tinta: 0xfff2e2, grade: () => ({ ...GRADE.quente, tint: [1.08, 1.0, 0.92] }),
        cam: (u, s) => { const fb = w(s, 'bolso', 0, 4.16), fl = s.m.longe ?? 2.88;
          const segue = (uu) => { const k = clamp(uu / s.dur), p = mapa.curva.getPoint(0.05 + k * 0.9), tg = mapa.curva.getTangent(0.05 + k * 0.9);
            const alto = 6.5 + Math.max(0, uu - fl) * 2.2; return { p: V(BM.x + p.x - tg.x * 7 + 2, alto, p.z - tg.z * 7 + 2), a: V(BM.x + p.x + tg.x * 2, 0.6, p.z + tg.z * 2), f: 44, r: 0 }; };
          return trilho([{ t: 0, fn: segue }, { t: fb, g: 0.32, p: em(BM, 2.6, 2.1, 11.6), a: em(BM, 1.6, 1.6, 7.4), f: 36, push: 0.05 }], u); },
        anima: (u, tt, s) => {
          const fb = w(s, 'bolso', 0, 4.16), k = clamp(u / s.dur);
          const p = mapa.curva.getPoint(0.05 + k * 0.9), tg = mapa.curva.getTangent(0.05 + k * 0.9);
          motoM.position.set(p.x, 0.05, p.z); motoM.rotation.y = Math.atan2(-tg.z, tg.x); motoM.userData.rodas.forEach((r) => (r.rotation.z = -tt * 16));
          mbM.g.position.set(p.x, 0.4, p.z); mbM.pose({ t: tt, expr: 'determinado', sentado: true, bE: [78, 0.15], bD: [78, -0.15] });
          mapa.etiquetas.forEach((e) => { const ch = ((e.userData.u - 0.17) / 0.9) * s.dur; const kk = pulo(prog(u, ch, 0.3)); e.scale.set(3.2 * kk, (3.2 * kk * 160) / 512, 1); });
          zeM.g.position.set(1.6, 0, 7.4);
          zeM.pose({ t: tt, expr: u > fb ? 'desespero' : 'pensativo', olhar: u > fb ? [0, -0.6] : [-0.5, 0.3], bE: u > fb ? [40, 0.6] : [16, 0.2], bD: u > fb ? [40, -0.6] : [16, 0.2], suor: u > fb ? 3 : 0 });
        },
        depois: (u, tt, s) => {
          const fb = w(s, 'bolso', 0, 4.16), b = bolsoMundo(zeM).sub(BM);
          moedasM.forEach((m, i) => { const k = ((tt * 1.3 + rnd(i)) % 1); m.visible = u > fb - 0.1; const dir = (rnd(i + 7) - 0.5) * 2.4;
            m.position.set(b.x + dir * k * 1.2, b.y + k * 1.6 - k * k * 2.6, b.z + 0.3 + k * 0.6); m.rotation.set(tt * 9 + i, i, tt * 4); });
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], ...mapa.etiquetas.map((e) => [s.a + ((e.userData.u - 0.17) / 0.9) * s.dur, 'pop']), [s.a + w(s, 'bolso', 0, 4.16) - 0.25, 'whoosh'], [s.a + w(s, 'bolso', 0, 4.16), 'cash']],
      },
      balde: {
        set: 'palco', luz: { ang: 0.4, comp: 0.6 }, abert: 9, tinta: 0xfff0e0, grade: () => ({ ...GRADE.quente, vin: 0.65 }),
        cam: (u, s) => { const ff = w(s, 'furado', 0, 0.86), fe = w(s, 'enche', 0, 2.42), fv = s.m.vaza ?? 2.92;
          return trilho([
            { t: 0, p: em(BP, 2.8, 3.1, 7.6), a: em(BP, -0.5, 1.4, 0), f: 38, push: 0.03 },
            { t: ff, g: 0.3, p: em(BP, 1.3, 1.5, 4.8), a: em(BP, 0.1, 0.8, 0.4), f: 38, push: 0.05 },
            { t: fe, g: 0.3, p: em(BP, -0.2, 3.3, 4.6), a: em(BP, -1.2, 2.3, 0.2), f: 36, push: 0.04 },
            { t: fv + 0.1, g: 0.26, p: em(BP, 1.9, 2.0, 6.4), a: em(BP, -0.4, 1.2, 0), f: 40, push: 0.03 }], u); },
        anima: (u, tt, s) => {
          const fv = s.m.vaza ?? 2.92; soPalco([balde, ...moedasP]);
          balde.position.set(0, 0, 0); balde.userData.furos.forEach((f) => (f.userData.fita.visible = false)); nivel(0.35);
          zeP.g.position.set(-1.9, 0, 0.4);
          const desesp = u > fv + 0.1;
          zeP.pose({ t: tt, expr: desesp ? 'desespero' : 'determinado', olhar: desesp ? [0.7, 0.5] : [0.6, -0.2], bE: [16, 0.2], bD: [118 + Math.sin(tt * 3) * 4, 0.25], seguraD: 'jarra', suor: desesp ? 3 : 0 });
        },
        depois: (u, tt) => {
          const m0 = maoMundo(zeP, 1, 118).sub(BP); const topo = V(0, 1.75, 0);
          moedasP.forEach((mm, i) => {
            const fase = (tt * 0.9 + rnd(i)) % 1;
            if (i < 24) { mm.visible = true; mm.position.set(lerp(m0.x + 0.25, topo.x + (rnd(i + 3) - 0.5) * 0.5, fase), lerp(m0.y + 0.1, 1.5, fase) + Math.sin(fase * Math.PI) * 0.35, lerp(m0.z, topo.z, fase)); mm.rotation.set(tt * 6 + i, i, 0); }
            else { const f = balde.userData.furos[i % 3], p0 = f.position, dir = V(Math.sin(f.userData.ang), 0, Math.cos(f.userData.ang)); mm.position.set(p0.x + dir.x * fase * 1.6, Math.max(0.03, p0.y - fase * fase * 2.2), p0.z + dir.z * fase * 1.6); mm.rotation.set(tt * 8 + i, 0, i); mm.visible = u > 0.25; }
          });
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + 0.35, 'cash'], [s.a + w(s, 'furado', 0, 0.86) - 0.2, 'whoosh'], [s.a + w(s, 'enche', 0, 2.42) - 0.2, 'whoosh'], [s.a + (s.m.vaza ?? 2.92), 'cash']],
      },
      toninho: {
        set: 'bal', luz: { ang: 0.7, comp: 0.5 }, abert: 8, tinta: 0xfff6ea, grade: () => ({ ...GRADE.neutro, sat: 1.1, tint: [1.02, 1.02, 0.97] }),
        cam: (u, s) => { const fpe = w(s, 'pedido', 0, 1.8), fs = w(s, 'sem', 0, 3.44), fc = s.m.custo ?? 4.52, fx = s.m.taxa ?? 5.9;
          return trilho([
            { t: 0, p: em(BB, -1.6, 2.9, 5.6), a: em(BB, -0.5, 2.3, -0.4), f: 38, push: 0.04 },
            { t: fpe, g: 0.3, p: em(BB, 2.25, 2.6, 2.9), a: em(BB, 2.6, 1.45, 1.2), f: 34, push: 0.05 },
            { t: fs, g: 0.3, p: em(BB, -0.45, 2.75, 3.2), a: em(BB, -0.6, 2.55, -0.6), f: 34, push: 0.05 },
            { t: fc, g: 0.32, ...tela(0, 6.2), f: 40, push: 0.03 },
            { t: fx, g: 0.28, ...tela(0.42, 3.7), f: 40, push: 0.03 }], u); },
        anima: (u, tt, s) => {
          const fl = s.m.link ?? 2.34, fc = s.m.custo ?? 4.52, fx = s.m.taxa ?? 5.9, fs = w(s, 'sem', 0, 3.44);
          toB.g.position.set(-0.6, 0.4, -0.6);
          const pisca = u > fs && u < fs + 0.9;
          toB.pose({ t: tt, expr: pisca ? 'piscando' : u > fl ? 'feliz' : 'calmo', bE: [16, 0.2], bD: pisca ? [150, 0.4] : u > fc ? [100, 0.3] : [30, 0.5], joinha: pisca, olhar: u > fc ? [0.8, 0] : [0, 0] });
          const tela = bal.tab.userData.tela; tela.material.map = u > fx ? bal.TX.taxa : u > fc ? bal.TX.custo : bal.TX.pedido; bal.tab.rotation.y = -0.35;
          bal.notas.forEach((n, i) => n.scale.setScalar(Math.max(0.001, pulo(prog(u, fl + 0.2 + i * 0.12, 0.25)))));
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + w(s, 'pedido', 0, 1.8) - 0.2, 'whoosh'], [s.a + (s.m.link ?? 2.34), 'ding'], ...Array.from({ length: 10 }, (_, i) => [s.a + (s.m.link ?? 2.34) + 0.2 + i * 0.12, 'cash']).slice(0, 2),
          [s.a + w(s, 'sem', 0, 3.44) - 0.2, 'whoosh'], [s.a + (s.m.custo ?? 4.52) - 0.2, 'whoosh'], [s.a + (s.m.custo ?? 4.52), 'tick'], [s.a + (s.m.taxa ?? 5.9), 'tick']],
      },
      tapar: {
        set: 'palco', luz: { ang: 0.4, comp: 0.6 }, abert: 9, tinta: 0xfff2e4,
        grade: (u, s) => (u > (s.m.tapar ?? 2.08) + 0.9 ? { ...GRADE.quente, sat: 1.2, expo: 1.1 } : GRADE.quente),
        cam: (u, s) => { const ft = s.m.tapar ?? 2.08;
          return trilho([
            { t: 0, p: em(BP, 1.2, 2.9, 7.6), a: em(BP, -0.6, 1.5, 0), f: 38, push: 0.03 },
            { t: ft, g: 0.28, p: em(BP, 1.0, 1.5, 4.5), a: em(BP, 0.0, 0.85, 0.4), f: 38, push: 0.04 },
            { t: ft + 1.0, g: 0.32, p: em(BP, 0.6, 3.7, 7.2), a: em(BP, -0.4, 1.5, 0), f: 40, push: 0.03 }], u); },
        anima: (u, tt, s) => {
          const ft = s.m.tapar ?? 2.08; soPalco([balde, ...moedasP]); balde.position.set(0, 0, 0);
          balde.userData.furos.forEach((f, i) => { const k = prog(u, ft + i * 0.3, 0.12); f.userData.fita.visible = k > 0; f.userData.fita.scale.setScalar(Math.max(0.001, pulo(k))); });
          const cheio = prog(u, ft + 0.9, s.dur - ft - 0.9); nivel(lerp(0.35, 1.6, eo(cheio)));
          zeP.g.position.set(-1.6, 0, 0.9);
          const tapando = u > ft - 0.2 && u < ft + 1.0, feliz = u > ft + 1.0;
          zeP.pose({ t: tt, expr: feliz ? 'feliz' : tapando ? 'determinado' : 'pensativo', bE: [16, 0.2], bD: feliz ? [150, 0.4] : tapando ? [80 + Math.sin(tt * 14) * 20, 0.3] : [30, 0.3], seguraD: tapando ? 'fita' : null, joinha: feliz });
          brilhos.g.visible = feliz; brilhos.g.position.set(0, 1.6, 0.2); brilhos.desenha(tt); brilhos.vira(cam);
        },
        depois: (u, tt, s) => { const ft = s.m.tapar ?? 2.08;
          moedasP.forEach((mm, i) => { mm.visible = i < 30 && u > ft + 0.9; const fase = (tt * 1.1 + rnd(i)) % 1; mm.position.set((rnd(i) - 0.5) * 0.9, lerp(3.6, 1.45, fase), (rnd(i + 5) - 0.5) * 0.9); mm.rotation.set(tt * 5 + i, i, 0); }); },
        borrao: () => 1,
        sons: (s) => { const f = s.m.tapar ?? 2.08; return [[s.a + 0.02, 'whoosh'], [s.a + f - 0.2, 'whoosh'], ...[0, 0.3, 0.6].map((x) => [s.a + f + x, 'slap']), [s.a + f + 1.0, 'success'], [s.a + f + 1.1, 'cash']]; },
      },
      final: {
        set: 'bal', luz: { ang: 0.7, comp: 0.5 }, abert: 8, tinta: 0xfff6ea, grade: () => ({ ...GRADE.neutro, sat: 1.1 }),
        cam: (u, s) => { const fu = s.m.usava ?? 0.74;
          return trilho([
            { t: 0, p: em(BB, -0.2, 2.8, 3.6), a: em(BB, -0.55, 2.6, -0.6), f: 34, push: 0.05 },
            { t: fu + 0.15, g: 0.3, ...tela(0, 4.3), f: 40, push: 0.05 }], u); },
        anima: (u, tt, s) => {
          const fu = s.m.usava ?? 0.74;
          toB.g.position.set(-0.6, 0.4, -0.6);
          toB.pose({ t: tt, expr: u > fu ? 'piscando' : 'orgulhoso', olhar: [0.3, 0], bE: [16, 0.2], bD: u > fu ? [95, 0.3] : [30, 0.5] });
          bal.tab.userData.tela.material.map = logoFinal; bal.tab.rotation.y = -0.35;
          bal.notas.forEach((n) => n.scale.setScalar(1));
        },
        borrao: () => 1,
        sons: (s) => [[s.a + 0.02, 'whoosh'], [s.a + (s.m.usava ?? 0.74), 'pop'], [s.a + (s.m.usava ?? 0.74) + 0.1, 'whoosh']],
      },
    });
    // tomadas ainda sem versão 2D usam um plano geral do set (provisório)
    const PROVISORIO = { chapa: 'coz', contas: 'esc', furo_app: 'palco', furo_lanche: 'palco', furo_entrega: 'mapa', balde: 'palco', toninho: 'bal', tapar: 'palco', final: 'bal' };
    const BASES = { rua: V(0, 0, 0), esc: V(200, 0, 0), palco: V(400, 0, 0), mapa: V(600, 0, 0), coz: V(800, 0, 0), bal: V(1000, 0, 0) };
    for (const [nome, set] of Object.entries(PROVISORIO)) if (!TOM[nome]) TOM[nome] = {
      set, grade: () => GRADE.neutro, abert: 6,
      cam: (u) => { const b = BASES[set]; return trilho([{ t: 0, p: [b.x + 0.5, 3, 7], a: [b.x, 1.8, 0], f: 40, push: 0.03 }], u); },
      anima: () => {}, borrao: () => 1, sons: () => [],
    };

    for (const s of T) for (const [t, tipo] of TOM[s.cena].sons?.(s) ?? []) cue(t, tipo);

    // ------------------------------------------------ desenho de um quadro
    function prepara(s, u, tt) {
      const def = TOM[s.cena];
      for (const [k, g] of Object.entries(SETS)) g.visible = k === def.set;
      ELENCO.forEach((p) => (p.g.visible = false));
      ATIVOS.length = 0;
      TINTA = typeof def.tinta === 'function' ? def.tinta(u, s) : def.tinta ?? 0xffffff;
      LUZ = def.luz ?? { ang: 0.6, comp: 0.5 };
      def.anima(u, tt, s);
      cena.background = new THREE.Color(FUNDO[def.set]);
    }
    function poeCamera(s, u, tt) {
      const P = TOM[s.cena].cam(u, s, tt); poeCam(P);
      ATIVOS.forEach((p) => p.vira(cam, LUZ));
      TOM[s.cena].depois?.(u, tt, s);
      return P;
    }
    function renderTomada(renderer, s, tt, alvo) {
      const def = TOM[s.cena], u = tt - s.a;
      const P1 = def.cam(u, s, tt), P0 = def.cam(u - 1 / 30, s, tt - 1 / 30);
      const mov = movimento(P0, P1);
      let n = Math.max(def.borrao?.(u, s) ?? 1, mov < 4 ? 1 : Math.min(8, 1 + Math.ceil((mov * OBT) / 3.5)));
      DESENHAR = true; prepara(s, u, tt); const P = poeCamera(s, u, tt);
      renderer.setRenderTarget(rtCena); renderer.clear(); renderer.render(cena, cam);
      if (n > 1) {
        pAcum.material.uniforms.t.value = rtCena.texture; pAcum.material.uniforms.op.value = 1; renderer.setRenderTarget(rtAcc); pAcum.render(renderer);
        DESENHAR = false;
        for (let i = 1; i < n; i++) {
          const o = (n === 2 ? -0.5 : (i - 1) / (n - 2) - 0.5) * OBT / 30;
          prepara(s, u + o, tt + o); poeCamera(s, u + o, tt + o);
          renderer.setRenderTarget(rtSub); renderer.clear(); renderer.render(cena, cam);
          pAcum.material.uniforms.t.value = rtSub.texture; pAcum.material.uniforms.op.value = 1 / (i + 1); renderer.setRenderTarget(rtAcc); pAcum.render(renderer);
        }
        DESENHAR = true;
      }
      const U = pDof.material.uniforms;
      U.tCor.value = n > 1 ? rtAcc.texture : rtCena.texture; U.tProf.value = rtCena.depthTexture;
      U.foco.value = def.foco?.(u, s) ?? P.p.distanceTo(P.a); U.abert.value = def.abert ?? 8; U.perto.value = cam.near; U.longe.value = cam.far;
      renderer.setRenderTarget(alvo); pDof.render(renderer);
      return def.grade(u, s);
    }
    const mistura = (A, B, k) => ({ expo: lerp(A.expo, B.expo, k), sat: lerp(A.sat, B.sat, k), vin: lerp(A.vin, B.vin, k), grao: lerp(A.grao, B.grao, k), tint: A.tint.map((x, i) => lerp(x, B.tint[i], k)) });

    function render(renderer, tt) {
      const s = T.find((x) => tt >= x.a && tt < x.b) || T[T.length - 1];
      const u = tt - s.a;
      const ant = u < DISS && s.i > 0 ? T[s.i - 1] : null;
      const autoClear = renderer.autoClear; renderer.autoClear = false;
      renderer.setClearColor(0x000000, 1);
      let G;
      if (ant) {
        const k = clamp(u / DISS); const kk = k * k * (3 - 2 * k);
        const gA = renderTomada(renderer, ant, tt, rtA), gB = renderTomada(renderer, s, tt, rtB);
        pMix.material.uniforms.tA.value = rtA.texture; pMix.material.uniforms.tB.value = rtB.texture; pMix.material.uniforms.k.value = kk;
        renderer.setRenderTarget(rtMix); pMix.render(renderer); G = mistura(gA, gB, kk);
      } else G = renderTomada(renderer, s, tt, rtMix);
      bloom.render(renderer, null, rtMix, 0, false);
      const U = pGrade.material.uniforms;
      U.t.value = rtMix.texture; U.expo.value = G.expo; U.sat.value = G.sat; U.vin.value = G.vin; U.grao.value = G.grao; U.tint.value.set(...G.tint); U.tempo.value = tt;
      U.fade.value = 1 - eo(prog(tt, t1 - 0.25, 0.25)) * 0.0;
      renderer.setRenderTarget(null); renderer.getSize(tamanho); renderer.setViewport(0, 0, tamanho.x, tamanho.y); pGrade.render(renderer);
      renderer.autoClear = autoClear;
    }

    ESC3D.push({ t0, t1, raiz, update: () => {}, render });
    return t1 - t0;
  };
}
