// ICSim V2 · descapotable 3D (Three.js) con los colores de la Universidad de Cuenca.
// Ejes: +X hacia delante, +Y arriba, +Z lado derecho. Puertas: 0 del. izq., 1 del. der., 2 tras. izq., 3 tras. der.
// La capota de lona se pliega en «Z» detrás de los asientos según la trama 0x2C0 (0-100 %).
import * as THREE from '../vendor/three.module.min.js';

const ORO = 0xFFCC00, AMBAR = 0xFFB300;
const W = 1.74;                                   // ancho de la carrocería

// perfil 2D con curvas → sólido extruido a lo ancho
function perfil(cmds, ancho, mat, bisel = .1) {
  const s = new THREE.Shape();
  cmds.forEach(([op, ...a]) => s[op](...a));
  const g = new THREE.ExtrudeGeometry(s, { depth: ancho, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 8, curveSegments: 24 });
  g.translate(0, 0, -ancho / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

function brillo() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,200,60,1)'); r.addColorStop(.35, 'rgba(255,170,0,.55)'); r.addColorStop(1, 'rgba(255,150,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function texturaLona() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#20262f'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .035})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  // luneta trasera en el primer tramo (v de 0 a 0,25)
  g.fillStyle = '#0d1b2c'; g.beginPath(); g.roundRect(120, 448, 272, 52, 10); g.fill();
  const lg = g.createLinearGradient(0, 448, 0, 500); lg.addColorStop(0, 'rgba(160,200,255,.35)'); lg.addColorStop(1, 'rgba(160,200,255,0)');
  g.fillStyle = lg; g.beginPath(); g.roundRect(120, 448, 272, 52, 10); g.fill();
  // costuras entre arcos
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3;
  [128, 256, 384].forEach(y => { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; return t;
}

function asiento(mat, x, z) {
  const g = new THREE.Group();
  const cojin = new THREE.Mesh(new THREE.BoxGeometry(.5, .12, .5), mat); cojin.position.y = .02; g.add(cojin);
  const resp = new THREE.Mesh(new THREE.BoxGeometry(.13, .5, .48), mat); resp.position.set(-.24, .28, 0); resp.rotation.z = .18; g.add(resp);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(.1, .14, .26), mat); cab.position.set(-.3, .6, 0); cab.rotation.z = .18; g.add(cab);
  g.position.set(x, .98, z);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function crearCoche(logoImg) {
  const coche = new THREE.Group();
  const pintura = new THREE.MeshPhysicalMaterial({ color: 0x0B3D7A, metalness: .65, roughness: .26, clearcoat: 1, clearcoatRoughness: .06 });
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0x9cc4ea, metalness: .1, roughness: .04, transparent: true, opacity: .32, clearcoat: 1 });
  const negro = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: .8 });
  const cromo = new THREE.MeshStandardMaterial({ color: 0xd9dee5, metalness: .95, roughness: .2 });
  const oro = new THREE.MeshStandardMaterial({ color: ORO, metalness: .6, roughness: .3, emissive: 0x332600 });
  const cuero = new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: .55, metalness: .05 });   // rojo UCuenca
  const interior = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: .9 });

  // ---- carrocería: capó largo, cintura baja y zaga corta ----
  coche.add(perfil([
    ['moveTo', -2.12, .34], ['lineTo', 2.02, .34],
    ['quadraticCurveTo', 2.3, .36, 2.28, .58], ['quadraticCurveTo', 2.25, .78, 1.92, .81],
    ['lineTo', .96, .92], ['lineTo', -1.62, .94],
    ['quadraticCurveTo', -2.22, .95, -2.27, .7], ['quadraticCurveTo', -2.29, .4, -2.12, .34],
  ], W - .24, pintura, .12));
  // habitáculo abierto: piso, salpicadero, volante, asientos y arcos antivuelco
  const piso = new THREE.Mesh(new THREE.BoxGeometry(2.45, .03, W - .38), interior); piso.position.set(-.33, .955, 0); coche.add(piso);
  const salp = new THREE.Mesh(new THREE.BoxGeometry(.32, .14, W - .4), interior); salp.position.set(.78, 1.02, 0); coche.add(salp);
  const vol = new THREE.Mesh(new THREE.TorusGeometry(.17, .025, 10, 32), interior); vol.position.set(.52, 1.12, -.38); vol.rotation.set(0, Math.PI / 2, .5); coche.add(vol);
  [[.08, -.38], [.08, .38], [-.88, -.38], [-.88, .38]].forEach(([x, z]) => coche.add(asiento(cuero, x, z)));
  [-.38, .38].forEach(z => {
    const arco = new THREE.Mesh(new THREE.TorusGeometry(.17, .03, 10, 24, Math.PI), cromo);
    arco.position.set(-1.28, 1.02, z); arco.rotation.y = Math.PI / 2; arco.castShadow = true; coche.add(arco);
  });
  // parabrisas con marco
  const pb0 = new THREE.Vector2(.97, .93), pb1 = new THREE.Vector2(.44, 1.33);
  const dl = pb1.clone().sub(pb0), Lpb = dl.length(), apb = Math.atan2(dl.y, dl.x);
  const cristal = new THREE.Mesh(new THREE.BoxGeometry(Lpb, .015, W - .4), vidrio);
  cristal.position.set((pb0.x + pb1.x) / 2, (pb0.y + pb1.y) / 2, 0); cristal.rotation.z = apb; coche.add(cristal);
  [-(W / 2 - .22), W / 2 - .22].forEach(z => {
    const pilar = new THREE.Mesh(new THREE.BoxGeometry(Lpb, .045, .045), pintura);
    pilar.position.set((pb0.x + pb1.x) / 2, (pb0.y + pb1.y) / 2, z); pilar.rotation.z = apb; coche.add(pilar);
  });
  const travesano = new THREE.Mesh(new THREE.BoxGeometry(.07, .05, W - .38), pintura); travesano.position.set(pb1.x, pb1.y, 0); coche.add(travesano);
  // franja dorada lateral
  [-1, 1].forEach(sz => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(4.2, .03, .01), oro); f.position.set(0, .7, sz * (W / 2 + .03)); coche.add(f);
  });
  // logotipo en el capó
  if (logoImg) {
    const t = new THREE.Texture(logoImg); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8;
    const asp = logoImg.width / logoImg.height, ancho = .95;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ancho, ancho / asp), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    p.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); p.rotateX(-.1);
    p.position.set(1.48, .91, 0); coche.add(p);
  }
  // faros (trama 0x1A6: encendidos/apagados), pilotos, parrilla y parachoques
  const faros = [], haces = [], focos = [];
  const tHaz = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, 'rgba(255,248,220,.55)'); lg.addColorStop(1, 'rgba(255,248,220,0)');
    g.fillStyle = lg; g.fillRect(0, 0, 64, 256); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  [-1, 1].forEach(sz => {
    const faro = new THREE.Mesh(new THREE.BoxGeometry(.08, .1, .36), new THREE.MeshStandardMaterial({ color: 0xb9c3cf, emissive: 0xfff6dc, emissiveIntensity: .05, metalness: .3, roughness: .2 }));
    faro.position.set(2.24, .7, sz * .56); faro.rotation.y = sz * -.15; coche.add(faro); faros.push(faro);
    const haz = new THREE.Mesh(new THREE.ConeGeometry(.75, 3.2, 32, 1, true), new THREE.MeshBasicMaterial({ map: tHaz, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    haz.rotation.z = Math.PI / 2; haz.position.set(2.24 + 1.6, .62, sz * .62); coche.add(haz); haces.push(haz);
    const foco = new THREE.SpotLight(0xfff3d6, 0, 9, .5, .45, 1.2); foco.position.set(2.3, .7, sz * .56);
    foco.target.position.set(6, 0, sz * .9); coche.add(foco); coche.add(foco.target); focos.push(foco);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(.06, .08, .42), new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xA51008, emissiveIntensity: .9 }));
    pil.position.set(-2.3, .76, sz * .52); coche.add(pil);
  });
  const parrilla = new THREE.Mesh(new THREE.BoxGeometry(.05, .14, .8), new THREE.MeshStandardMaterial({ color: 0x0a0f16, metalness: .6, roughness: .4 }));
  parrilla.position.set(2.31, .55, 0); coche.add(parrilla);
  const barra = new THREE.Mesh(new THREE.BoxGeometry(.055, .025, .8), oro); barra.position.set(2.33, .55, 0); coche.add(barra);
  [-1, 1].forEach(sz => { const fa = new THREE.Mesh(new THREE.BoxGeometry(2.9, .09, .05), negro); fa.position.set(0, .37, sz * (W / 2 - .01)); coche.add(fa); });
  const difusor = new THREE.Mesh(new THREE.BoxGeometry(.1, .12, W - .3), negro); difusor.position.set(-2.3, .42, 0); coche.add(difusor);

  // ---- ruedas ----
  const ruedas = [], pivotes = [];
  const llanta = new THREE.CylinderGeometry(.37, .37, .27, 40), aro = new THREE.CylinderGeometry(.24, .24, .28, 28);
  [[1.36, 1], [1.36, -1], [-1.4, 1], [-1.4, -1]].forEach(([x, sz]) => {
    const r = new THREE.Group();
    const n = new THREE.Mesh(llanta, negro); n.rotation.x = Math.PI / 2; n.castShadow = true; r.add(n);
    const a = new THREE.Mesh(aro, cromo); a.rotation.x = Math.PI / 2; r.add(a);
    for (let i = 0; i < 5; i++) {
      const rad = new THREE.Mesh(new THREE.BoxGeometry(.05, .42, .02), oro); rad.position.z = sz * .145; rad.rotation.z = i * Math.PI * 2 / 5; r.add(rad);
    }
    const pv = new THREE.Group(); pv.position.set(x, .37, sz * (W / 2 - .03)); pv.add(r); coche.add(pv); ruedas.push(r);
    if (x > 0) pivotes.push(pv);                   // ruedas delanteras: giran con el volante (trama 0x0A0)
  });

  // ---- puertas (bisagra en el borde delantero) con ventanillas que bajan al abrir la capota ----
  const puertas = [], ventanillas = [];
  [[.92, 1.0, -1], [.92, 1.0, 1], [-.08, .92, -1], [-.08, .92, 1]].forEach(([xb, L, sz], i) => {
    const g = new THREE.Group(); g.position.set(xb, 0, sz * (W / 2 - .0));
    const pp = pintura.clone(); pp.emissive = new THREE.Color(ORO); pp.emissiveIntensity = 0;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(L - .04, .54, .05), pp); panel.position.set(-L / 2, .67, 0); panel.castShadow = true; g.add(panel);
    const vs = new THREE.Shape();
    const pts = i < 2 ? [[-.05, 0], [-.45, .37], [-L + .04, .38], [-L + .04, 0]] : [[-.02, 0], [-.02, .36], [-L + .5, .34], [-L + .04, 0]];
    vs.moveTo(...pts[0]); pts.slice(1).forEach(p => vs.lineTo(...p)); vs.closePath();
    const v = new THREE.Mesh(new THREE.ExtrudeGeometry(vs, { depth: .015, bevelEnabled: false }), vidrio);
    v.position.set(0, .95, -.008); g.add(v); ventanillas.push(v);
    const man = new THREE.Mesh(new THREE.BoxGeometry(.16, .03, .03), cromo); man.position.set(-L + .25, .84, sz * .03); g.add(man);
    const borde = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L - .02, .56, .06)), new THREE.LineBasicMaterial({ color: ORO, transparent: true, opacity: 0 }));
    borde.position.set(-L / 2, .67, 0); g.add(borde);
    coche.add(g); puertas.push({ g, sz, borde, pp, abierta: 0, objetivo: 0 });
  });

  // ---- capota de lona: 5 arcos que giran alrededor de un pivote tras los asientos ----
  const P0 = new THREE.Vector2(-1.52, .95);
  const cerrados = [[-1.52, .95], [-1.08, 1.31], [-.56, 1.35], [-.06, 1.35], [.43, 1.34]];
  const polar = cerrados.map(([x, y]) => ({ r: Math.hypot(x - P0.x, y - P0.y), a: Math.atan2(y - P0.y, x - P0.x) }));
  const abiertos = polar.map((p, i) => ({ r: i === 0 ? 0 : .5 - i * .035, a: (172 - i * 5) * Math.PI / 180 }));
  const ancho = W - .32, NB = cerrados.length, NZ = 5;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(NB * NZ * 3), uv = new Float32Array(NB * NZ * 2), idx = [];
  for (let b = 0; b < NB; b++) for (let k = 0; k < NZ; k++) {
    uv[(b * NZ + k) * 2] = k / (NZ - 1); uv[(b * NZ + k) * 2 + 1] = 1 - b / (NB - 1);
    if (b < NB - 1 && k < NZ - 1) { const a = b * NZ + k; idx.push(a, a + NZ, a + 1, a + 1, a + NZ, a + NZ + 1); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const lona = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texturaLona(), roughness: .95, side: THREE.DoubleSide }));
  lona.castShadow = true; coche.add(lona);
  // laterales de lona (cuarto trasero) y arcos metálicos visibles al plegar
  const arcos = cerrados.slice(1).map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(.035, .035, ancho + .02), cromo); coche.add(m); return m; });
  const lat = [-1, 1].map(sz => {
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const m = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: 0x20262f, roughness: .95, side: THREE.DoubleSide })); m.userData.sz = sz; coche.add(m); return m;
  });
  const capota = { t: 0, objetivo: 0 };
  const vent = { t: [0, 0], obj: [0, 0] };          // ventanas delanteras (trama 0x3A2)
  function actualizarCapota(t) {
    const e = t * t * (3 - 2 * t);                // suavizado
    const pts = polar.map((p, i) => {
      const r = p.r + (abiertos[i].r - p.r) * e, a = p.a + (abiertos[i].a - p.a) * e;
      return [P0.x + r * Math.cos(a), P0.y + r * Math.sin(a)];
    });
    for (let b = 0; b < NB; b++) for (let k = 0; k < NZ; k++) {
      const z = (k / (NZ - 1) - .5) * ancho, curva = (1 - (2 * k / (NZ - 1) - 1) ** 2) * .045 * (1 - e) * (b > 0 ? 1 : 0);
      const o = (b * NZ + k) * 3; pos[o] = pts[b][0]; pos[o + 1] = pts[b][1] + curva; pos[o + 2] = z;
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    arcos.forEach((m, i) => { m.position.set(pts[i + 1][0], pts[i + 1][1], 0); });
    lat.forEach(m => {
      const a = m.geometry.attributes.position.array, z = m.userData.sz * ancho / 2;
      a.set([pts[0][0], pts[0][1], z, pts[1][0], pts[1][1], z, pts[1][0], P0.y, z]);
      m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
    });
    ventanillas.slice(2).forEach(v => { v.position.y = .95 - .4 * e; v.visible = e < .97; });   // las traseras bajan con la capota
  }
  actualizarCapota(0);

  // ---- direccionales: delanteras, traseras y repetidores laterales ----
  const tGlow = brillo();
  const dir = { izq: [], der: [] };
  const matOff = () => new THREE.MeshStandardMaterial({ color: 0x5c3d00, emissive: 0x000000, roughness: .4 });
  [[2.2, .66, .76], [-2.29, .66, .72], [1.7, .7, W / 2 + .02]].forEach(([x, y, z]) => {
    [-1, 1].forEach(sz => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(.08, .07, .14), matOff()); m.position.set(x, y, sz * z); coche.add(m);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      s.scale.set(.9, .9, .9); s.position.copy(m.position); coche.add(s);
      (sz < 0 ? dir.izq : dir.der).push({ m, s });
    });
  });
  // espejos
  [-1, 1].forEach(sz => { const e = new THREE.Mesh(new THREE.BoxGeometry(.16, .09, .14), pintura); e.position.set(.9, 1.02, sz * (W / 2 + .06)); coche.add(e); });

  coche.userData = {
    puertas, ruedas,
    fijarPuertas(bloq) { bloq.forEach((b, i) => { puertas[i].objetivo = b ? 0 : 1; }); },
    fijarVolante(grados) {                         // relación de dirección 15:1 (±540° → ±36°)
      const a = Math.max(-36, Math.min(36, grados / 15)) * Math.PI / 180;
      pivotes.forEach(p => { p.userData.obj = a; });
    },
    fijarCapota(pct) { capota.objetivo = Math.max(0, Math.min(1, pct / 100)); },
    fijarVentanas(v) { v.forEach((p, i) => { vent.obj[i] = Math.max(0, Math.min(1, p / 100)); }); },
    fijarLuces(on) {
      faros.forEach(f => { f.material.emissiveIntensity = on ? 3.2 : .05; });
      haces.forEach(h => { h.material.opacity = on ? .55 : 0; });
      focos.forEach(f => { f.intensity = on ? 40 : 0; });
    },
    fijarDireccionales(izq, der) {
      [['izq', izq], ['der', der]].forEach(([k, on]) => dir[k].forEach(({ m, s }) => {
        m.material.emissive.setHex(on ? AMBAR : 0x000000); m.material.emissiveIntensity = on ? 2.2 : 0; s.material.opacity = on ? 1 : 0;
      }));
    },
    animar(dt, mph) {
      puertas.forEach(p => {
        p.abierta += (p.objetivo - p.abierta) * Math.min(1, dt * 6);
        p.g.rotation.y = p.sz * p.abierta * 0.95;
        p.borde.material.opacity = p.abierta; p.pp.emissiveIntensity = p.abierta * .22;
      });
      if (Math.abs(capota.objetivo - capota.t) > 1e-4) {
        capota.t += Math.sign(capota.objetivo - capota.t) * Math.min(Math.abs(capota.objetivo - capota.t), dt * .6);
        actualizarCapota(capota.t);
      }
      vent.t.forEach((v, i) => {
        vent.t[i] += Math.sign(vent.obj[i] - v) * Math.min(Math.abs(vent.obj[i] - v), dt * 1.0);
        ventanillas[i].position.y = .95 - .4 * vent.t[i]; ventanillas[i].visible = vent.t[i] < .97;
      });
      pivotes.forEach(p => { const o = p.userData.obj || 0; p.rotation.y += (o - p.rotation.y) * Math.min(1, dt * 10); });
      const w = (mph * 0.44704) / .37 * 0.35;     // rad/s (velocidad visual reducida)
      ruedas.forEach(r => { r.rotation.z -= w * dt; });
    },
  };
  return coche;
}

export function crearSuelo() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(512, 512, 40, 512, 512, 512);
  r.addColorStop(0, 'rgba(30,80,140,.95)'); r.addColorStop(.55, 'rgba(10,45,90,.6)'); r.addColorStop(1, 'rgba(0,21,46,0)');
  g.fillStyle = r; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(255,204,0,.22)'; g.lineWidth = 3;
  [220, 330, 440].forEach(rr => { g.beginPath(); g.arc(512, 512, rr, 0, Math.PI * 2); g.stroke(); });
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2;
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; g.beginPath(); g.moveTo(512 + Math.cos(a) * 120, 512 + Math.sin(a) * 120); g.lineTo(512 + Math.cos(a) * 470, 512 + Math.sin(a) * 470); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(7, 96), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .9 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  return m;
}

export function entorno(render, escena) {
  // reflejos: pequeña escena de estudio convertida en mapa de entorno (PMREM), sin archivos externos
  const est = new THREE.Scene();
  est.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0a2346, side: THREE.BackSide })));
  [[0, 12, 0, 18, 6, 0xffffff, 2.5], [14, 4, 0, 6, 10, 0xcfe0ff, 1.6], [-14, 4, 4, 6, 10, 0xFFCC00, .9], [0, 3, -14, 14, 4, 0x9fc3ff, 1.2]].forEach(([x, y, z, w, h, c, k]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); est.add(p);
  });
  const pm = new THREE.PMREMGenerator(render);
  escena.environment = pm.fromScene(est, .04).texture;
}

export function luces(escena) {
  escena.add(new THREE.HemisphereLight(0xcfe3ff, 0x0b1830, 1.25));
  const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(5, 8, 4); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  escena.add(d);
  const r = new THREE.DirectionalLight(0xFFCC00, .55); r.position.set(-6, 3, -5); escena.add(r);
}
