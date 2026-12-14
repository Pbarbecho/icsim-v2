// ICSim V2 · vehículo 3D (Three.js) con los colores de la Universidad de Cuenca.
// Ejes: +X hacia delante, +Y arriba, +Z lado derecho. Puertas: 0 del. izq., 1 del. der., 2 tras. izq., 3 tras. der.
import * as THREE from '../vendor/three.module.min.js';

const AZUL = 0x002856, ORO = 0xFFCC00, AMBAR = 0xFFB300;

function extruir(puntos, ancho, mat, bisel = 0.1) {
  const s = new THREE.Shape(); s.moveTo(...puntos[0]); puntos.slice(1).forEach(p => s.lineTo(...p)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: ancho, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 6, curveSegments: 12 });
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

export function crearCoche(logoImg) {
  const coche = new THREE.Group();
  const pintura = new THREE.MeshPhysicalMaterial({ color: 0x0B3D7A, metalness: .65, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 });
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0x1a3550, metalness: .1, roughness: .05, transparent: true, opacity: .78, clearcoat: 1 });
  const negro = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: .8 });
  const cromo = new THREE.MeshStandardMaterial({ color: 0xd9dee5, metalness: .9, roughness: .25 });
  const oro = new THREE.MeshStandardMaterial({ color: ORO, metalness: .6, roughness: .3, emissive: 0x332600 });

  // carrocería (perfil lateral extruido a lo ancho)
  const W = 1.72;
  coche.add(extruir([[-2.12, .36], [2.08, .36], [2.18, .56], [2.1, .8], [.95, .96], [-1.72, .98], [-2.12, .9], [-2.2, .58]], W - .22, pintura, .12));
  // habitáculo de vidrio y techo
  const cab = extruir([[.92, .98], [.22, 1.44], [-1.02, 1.47], [-1.78, 1.0]], W - .32, vidrio, .03);
  coche.add(cab);
  const techo = extruir([[.2, 1.43], [-1.0, 1.46], [-1.05, 1.5], [.15, 1.47]], W - .36, pintura, .03);
  coche.add(techo);
  // franja dorada lateral
  [-1, 1].forEach(sz => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(4.1, .035, .01), oro); f.position.set(0, .72, sz * (W / 2 + .045)); coche.add(f);
  });
  // logotipo en el capó
  if (logoImg) {
    const t = new THREE.Texture(logoImg); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8;
    const asp = logoImg.width / logoImg.height, ancho = 1.0;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ancho, ancho / asp), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    p.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); p.rotateX(-0.12);
    p.position.set(1.55, .935, 0); coche.add(p);
  }
  // faros, pilotos y parachoques
  [-1, 1].forEach(sz => {
    const faro = new THREE.Mesh(new THREE.BoxGeometry(.06, .12, .34), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfefff, emissiveIntensity: .9 }));
    faro.position.set(2.24, .72, sz * .58); coche.add(faro);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(.06, .1, .36), new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xA51008, emissiveIntensity: .8 }));
    pil.position.set(-2.3, .8, sz * .56); coche.add(pil);
  });
  const par = new THREE.Mesh(new THREE.BoxGeometry(.14, .16, W - .1), negro); par.position.set(2.25, .42, 0); coche.add(par);
  const parrilla = new THREE.Mesh(new THREE.BoxGeometry(.05, .16, .74), new THREE.MeshStandardMaterial({ color: 0x0a0f16, metalness: .6, roughness: .4 }));
  parrilla.position.set(2.29, .66, 0); coche.add(parrilla);
  const barra = new THREE.Mesh(new THREE.BoxGeometry(.055, .03, .74), oro); barra.position.set(2.3, .66, 0); coche.add(barra);
  [-1, 1].forEach(sz => { const fa = new THREE.Mesh(new THREE.BoxGeometry(3.0, .1, .06), negro); fa.position.set(0, .38, sz * (W / 2 + .0)); coche.add(fa); });
  const par2 = par.clone(); par2.position.x = -2.32; coche.add(par2);

  // ruedas
  const ruedas = [];
  const llanta = new THREE.CylinderGeometry(.36, .36, .26, 36), aro = new THREE.CylinderGeometry(.23, .23, .27, 24);
  [[1.38, 1], [1.38, -1], [-1.42, 1], [-1.42, -1]].forEach(([x, sz]) => {
    const r = new THREE.Group();
    const n = new THREE.Mesh(llanta, negro); n.rotation.x = Math.PI / 2; n.castShadow = true; r.add(n);
    const a = new THREE.Mesh(aro, cromo); a.rotation.x = Math.PI / 2; r.add(a);
    for (let i = 0; i < 5; i++) {
      const rad = new THREE.Mesh(new THREE.BoxGeometry(.05, .4, .02), oro); rad.position.z = sz * .14; rad.rotation.z = i * Math.PI * 2 / 5; r.add(rad);
    }
    r.position.set(x, .36, sz * (W / 2 - .02)); coche.add(r); ruedas.push(r);
  });

  // puertas: grupo con bisagra en el borde delantero
  const puertas = [];
  const def = [[.92, 1.0, -1], [.92, 1.0, 1], [-.08, .98, -1], [-.08, .98, 1]];   // x bisagra, largo, lado
  def.forEach(([xb, L, sz], i) => {
    const g = new THREE.Group(); g.position.set(xb, 0, sz * (W / 2 + .02));
    const pp = pintura.clone(); pp.emissive = new THREE.Color(ORO); pp.emissiveIntensity = 0;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(L - .04, .56, .05), pp);
    panel.position.set(-L / 2, .68, 0); panel.castShadow = true; g.add(panel);
    const ven = new THREE.Shape();
    const top = i < 2 ? [[-.02, 0], [-.68, .43], [-L + .04, .43], [-L + .04, 0]] : [[-.02, 0], [-.02, .45], [-L + .2, .45], [-L + .02, 0]];
    ven.moveTo(...top[0]); top.slice(1).forEach(p => ven.lineTo(...p)); ven.closePath();
    const vg = new THREE.Mesh(new THREE.ExtrudeGeometry(ven, { depth: .02, bevelEnabled: false }), vidrio);
    vg.position.set(0, .97, -.01); g.add(vg);
    const man = new THREE.Mesh(new THREE.BoxGeometry(.16, .03, .03), cromo); man.position.set(-L + .25, .86, sz * .03); g.add(man);
    // contorno dorado que aparece al desbloquear
    const borde = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L - .02, .58, .06)), new THREE.LineBasicMaterial({ color: ORO, transparent: true, opacity: 0 }));
    borde.position.set(-L / 2, .68, 0); g.add(borde);
    coche.add(g); puertas.push({ g, sz, borde, pp, abierta: 0, objetivo: 0 });
  });

  // direccionales: delanteras, traseras y repetidores en los espejos
  const tGlow = brillo();
  const dir = { izq: [], der: [] };
  const matOff = () => new THREE.MeshStandardMaterial({ color: 0x5c3d00, emissive: 0x000000, roughness: .4 });
  [[2.22, .66, .74], [-2.28, .66, .74], [.98, 1.0, .98]].forEach(([x, y, z]) => {
    [-1, 1].forEach(sz => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .14), matOff()); m.position.set(x, y, sz * z); coche.add(m);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tGlow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      s.scale.set(.9, .9, .9); s.position.copy(m.position); coche.add(s);
      (sz < 0 ? dir.izq : dir.der).push({ m, s });
    });
  });
  // espejos
  [-1, 1].forEach(sz => { const e = new THREE.Mesh(new THREE.BoxGeometry(.16, .1, .12), pintura); e.position.set(.98, 1.0, sz * .92); coche.add(e); });

  coche.userData = {
    puertas, ruedas,
    fijarPuertas(bloq) { bloq.forEach((b, i) => { puertas[i].objetivo = b ? 0 : 1; }); },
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
      const w = (mph * 0.44704) / .36 * 0.35;     // rad/s (velocidad visual reducida)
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
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0a2346, side: THREE.BackSide }));
  est.add(cielo);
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
