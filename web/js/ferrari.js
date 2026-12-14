// ICSim V2 · modelo real: Ferrari 458 Italia (glTF con compresión Draco, del repositorio de ejemplos de three.js;
// modelo de vicent091036 en Sketchfab). Pintado con los colores de la Universidad de Cuenca.
// Mismo interfaz que crearCoche(): fijarPuertas, fijarCapota, fijarVentanas, fijarLuces, fijarDireccionales, fijarVolante, animar.
// Ruedas y volante son piezas del modelo; puertas, ventanas y capota no lo son y se muestran con indicadores 3D.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/jsm/loaders/DRACOLoader.js';

const ORO = 0xFFCC00, AMBAR = 0xFFB300;

function textura(dibujar, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const brillo = () => textura((g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,200,60,1)'); r.addColorStop(.35, 'rgba(255,170,0,.55)'); r.addColorStop(1, 'rgba(255,150,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});
// insignia circular con icono (candado abierto/cerrado, ventana, capota)
function insignia(tipo, activo) {
  return textura((g) => {
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2);
    g.fillStyle = activo ? 'rgba(255,204,0,.95)' : 'rgba(0,40,86,.88)'; g.fill();
    g.lineWidth = 10; g.strokeStyle = activo ? '#fff6cc' : 'rgba(255,255,255,.65)'; g.stroke();
    const c = activo ? '#002856' : '#ffffff'; g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 16; g.lineCap = 'round';
    if (tipo === 'puerta') {
      g.fillRect(78, 120, 100, 72);
      g.beginPath(); if (activo) { g.moveTo(98, 120); g.lineTo(98, 92); g.arc(128, 92, 30, Math.PI, 0); g.lineTo(158, 80); }
      else { g.moveTo(98, 120); g.lineTo(98, 96); g.arc(128, 96, 30, Math.PI, 0); g.lineTo(158, 120); }
      g.stroke();
    } else if (tipo === 'ventana') {
      g.beginPath(); g.moveTo(70, 180); g.lineTo(100, 76); g.lineTo(186, 76); g.lineTo(186, 180); g.closePath(); g.stroke();
      g.globalAlpha = .55; g.fillRect(82, activo ? 160 : 92, 96, activo ? 14 : 82); g.globalAlpha = 1;
    } else {
      g.beginPath(); g.moveTo(58, 170); g.lineTo(198, 170); g.moveTo(82, 170); g.quadraticCurveTo(100, 80, 186, activo ? 150 : 96); g.stroke();
    }
  });
}

// ---------- cirugía de geometría: extrae triángulos por región y los cuelga de un grupo animable ----------
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function extraer(mesh, dentro, destino, origen) {
  const g = mesh.geometry, pos = g.attributes.position;
  if (!g.index) g.setIndex([...Array(pos.count).keys()]);
  const idx = g.index.array, quedan = [], salen = [];
  mesh.updateWorldMatrix(true, false);
  const M = mesh.matrixWorld;
  for (let i = 0; i < idx.length; i += 3) {
    _a.fromBufferAttribute(pos, idx[i]).applyMatrix4(M); _b.fromBufferAttribute(pos, idx[i + 1]).applyMatrix4(M); _c.fromBufferAttribute(pos, idx[i + 2]).applyMatrix4(M);
    _v.copy(_a).add(_b).add(_c).divideScalar(3);
    (dentro(_v) ? salen : quedan).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  if (!salen.length) return null;
  g.setIndex(quedan);
  const ng = g.clone(); ng.setIndex(salen);
  const m = new THREE.Mesh(ng, mesh.material); m.castShadow = true; m.name = mesh.name + '_pieza';
  // misma posición en el espacio del coche, expresada respecto al grupo destino (cuyo origen es «origen»)
  const L = new THREE.Matrix4().makeTranslation(-origen.x, -origen.y, -origen.z).multiply(M);
  L.decompose(m.position, m.quaternion, m.scale);
  destino.add(m); return m;
}

function separarPiezas(car) {
  car.updateMatrixWorld(true);
  const ruedas = new Set();
  ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr', 'steering_wheel'].forEach(n => car.getObjectByName(n).traverse(o => ruedas.add(o)));
  const mallas = []; car.traverse(o => { if (o.isMesh && !ruedas.has(o)) mallas.push(o); });
  // puertas delanteras: bisagra vertical en el borde delantero
  const bis = [new THREE.Vector3(-1.0, .62, -.74), new THREE.Vector3(1.0, .62, -.74)];
  const puertas = bis.map(o => { const p = new THREE.Group(); p.position.copy(o); car.add(p); return p; });
  const ventanas = bis.map((o, i) => { const v = new THREE.Group(); puertas[i].add(v); return v; });
  const enPuerta = (s) => (v) => s * v.x > .76 && v.z > -.74 && v.z < .38 && v.y > .26 && v.y < .93;
  const enVentana = (s) => (v) => s * v.x > .55 && v.z > -.72 && v.z < .36 && v.y >= .9 && v.y < 1.2;
  mallas.forEach(m => {
    if (m.name === 'glass') { [-1, 1].forEach((s, i) => extraer(m, enVentana(s), ventanas[i], bis[i])); return; }
    [-1, 1].forEach((s, i) => extraer(m, enPuerta(s), puertas[i], bis[i]));
  });
  // techo rígido retráctil (el modelo es un 458 Spider sin techo): panel curvo con bisagra trasera
  const bisagra = new THREE.Group(); bisagra.position.set(0, 1.11, .5); car.add(bisagra);
  const body = car.getObjectByName('body');
  const geo = new THREE.PlaneGeometry(1.46, 1.0, 24, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), u = pos.getY(i) + .5;            // u: 0 atrás (bisagra) → 1 delante (parabrisas)
    const z = -u * .98, y = .045 * Math.sin(Math.PI * u) + .025 * u - .09 * (x / .73) ** 2;   // borde delantero a ras del parabrisas
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  const panel = new THREE.Mesh(geo, body.material.clone()); panel.material.side = THREE.DoubleSide; panel.castShadow = true;
  panel.rotation.x = 0; bisagra.add(panel);
  const borde = new THREE.Mesh(new THREE.TorusGeometry(.01, .01, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); bisagra.add(borde);
  return { puertas, ventanas, techo: bisagra };
}

export function crearFerrari(alListo, alFallar) {
  const raiz = new THREE.Group();
  const nucleo = new THREE.Group(); nucleo.rotation.y = -Math.PI / 2;   // el modelo mira a -Z; aquí +X es el frente
  raiz.add(nucleo);
  const api = { listo: false, pend: {} };
  // valores pendientes hasta que termine la carga
  ['fijarPuertas', 'fijarCapota', 'fijarVentanas', 'fijarLuces', 'fijarDireccionales', 'fijarVolante'].forEach(k => { api[k] = (...a) => { api.pend[k] = a; }; });
  api.animar = () => {};
  raiz.userData = api;

  const draco = new DRACOLoader(); draco.setDecoderPath('vendor/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  let hecho = false;
  const fallo = (motivo) => { if (hecho) return; hecho = true; console.error('ICSim V2 · Ferrari no disponible:', motivo); if (alFallar) alFallar(String(motivo && motivo.message || motivo)); };
  setTimeout(() => fallo('tiempo de carga agotado (20 s)'), 20000);
  loader.load('modelos/ferrari.glb', (gltf) => {
   try {
    if (hecho) return;
    const car = gltf.scene.children[0];
    const pintura = new THREE.MeshPhysicalMaterial({ color: 0x0B3D7A, metalness: .9, roughness: .38, clearcoat: 1, clearcoatRoughness: .05 });
    const oro = new THREE.MeshStandardMaterial({ color: ORO, metalness: .7, roughness: .3, emissive: 0x332600 });
    const llanta = new THREE.MeshStandardMaterial({ color: 0xd9dee5, metalness: 1, roughness: .35 });
    car.getObjectByName('body').material = pintura;
    // cristal con transparencia simple (sin «transmission», que falla en GPU integradas o sin controladores)
    car.getObjectByName('glass').material = new THREE.MeshStandardMaterial({ color: 0x1d2f44, metalness: .6, roughness: .05, transparent: true, opacity: .55, depthWrite: false });
    car.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      if (o.material?.name === 'Ferrari_Yellow') o.material = oro;                 // detalles en oro UCuenca
      if (/^rim_/.test(o.name)) o.material = llanta;
    });
    const piezas = separarPiezas(car);                 // puertas, ventanas y techo animables (con los materiales ya cambiados)
    nucleo.add(car);
    // sombra de oclusión ambiental del propio modelo
    const ao = new THREE.TextureLoader().load('modelos/ferrari_ao.png');
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(.655 * 4, 1.3 * 4), new THREE.MeshBasicMaterial({ map: ao, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true, premultipliedAlpha: true }));
    sombra.rotation.x = -Math.PI / 2; sombra.position.y = .005; sombra.renderOrder = 2; car.add(sombra);

    // ruedas: giran con la velocidad; las delanteras, además, con el volante (relación 15:1)
    const ruedas = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => car.getObjectByName(n));
    const pivotes = ruedas.slice(0, 2).map(w => {
      const p = new THREE.Group(); p.position.copy(w.position); w.parent.add(p); w.position.set(0, 0, 0); p.add(w); return p;
    });
    const volante = car.getObjectByName('steering_wheel');
    const ejeVol = new THREE.Vector3(0, Math.sin(.42), -Math.cos(.42)).normalize();   // eje aproximado de la columna
    const volBase = volante.quaternion.clone();

    // faros: cristal emisivo, haces y focos
    const faros = car.getObjectByName('lights');
    faros.material = faros.material.clone(); faros.material.emissive = new THREE.Color(0xfff6dc); faros.material.emissiveIntensity = 0;
    const tHaz = textura((g) => { const lg = g.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, 'rgba(255,248,220,.55)'); lg.addColorStop(1, 'rgba(255,248,220,0)'); g.fillStyle = lg; g.fillRect(0, 0, 64, 256); }, 64, 256);
    const haces = [], focos = [];
    [-.6, .6].forEach(x => {
      const h = new THREE.Mesh(new THREE.ConeGeometry(.75, 3.2, 32, 1, true), new THREE.MeshBasicMaterial({ map: tHaz, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      h.rotation.x = Math.PI / 2; h.position.set(x * 1.05, .58, -1.86 - 1.6); car.add(h); haces.push(h);   // vértice en el faro, base hacia delante
      const f = new THREE.SpotLight(0xfff3d6, 0, 9, .5, .45, 1.2); f.position.set(x, .62, -1.95); f.target.position.set(x * 1.5, 0, -6); car.add(f); car.add(f.target); focos.push(f);
    });
    // direccionales: destellos en las esquinas (izquierda = -X en el modelo)
    const tG = brillo(), dir = { izq: [], der: [] };
    [[.9, .7, -1.9], [.86, .86, 2.15], [.97, .72, -1.25]].forEach(([x, y, z]) => [-1, 1].forEach(s => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tG, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      sp.scale.setScalar(.8); sp.position.set(s * x, y, z);
      car.add(sp); (s < 0 ? dir.izq : dir.der).push(sp);                       // izquierda = -X en el modelo
    }));
    const leds = car.getObjectByName('leds'); leds.material = leds.material.clone(); leds.material.emissive = new THREE.Color(AMBAR); leds.material.emissiveIntensity = 0;

    // indicadores 3D de puertas, ventanas y capota (el modelo no tiene esas piezas separadas)
    const mkIns = (tipo, pos, esc = .34) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: insignia(tipo, false), depthTest: false, transparent: true }));
      s.scale.setScalar(esc); s.position.set(...pos); s.renderOrder = 10; car.add(s); s.userData = { tipo, on: null }; return s;
    };
    // el 458 solo tiene dos puertas: las traseras de ICSim se indican con insignias sobre los pasos de rueda traseros
    const insP = [null, null, mkIns('puerta', [-1.25, 1.0, 1.2]), mkIns('puerta', [1.25, 1.0, 1.2])];
    const marcar = (s, on) => { if (s.userData.on !== on) { s.userData.on = on; s.material.map.dispose(); s.material.map = insignia(s.userData.tipo, on); s.material.needsUpdate = true; } };

    const est = { vol: 0, obj: 0, pu: [0, 0], puObj: [0, 0], ve: [0, 0], veObj: [0, 0], te: 0, teObj: 0 };
    Object.assign(api, {
      listo: true,
      fijarPuertas(b) { b.forEach((v, i) => { if (i < 2) est.puObj[i] = v ? 0 : 1; else marcar(insP[i], !v); }); },
      fijarVentanas(v) { v.forEach((p, i) => { est.veObj[i] = Math.max(0, Math.min(1, p / 100)); }); },
      fijarCapota(p) { est.teObj = Math.max(0, Math.min(1, p / 100)); },
      fijarLuces(on) { faros.material.emissiveIntensity = on ? 4 : 0; haces.forEach(h => h.material.opacity = on ? .55 : 0); focos.forEach(f => f.intensity = on ? 40 : 0); },
      fijarDireccionales(izq, der) {
        dir.izq.forEach(s => s.material.opacity = izq ? 1 : 0); dir.der.forEach(s => s.material.opacity = der ? 1 : 0);
        leds.material.emissiveIntensity = (izq || der) ? 2.5 : 0;
      },
      fijarVolante(g) { est.obj = g; },
      animar(dt, mph) {
        est.vol += (est.obj - est.vol) * Math.min(1, dt * 10);
        const a = Math.max(-36, Math.min(36, est.vol / 15)) * Math.PI / 180;
        pivotes.forEach(p => p.rotation.y = a);
        volante.quaternion.copy(volBase).premultiply(new THREE.Quaternion().setFromAxisAngle(ejeVol, est.vol * Math.PI / 180));
        for (let i = 0; i < 2; i++) {
          est.pu[i] += (est.puObj[i] - est.pu[i]) * Math.min(1, dt * 5);
          piezas.puertas[i].rotation.y = (i === 0 ? -1 : 1) * est.pu[i] * 1.05;      // izquierda abre hacia -X
          est.ve[i] += Math.sign(est.veObj[i] - est.ve[i]) * Math.min(Math.abs(est.veObj[i] - est.ve[i]), dt * .8);
          piezas.ventanas[i].position.y = -.34 * est.ve[i];
          piezas.ventanas[i].scale.y = 1 - .25 * est.ve[i];
        }
        est.te += Math.sign(est.teObj - est.te) * Math.min(Math.abs(est.teObj - est.te), dt * .5);
        const e = est.te * est.te * (3 - 2 * est.te);
        piezas.techo.rotation.x = Math.PI * .97 * e;                    // se pliega hacia atrás sobre el compartimento
        piezas.techo.position.set(0, 1.11 - .2 * Math.max(0, e - .6) / .4, .5 + .12 * e);
        piezas.techo.visible = e < .985;
        const w = (mph * 0.44704) / .36 * 0.35;
        ruedas.forEach(r => r.rotation.x -= w * dt);
      },
    });
    Object.entries(api.pend).forEach(([k, a]) => api[k](...a));
    hecho = true;
    if (alListo) alListo(raiz);
   } catch (e) { fallo(e); }
  }, undefined, (e) => fallo(e));
  return raiz;
}
