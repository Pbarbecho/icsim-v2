// ICSim V2 · controles 3D. Todo se traduce a las MISMAS teclas de controls.c (flechas, Shift izq./der.,
// A, B, X, Y, Enter) y se envía al proceso «controls», que aplica la máquina de estados original.
import * as THREE from '../vendor/three.module.min.js';
import { info, escuchar, chipsSesion, marcarConexion, texturaTexto, cargarImagen } from './comun.js';

const $ = (s) => document.querySelector(s);
const AZUL = 0x002856, ORO = 0xFFCC00, ROJO = 0xA51008;

// ---------- envío ordenado de teclas ----------
let cola = Promise.resolve();
function enviar(teclas) {
  cola = cola.then(() => fetch('/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teclas }) }).catch(() => {}));
}
const pulsar = (k, abajo) => enviar([{ tecla: k, abajo }]);
const seq = (...pares) => enviar(pares.map(([k, a]) => ({ tecla: k, abajo: a })));
const PUERTA_TECLA = ['A', 'B', 'X', 'Y'];
const acciones = {
  desbloquear: (i) => seq(['RSHIFT', 1], [PUERTA_TECLA[i], 1], [PUERTA_TECLA[i], 0], ['RSHIFT', 0]),
  bloquear: (i) => seq(['LSHIFT', 1], [PUERTA_TECLA[i], 1], [PUERTA_TECLA[i], 0], ['LSHIFT', 0]),
  desbloquearTodas: () => seq(['LSHIFT', 1], ['RSHIFT', 1], ['RSHIFT', 0], ['LSHIFT', 0]),   // Shift izq. y luego der.
  bloquearTodas: () => seq(['RSHIFT', 1], ['LSHIFT', 1], ['LSHIFT', 0], ['RSHIFT', 0]),      // Shift der. y luego izq.
};

// ---------- teclado ----------
const CODIGOS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ShiftLeft: 'LSHIFT', ShiftRight: 'RSHIFT',
  KeyA: 'A', KeyB: 'B', KeyX: 'X', KeyY: 'Y', Enter: 'RETURN', NumpadEnter: 'RETURN' };
const sostenidas = new Set();
addEventListener('keydown', (e) => {
  const k = CODIGOS[e.code]; if (!k) return;
  e.preventDefault(); sostenidas.add(k); pulsar(k, true);       // como SDL, la repetición también cuenta
});
addEventListener('keyup', (e) => { const k = CODIGOS[e.code]; if (!k) return; e.preventDefault(); sostenidas.delete(k); pulsar(k, false); });
addEventListener('blur', () => { sostenidas.forEach(k => pulsar(k, false)); sostenidas.clear(); });
addEventListener('focus', () => $('#foco').style.opacity = .55);

// ---------- mando (Gamepad API, mapeo estándar) ----------
const prevMando = {};
function leerMando() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (!gp) return;
  const est = {
    LEFT: gp.axes[0] < -.5, RIGHT: gp.axes[0] > .5, UP: (gp.buttons[7]?.value || 0) > .3,
    LSHIFT: gp.buttons[4]?.pressed, RSHIFT: gp.buttons[5]?.pressed,
    A: gp.buttons[0]?.pressed, B: gp.buttons[1]?.pressed, X: gp.buttons[2]?.pressed, Y: gp.buttons[3]?.pressed, RETURN: gp.buttons[9]?.pressed,
  };
  for (const [k, v] of Object.entries(est)) { if (!!v !== !!prevMando[k]) { pulsar(k, !!v); prevMando[k] = !!v; } }
}

// ---------- escena 3D ----------
let volante, pedal, consola, botones = [], leds = [], render, camara, escena, rc = new THREE.Raycaster(), ptr = new THREE.Vector2();
let estado = { turning: 0, throttle: 0, puertas: [true, true, true, true], signal: 0 };

function material(c, extra = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: .45, metalness: .35, ...extra }); }

function crearVolante(logo) {
  const g = new THREE.Group();
  const cuero = material(0x14263f, { roughness: .7, metalness: .1 });
  const aro = new THREE.Mesh(new THREE.TorusGeometry(1.15, .13, 24, 96), cuero); g.add(aro);
  const costura = new THREE.Mesh(new THREE.TorusGeometry(1.15, .135, 8, 96, Math.PI * .36), material(ROJO, { roughness: .5 }));
  costura.rotation.z = Math.PI / 2 - Math.PI * .18; g.add(costura);
  [-90, 30, 150].forEach(a => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.05, .16, .1), material(0x2b3f5c, { metalness: .6 }));
    const rad = a * Math.PI / 180; r.position.set(Math.cos(rad) * .55, Math.sin(rad) * .55, 0); r.rotation.z = rad; g.add(r);
  });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.42, .46, .22, 48), material(AZUL, { metalness: .5 }));
  hub.rotation.x = Math.PI / 2; g.add(hub);
  const ani = new THREE.Mesh(new THREE.TorusGeometry(.44, .03, 12, 64), material(ORO, { metalness: .8, emissive: 0x332600 })); ani.position.z = .11; g.add(ani);
  if (logo) {
    const t = new THREE.Texture(logo); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8;
    const w = .68, p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * logo.height / logo.width), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    p.position.z = .12; g.add(p);
  }
  const zona = new THREE.Mesh(new THREE.CircleGeometry(1.32, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  zona.position.z = .02; g.add(zona);   // zona de agarre: todo el disco del volante
  g.userData.tipo = 'volante';
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.raiz = g; } });
  return g;
}

function crearPedal() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(.9, .12, 1.3), material(0x1b2433, { roughness: .8 })); base.position.y = -.06; g.add(base);
  const piv = new THREE.Group(); piv.position.set(0, 0, .55); g.add(piv);
  const placa = new THREE.Mesh(new THREE.BoxGeometry(.62, .06, 1.15), material(0x8a96a8, { metalness: .85, roughness: .3 }));
  placa.position.set(0, .05, -.6); piv.add(placa);
  for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(.5, .03, .05), material(0x30363f)); r.position.set(0, .095, -.2 - i * .16); piv.add(r); }
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(.9, .3), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, ['ACELERAR', '↑ mantener'], { w: 512, h: 170, tam: 70, sub: '#FFCC00' }), transparent: true }));
  tag.rotation.x = -Math.PI / 2; tag.position.set(0, .01, .9); g.add(tag);
  piv.rotation.x = -.35;
  g.userData = { tipo: 'pedal', piv };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.raiz = g; } });
  return g;
}

function crearConsola() {
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.1, .22), material(0x0d2a4f, { metalness: .5, roughness: .35 })); g.add(cuerpo);
  const marco = new THREE.Mesh(new THREE.BoxGeometry(3.08, 3.18, .16), material(ORO, { metalness: .8, roughness: .3, emissive: 0x221a00 })); marco.position.z = -.04; g.add(marco);
  const tit = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .32), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, 'CONSOLA DE PUERTAS', { w: 1024, h: 116, tam: 58 }), transparent: true }));
  tit.position.set(0, 1.3, .115); g.add(tit);
  const filas = [['desbloquear', ORO, 'DESBLOQUEAR · Shift der.', .55], ['bloquear', 0xE8EEF6, 'BLOQUEAR · Shift izq.', -.78]];
  const etiq = ['DI', 'DD', 'TI', 'TD', 'TODAS'], sub = ['A', 'B', 'X', 'Y', ''];
  filas.forEach(([acc, col, rot, y]) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .2), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, rot, { w: 1024, h: 74, tam: 44, color: acc === 'desbloquear' ? '#FFCC00' : '#C9D6E6' }), transparent: true }));
    r.position.set(0, y + .38, .115); g.add(r);
    etiq.forEach((e, i) => {
      const b = new THREE.Group(); b.position.set(-1.12 + i * .56, y, .11);
      const caja = new THREE.Mesh(new THREE.CylinderGeometry(.22, .24, .12, 40), material(i === 4 ? (acc === 'desbloquear' ? ORO : ROJO) : col, { metalness: .4, roughness: .35 }));
      caja.rotation.x = Math.PI / 2; caja.position.z = .06; b.add(caja);
      const txt = new THREE.Mesh(new THREE.CircleGeometry(.2, 40), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, sub[i] ? [e, sub[i]] : [e], { w: 256, h: 256, tam: e.length > 2 ? 58 : 92, color: (i === 4 && acc === 'bloquear') ? '#FFFFFF' : '#002856', sub: '#5b6b80' }), transparent: true }));
      txt.position.z = .125; b.add(txt);
      b.userData = { tipo: 'boton', acc, i, caja };
      b.traverse(o => { if (o.isMesh) o.userData.raiz = b; });
      g.add(b); botones.push(b);
    });
  });
  // LED de estado por puerta (encendido = desbloqueada según controls)
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 16), new THREE.MeshStandardMaterial({ color: 0x223, emissive: 0x000000 }));
    l.position.set(-1.12 + i * .56, .18, .14); g.add(l); leds.push(l);
  }
  const ledTxt = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .14), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, 'LED dorado = puerta desbloqueada', { w: 1024, h: 56, tam: 36, color: '#9DB2CC' }), transparent: true }));
  ledTxt.position.set(0, .02, .115); g.add(ledTxt);
  const pieTxt = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .13), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, 'cada botón envía la misma secuencia de teclas que controls', { w: 1400, h: 60, tam: 34, color: '#7F93AD' }), transparent: true }));
  pieTxt.position.set(0, -1.33, .115); g.add(pieTxt);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

async function construir() {
  const cont = $('#escena');
  render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  render.setPixelRatio(Math.min(2, devicePixelRatio)); render.shadowMap.enabled = true; render.shadowMap.type = THREE.PCFSoftShadowMap;
  render.toneMapping = THREE.ACESFilmicToneMapping; render.outputColorSpace = THREE.SRGBColorSpace;
  cont.appendChild(render.domElement);
  escena = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(36, 1, .1, 100);
  camara.position.set(0, 1.0, 9.8); camara.lookAt(0, -.2, 0);
  escena.add(new THREE.HemisphereLight(0xd6e6ff, 0x081428, 1.3));
  const d = new THREE.DirectionalLight(0xffffff, 2.4); d.position.set(3, 6, 7); d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
  Object.assign(d.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5 }); escena.add(d);
  const r = new THREE.DirectionalLight(0xFFCC00, .5); r.position.set(-6, 2, 3); escena.add(r);
  // tablero de fondo (salpicadero)
  const salp = new THREE.Mesh(new THREE.BoxGeometry(14, 3.6, .4), material(0x07182f, { roughness: .9, metalness: .1 })); salp.position.set(0, .2, -1.1); salp.receiveShadow = true; escena.add(salp);
  const filete = new THREE.Mesh(new THREE.BoxGeometry(14, .05, .05), material(ROJO, { emissive: 0x330000 })); filete.position.set(0, 2.02, -.88); escena.add(filete);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), material(0x061326, { roughness: 1, metalness: 0 })); suelo.rotation.x = -Math.PI / 2; suelo.position.y = -2.1; suelo.receiveShadow = true; escena.add(suelo);

  volante = crearVolante(await cargarImagen('img/logo_ucuenca_blanco.png')); volante.position.set(-1.85, .2, 0); volante.scale.setScalar(.92); volante.rotation.x = -.18; escena.add(volante);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, 1.4, 24), material(0x1c2a3d)); col.rotation.x = Math.PI / 2 - .18; col.position.set(-1.85, .05, -.7); escena.add(col);
  pedal = crearPedal(); pedal.position.set(-.05, -1.7, 1.5); pedal.scale.setScalar(1.45); escena.add(pedal);
  consola = crearConsola(); consola.position.set(1.55, .1, .1); consola.rotation.y = -.16; consola.scale.setScalar(.86); escena.add(consola);

  const ajustar = () => { const b = cont.getBoundingClientRect(); render.setSize(b.width, b.height, false); camara.aspect = b.width / b.height; camara.updateProjectionMatrix(); };
  new ResizeObserver(ajustar).observe(cont); ajustar();

  // interacción con el ratón
  let activo = null;
  const tocar = (e) => {
    const b = render.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    rc.setFromCamera(ptr, camara);
    const h = rc.intersectObjects([volante, pedal, ...botones], true)[0];
    return h ? { raiz: h.object.userData.raiz, punto: h.point } : null;
  };
  render.domElement.addEventListener('pointermove', (e) => { render.domElement.classList.toggle('mano', !!tocar(e)); });
  render.domElement.addEventListener('pointerdown', (e) => {
    window.focus();
    const t = tocar(e); if (!t) return;
    render.domElement.setPointerCapture(e.pointerId);
    const u = t.raiz.userData;
    if (u.tipo === 'volante') { activo = t.punto.x < volante.position.x ? 'LEFT' : 'RIGHT'; pulsar(activo, true); }
    else if (u.tipo === 'pedal') { activo = 'UP'; pulsar('UP', true); }
    else if (u.tipo === 'boton') {
      u.caja.position.z = .0; setTimeout(() => u.caja.position.z = .06, 160);
      if (u.i === 4) (u.acc === 'desbloquear' ? acciones.desbloquearTodas : acciones.bloquearTodas)();
      else acciones[u.acc](u.i);
    }
  });
  const soltar = () => { if (activo) { pulsar(activo, false); activo = null; } };
  render.domElement.addEventListener('pointerup', soltar);
  render.domElement.addEventListener('pointercancel', soltar);

  let t0 = performance.now(), giro = 0, ped = -.35;
  const ciclo = (t) => {
    const dt = Math.min(.05, (t - t0) / 1000); t0 = t;
    leerMando();
    const objGiro = estado.turning < 0 ? .75 : estado.turning > 0 ? -.75 : 0;
    giro += (objGiro - giro) * Math.min(1, dt * 8); volante.rotation.z = giro;
    const objPed = estado.throttle > 0 ? .05 : -.35;
    ped += (objPed - ped) * Math.min(1, dt * 10); pedal.userData.piv.rotation.x = ped;
    render.render(escena, camara);
    requestAnimationFrame(ciclo);
  };
  requestAnimationFrame(ciclo);
}

function aplicar(s) {
  estado = s;
  $('#mph').innerHTML = `${Math.round(s.mph)}<small>mph · ${Math.round(s.mph / 0.6213751)} km/h</small>`;
  $('#iAcel').classList.toggle('on', s.throttle > 0);
  $('#iIzq').classList.toggle('on', !!(s.signal & 1)); $('#iDer').classList.toggle('on', !!(s.signal & 2));
  $('#iL').classList.toggle('on', !!s.lock); $('#iR').classList.toggle('on', !!s.unlock);
  const n = ['DI', 'DD', 'TI', 'TD'];
  $('#iPuertas').innerHTML = s.puertas.map((b, i) => `<span class="ind oro ${b ? '' : 'on'}">${n[i]} ${b ? 'bloq.' : 'abierta'}</span>`).join('');
  leds.forEach((l, i) => { l.material.emissive.setHex(s.puertas[i] ? 0x000000 : ORO); l.material.emissiveIntensity = s.puertas[i] ? 0 : 2; });
}

(async () => {
  const inf = await info();
  chipsSesion($('#chips'), inf, inf.difficulty !== undefined ? `<span class="chip">dificultad <b>${inf.difficulty}</b></span>` : '');
  $('#trf').textContent = inf.trafico === false ? 'desactivado (-X)' : 'sample-can.log en bucle';
  await construir();
  escuchar(aplicar, marcarConexion);
})();
