// ICSim V2 · controles: puesto de conducción en primera persona.
// Todo se traduce a las MISMAS teclas de controls.c (flechas, Shift izq./der., A, B, X, Y, Enter) más las
// teclas propias de V2 (C capota, Q/E ventanas, L luces) y se envía al proceso «controls», que genera las tramas.
// La escena solo refleja el estado que publica «controls» (velocidad, volante, capota, ventanas, luces).
import * as THREE from '../vendor/three.module.min.js';
import { info, escuchar, chipsSesion, marcarConexion, texturaTexto, cargarImagen } from './comun.js';
import { entorno } from './coche.js';

const $ = (s) => document.querySelector(s);
const ORO = 0xFFCC00, ROJO = 0xA51008;
const ESTADO_CAPOTA = ['Cerrada', 'Abriendo', 'Abierta', 'Cerrando'];

// ---------- envío ordenado de teclas ----------
let cola = Promise.resolve();
function enviar(teclas) {
  cola = cola.then(() => fetch('/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teclas }) }).catch(() => {}));
}
const pulsar = (k, abajo) => enviar([{ tecla: k, abajo }]);
const seq = (...pares) => enviar(pares.map(([k, a]) => ({ tecla: k, abajo: a })));
const toque = (k) => seq([k, 1], [k, 0]);
const PT = ['A', 'B', 'X', 'Y'];
const acciones = {
  desbloquear: (i) => seq(['RSHIFT', 1], [PT[i], 1], [PT[i], 0], ['RSHIFT', 0]),
  bloquear: (i) => seq(['LSHIFT', 1], [PT[i], 1], [PT[i], 0], ['LSHIFT', 0]),
  desbloquearTodas: () => seq(['LSHIFT', 1], ['RSHIFT', 1], ['RSHIFT', 0], ['LSHIFT', 0]),   // Shift izq. y luego der.
  bloquearTodas: () => seq(['RSHIFT', 1], ['LSHIFT', 1], ['LSHIFT', 0], ['RSHIFT', 0]),      // Shift der. y luego izq.
};

// ---------- teclado ----------
const CODIGOS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ShiftLeft: 'LSHIFT', ShiftRight: 'RSHIFT',
  KeyA: 'A', KeyB: 'B', KeyX: 'X', KeyY: 'Y', Enter: 'RETURN', NumpadEnter: 'RETURN', KeyC: 'C', KeyQ: 'Q', KeyE: 'E', KeyL: 'L' };
const sostenidas = new Set();
addEventListener('keydown', (e) => { const k = CODIGOS[e.code]; if (!k) return; e.preventDefault(); sostenidas.add(k); pulsar(k, true); });
addEventListener('keyup', (e) => { const k = CODIGOS[e.code]; if (!k) return; e.preventDefault(); sostenidas.delete(k); pulsar(k, false); });
addEventListener('blur', () => { sostenidas.forEach(k => pulsar(k, false)); sostenidas.clear(); });
const ocultarFoco = () => { const f = $('#foco'); f.style.opacity = 0; setTimeout(() => f.style.display = 'none', 450); };
addEventListener('focus', ocultarFoco); addEventListener('pointerdown', ocultarFoco, { once: true });

// ---------- mando (Gamepad API, mapeo estándar) ----------
const prevMando = {};
function leerMando() {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (!gp) return;
  const b = (i) => !!gp.buttons[i]?.pressed;
  const est = { LEFT: gp.axes[0] < -.5, RIGHT: gp.axes[0] > .5, UP: (gp.buttons[7]?.value || 0) > .3, LSHIFT: b(4), RSHIFT: b(5),
    A: b(0), B: b(1), X: b(2), Y: b(3), RETURN: b(9), C: b(8), L: b(12), Q: b(14), E: b(15) };
  for (const [k, v] of Object.entries(est)) { if (v !== !!prevMando[k]) { pulsar(k, v); prevMando[k] = v; } }
}

// ---------- utilidades 3D ----------
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: .2, ...o });
function barra(a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 16), m);
  c.position.copy(A).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return c;
}
function quad(p, m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flat()), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return new THREE.Mesh(g, m);
}
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }

// ---------- pantallas (cuadro de instrumentos y consola) ----------
const CL = lienzo(1024, 400), PZ = lienzo(1024, 420);
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function flecha(g, x, y, s, dir, on) {
  g.save(); g.translate(x, y); g.scale(dir * s, s); g.beginPath();
  g.moveTo(-20, 0); g.lineTo(0, -18); g.lineTo(0, -8); g.lineTo(20, -8); g.lineTo(20, 8); g.lineTo(0, 8); g.lineTo(0, 18); g.closePath();
  g.fillStyle = on ? '#22C55E' : 'rgba(255,255,255,.12)'; g.shadowColor = '#22C55E'; g.shadowBlur = on ? 30 : 0; g.fill(); g.restore();
}
function dibujarCuadro(s) {
  const { g, t } = CL, W = 1024, H = 400;
  g.clearRect(0, 0, W, H);
  const fondo = g.createRadialGradient(W / 2, H * .55, 40, W / 2, H / 2, 560); fondo.addColorStop(0, '#0b2c57'); fondo.addColorStop(1, '#020c1c');
  rr(g, 0, 0, W, H, 60); g.fillStyle = fondo; g.fill(); g.strokeStyle = '#A51008'; g.lineWidth = 6; g.stroke();
  const ang = Math.min(1, s.mph / 160);
  g.lineCap = 'round'; g.lineWidth = 22;
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(W / 2, 250, 150, Math.PI * .8, Math.PI * 2.2); g.stroke();
  const gr = g.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0); gr.addColorStop(0, '#5FA8FF'); gr.addColorStop(.7, '#FFCC00'); gr.addColorStop(1, '#FF4D3D');
  g.strokeStyle = gr; g.beginPath(); g.arc(W / 2, 250, 150, Math.PI * .8, Math.PI * (.8 + 1.4 * ang)); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 120px "Fira Sans"'; g.fillText(Math.round(s.mph), W / 2, 275);
  g.fillStyle = '#9DB2CC'; g.font = '600 30px "Fira Sans"'; g.fillText('MPH', W / 2, 318);
  g.fillStyle = '#FFCC00'; g.font = '600 28px "Fira Sans"'; g.fillText(`${Math.round(s.mph / 0.6213751)} km/h`, W / 2, 362);
  flecha(g, 120, 80, 1.6, -1, s.signal & 1); flecha(g, W - 120, 80, 1.6, 1, s.signal & 2);
  g.save(); g.translate(W / 2 - 34, 62); g.fillStyle = s.luces ? '#3B82F6' : 'rgba(255,255,255,.12)'; g.shadowColor = '#3B82F6'; g.shadowBlur = s.luces ? 30 : 0;
  g.beginPath(); g.moveTo(26, 0); g.bezierCurveTo(4, 0, 0, 12, 0, 22); g.bezierCurveTo(0, 32, 4, 44, 26, 44); g.closePath(); g.fill();
  g.fillRect(36, 4, 32, 6); g.fillRect(36, 16, 32, 6); g.fillRect(36, 28, 32, 6); g.fillRect(36, 40, 32, 4); g.restore();
  g.textAlign = 'left'; g.fillStyle = '#9DB2CC'; g.font = '600 26px "Fira Sans"'; g.fillText('VOLANTE', 60, 220);
  g.fillStyle = '#fff'; g.font = '700 54px "Fira Code"'; g.fillText(`${s.volante > 0 ? '+' : ''}${Math.round(s.volante)}°`, 60, 280);
  g.textAlign = 'right'; g.fillStyle = '#9DB2CC'; g.font = '600 26px "Fira Sans"'; g.fillText('CAPOTA', W - 60, 220);
  g.fillStyle = s.capota > 0 ? '#FFCC00' : '#fff'; g.font = '700 46px "Fira Sans"'; g.fillText(`${ESTADO_CAPOTA[s.capota_estado] || '—'}`, W - 60, 275);
  g.fillStyle = '#9DB2CC'; g.font = '600 30px "Fira Code"'; g.fillText(`${s.capota} %`, W - 60, 318);
  t.needsUpdate = true;
}
function dibujarPantalla(s) {
  const { g, t } = PZ, W = 1024, H = 420;
  g.fillStyle = '#04101f'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#002856'; g.fillRect(0, 0, W, 70); g.fillStyle = '#A51008'; g.fillRect(0, 70, W, 5);
  g.fillStyle = '#fff'; g.font = '800 38px "Fira Sans"'; g.textAlign = 'left'; g.fillText('UCUENCA', 30, 49);
  g.fillStyle = '#9DB2CC'; g.font = '600 26px "Fira Sans"'; g.fillText('Carrocería · bus CAN', 230, 47);
  const tile = (x, tit, val, on) => {
    rr(g, x, 100, 232, 290, 24); g.fillStyle = on ? 'rgba(255,204,0,.16)' : 'rgba(255,255,255,.05)'; g.fill();
    g.strokeStyle = on ? '#FFCC00' : 'rgba(255,255,255,.12)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#9DB2CC'; g.font = '700 24px "Fira Sans"'; g.textAlign = 'center'; g.fillText(tit, x + 116, 145);
    val.forEach((v, i) => { g.fillStyle = on ? '#FFCC00' : '#fff'; g.font = `700 ${i ? 30 : 40}px "Fira Sans"`; g.fillText(v, x + 116, 220 + i * 52); });
  };
  const n = ['DI', 'DD', 'TI', 'TD'], ab = s.puertas.map(b => !b), na = ab.filter(Boolean).length;
  tile(20, 'PUERTAS', [na ? `${na} abiertas` : 'Bloqueadas', n.filter((_, i) => ab[i]).join(' · ') || '—'], na > 0);
  tile(272, 'CAPOTA', [ESTADO_CAPOTA[s.capota_estado] || '—', `${s.capota} %`], s.capota > 0);
  tile(524, 'VENTANAS', [`Izq. ${s.ventanas[0]} %`, `Der. ${s.ventanas[1]} %`], s.ventanas[0] > 0 || s.ventanas[1] > 0);
  tile(776, 'LUCES', [s.luces ? 'Encendidas' : 'Apagadas', s.luces ? 'cruce' : ''], s.luces);
  t.needsUpdate = true;
}

// ---------- escena ----------
let render, cam, escena, mundo, carretera, postes = [], volante, volInt, zonaVol, pedalEsc, pedalCam, pedalPiv, focos = [], forro, vIzq, vDer, perillaLuz;
const clicables = [];
let estado = { mph: 0, throttle: 0, turning: 0, signal: 0, puertas: [true, true, true, true], capota: 0, capota_estado: 0, ventanas: [0, 0], luces: false, volante: 0, lock: 0, unlock: 0 };

function cielo() {
  const { g, t } = lienzo(16, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  [[0, '#061634'], [.35, '#123a73'], [.47, '#d98b3a'], [.5, '#f6c35b'], [.52, '#1b2a2a'], [1, '#05090d']].forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 16, 512); t.needsUpdate = true;
  return new THREE.Mesh(new THREE.SphereGeometry(600, 32, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
}
function montanas() {
  const { g, t } = lienzo(2048, 256);
  const capa = (col, base, amp, s) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 256);
    for (let x = 0; x <= 2048; x += 16) g.lineTo(x, base - amp * (.5 + .5 * Math.sin(x * .004 + s) * Math.cos(x * .011 + s * 2)));
    g.lineTo(2048, 256); g.fill();
  };
  capa('#2b3c5c', 170, 110, 1); capa('#1a2740', 205, 70, 4);
  t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(420, 420, 120, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false }));
  m.position.y = 50; return m;
}
function asfalto() {
  const { g, t } = lienzo(256, 512);
  g.fillStyle = '#26292e'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .05})`; g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2); }
  g.fillStyle = '#e8e8e8'; g.fillRect(8, 0, 6, 512); g.fillRect(242, 0, 6, 512);
  g.fillStyle = '#f2c230'; g.fillRect(122, 0, 5, 300); g.fillRect(130, 0, 5, 300);
  t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 40); t.needsUpdate = true; return t;
}

function crearVolante(logo) {
  const g = new THREE.Group(), interior = new THREE.Group(); g.add(interior);
  const cuero = mat(0x161c26, { roughness: .75, metalness: .05 });
  interior.add(new THREE.Mesh(new THREE.TorusGeometry(.19, .022, 20, 80), cuero));
  const cost = new THREE.Mesh(new THREE.TorusGeometry(.19, .0235, 8, 40, Math.PI * .22), mat(ROJO)); cost.rotation.z = Math.PI / 2 - Math.PI * .11; interior.add(cost);
  [-90, 20, 160].forEach(a => { const r = new THREE.Mesh(new THREE.BoxGeometry(.17, .03, .02), mat(0x2b3f5c, { metalness: .6 })); const rad = a * Math.PI / 180; r.position.set(Math.cos(rad) * .09, Math.sin(rad) * .09, 0); r.rotation.z = rad; interior.add(r); });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.068, .074, .04, 40), mat(0x002856, { metalness: .5 })); hub.rotation.x = Math.PI / 2; interior.add(hub);
  const ani = new THREE.Mesh(new THREE.TorusGeometry(.071, .005, 8, 48), mat(ORO, { metalness: .8, emissive: 0x332600 })); ani.position.z = .021; interior.add(ani);
  if (logo) { const t = new THREE.Texture(logo); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; const p = new THREE.Mesh(new THREE.PlaneGeometry(.11, .11 * logo.height / logo.width), new THREE.MeshBasicMaterial({ map: t, transparent: true })); p.position.z = .022; interior.add(p); }
  zonaVol = new THREE.Mesh(new THREE.CircleGeometry(.215, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); zonaVol.position.z = .01; g.add(zonaVol);
  volInt = interior; return g;
}

function boton(etq, sub, color, fn, r = .038) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, .022, 40), mat(color, { metalness: .4, roughness: .35 }));
  cuerpo.rotation.x = Math.PI / 2; cuerpo.position.z = .011; g.add(cuerpo);
  const claro = color === ORO || color === 0xE8EEF6;
  const top = new THREE.Mesh(new THREE.CircleGeometry(r * .92, 40), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, sub ? [etq, sub] : [etq], { w: 256, h: 256, tam: etq.length > 3 ? 54 : 84, color: claro ? '#002856' : '#FFFFFF', sub: claro ? '#4b5b70' : '#FFE38A' }), transparent: true }));
  top.position.z = .0225; g.add(top);
  g.traverse(o => { if (o.isMesh) o.userData = { tipo: 'boton', fn, cuerpo: g }; });
  clicables.push(g); return g;
}
function rotulo(txt, w, h, x, y, color = '#C9D6E6', tam = 40) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, txt, { w: 1024, h: Math.max(32, Math.round(1024 * h / w)), tam, color }), transparent: true }));
  p.position.set(x, y, .003); return p;
}

async function construir() {
  const cont = $('#escena');
  if (!document.createElement('canvas').getContext('webgl2')) {
    cont.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:40px;color:#9DB2CC;font-size:20px;line-height:1.5">Este navegador no tiene WebGL2: la cabina 3D no se puede mostrar.<br>El teclado sigue funcionando (↑, ←/→, Shift + A/B/X/Y, C, Q/E, L). Use Chrome o Firefox actualizados.</div>';
    return;
  }
  render = new THREE.WebGLRenderer({ antialias: true });
  render.setPixelRatio(Math.min(2, devicePixelRatio));
  render.toneMapping = THREE.ACESFilmicToneMapping; render.outputColorSpace = THREE.SRGBColorSpace; render.autoClear = false;
  cont.appendChild(render.domElement);
  escena = new THREE.Scene(); escena.fog = new THREE.Fog(0x1a2a3a, 40, 260);
  entorno(render, escena);
  cam = new THREE.PerspectiveCamera(64, 1, .02, 1200); cam.position.set(0, 1.2, .1); cam.lookAt(.35, .8, -2);

  // ---- exterior: cielo al atardecer, montañas, carretera y postes ----
  mundo = new THREE.Group(); escena.add(mundo);
  mundo.add(cielo()); mundo.add(montanas());
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat(0x16241c, { roughness: 1, metalness: 0 })); suelo.rotation.x = -Math.PI / 2; suelo.position.y = -.01; mundo.add(suelo);
  carretera = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 400), new THREE.MeshStandardMaterial({ map: asfalto(), roughness: .85 }));
  carretera.rotation.x = -Math.PI / 2; carretera.position.set(-1.5, 0, -195); mundo.add(carretera);
  for (let i = 0; i < 30; i++) [-5.6, 2.6].forEach(x => {
    const p = new THREE.Group();
    const palo = new THREE.Mesh(new THREE.BoxGeometry(.1, .9, .1), mat(0xdddddd)); palo.position.y = .45; p.add(palo);
    const ref = new THREE.Mesh(new THREE.BoxGeometry(.11, .12, .02), mat(0xFFB300, { emissive: 0xFFB300, emissiveIntensity: .6 })); ref.position.set(0, .78, .05); p.add(ref);
    p.position.set(x, 0, -i * 10); mundo.add(p); postes.push(p);
  });
  escena.add(new THREE.HemisphereLight(0x9fb8e0, 0x1a1408, .9));
  const sol = new THREE.DirectionalLight(0xffc27a, 1.6); sol.position.set(-30, 18, -60); escena.add(sol);
  const relleno = new THREE.PointLight(0xffffff, .8, 3, 1.5); relleno.position.set(.3, 1.4, -.3); escena.add(relleno);

  // ---- capó con logotipo y faros que alumbran la carretera ----
  const pintura = new THREE.MeshPhysicalMaterial({ color: 0x0B3D7A, metalness: .65, roughness: .25, clearcoat: 1, clearcoatRoughness: .06 });
  const capo = new THREE.Mesh(new THREE.BoxGeometry(1.86, .05, 2.1), pintura); capo.position.set(.4, .86, -2.02); capo.rotation.x = .045; escena.add(capo);
  [-.5, 1.3].forEach(x => { const al = new THREE.Mesh(new THREE.BoxGeometry(.18, .1, 2.0), pintura); al.position.set(x, .9, -2.0); al.rotation.x = .045; escena.add(al); });
  const logo = await cargarImagen('img/logo_ucuenca_blanco.png');
  if (logo) { const t = new THREE.Texture(logo); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; const p = new THREE.Mesh(new THREE.PlaneGeometry(.75, .75 * logo.height / logo.width), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .9 })); p.rotation.x = -Math.PI / 2 + .045; p.position.set(.4, .89, -2.2); escena.add(p); }
  [-.25, 1.05].forEach(x => {
    const f = new THREE.SpotLight(0xfff1d0, 0, 70, .42, .5, 1.3); f.position.set(x, .7, -3.05); f.target.position.set(x - .3, 0, -22);
    escena.add(f); escena.add(f.target); focos.push(f);
  });

  // ---- habitáculo ----
  const negro = mat(0x14181e, { roughness: .8 }), gris = mat(0x2a313b, { roughness: .7 }), cuero = mat(0x8a1a12, { roughness: .55 });
  const salp = new THREE.Mesh(new THREE.BoxGeometry(2.3, .46, .46), negro); salp.position.set(.4, .72, -.9); escena.add(salp);
  const filo = new THREE.Mesh(new THREE.BoxGeometry(2.3, .012, .012), mat(ORO, { metalness: .8, emissive: 0x332600 })); filo.position.set(.4, .79, -.672); escena.add(filo);
  const costura = new THREE.Mesh(new THREE.BoxGeometry(2.3, .006, .006), mat(ROJO)); costura.position.set(.4, .952, -.69); escena.add(costura);
  const visera = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .3, 32, 1, true, -Math.PI / 2, Math.PI), negro);
  visera.rotation.set(Math.PI / 2, 0, 0); visera.position.set(0, .97, -.86); visera.scale.set(1, 1, .45); escena.add(visera);
  const cuadro = new THREE.Mesh(new THREE.PlaneGeometry(.6, .234), new THREE.MeshBasicMaterial({ map: CL.t, toneMapped: false }));
  cuadro.position.set(0, 1.0, -.84); cuadro.rotation.x = -.2; escena.add(cuadro);
  volante = crearVolante(logo); volante.position.set(0, .93, -.5); volante.rotation.x = -.38; escena.add(volante);
  escena.add(barra([0, .9, -.52], [0, .82, -.78], .03, gris));
  // mando de luces
  perillaLuz = new THREE.Group(); perillaLuz.position.set(-.36, .78, -.668); perillaLuz.rotation.order = 'YXZ'; perillaLuz.rotation.y = .3; perillaLuz.rotation.x = -.15;
  const pm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .04, 36), mat(0x30363f, { metalness: .6 })); pm.rotation.x = Math.PI / 2; perillaLuz.add(pm);
  const pcap = new THREE.Mesh(new THREE.CircleGeometry(.04, 36), new THREE.MeshStandardMaterial({ color: 0x1b2635, emissive: 0x3B82F6, emissiveIntensity: 0 })); pcap.position.z = .021; perillaLuz.add(pcap);
  perillaLuz.add(rotulo(['LUCES · L'], .14, .03, 0, -.068, '#C9D6E6', 60));
  perillaLuz.userData.cap = pcap;
  perillaLuz.traverse(o => { if (o.isMesh) o.userData = { tipo: 'boton', fn: () => toque('L'), cuerpo: perillaLuz }; }); clicables.push(perillaLuz); escena.add(perillaLuz);
  // pantalla central sobre el salpicadero
  const pantalla = new THREE.Group(); pantalla.position.set(.7, 1.04, -.8); pantalla.rotation.order = 'YXZ'; pantalla.rotation.y = -.34; pantalla.rotation.x = -.12;
  pantalla.add(new THREE.Mesh(new THREE.BoxGeometry(.46, .2, .025), mat(0x0b1626, { metalness: .5, roughness: .3 })));
  const mp = new THREE.Mesh(new THREE.BoxGeometry(.47, .21, .015), mat(ORO, { metalness: .8, emissive: 0x221a00 })); mp.position.z = -.008; pantalla.add(mp);
  const pant = new THREE.Mesh(new THREE.PlaneGeometry(.44, .181), new THREE.MeshBasicMaterial({ map: PZ.t, toneMapped: false })); pant.position.z = .0135; pantalla.add(pant);
  escena.add(pantalla);
  escena.add(barra([.7, .95, -.84], [.7, 1.0, -.82], .02, gris));
  // botonera empotrada en la cara del salpicadero, a la derecha del volante, orientada al conductor
  const con = new THREE.Group(); con.position.set(.72, .79, -.565);   // adelantada: al girar hacia el conductor, el borde izquierdo no entra en el salpicadero con.rotation.order = 'YXZ'; con.rotation.y = -.34; con.rotation.x = -.2;
  con.add(new THREE.Mesh(new THREE.BoxGeometry(.54, .32, .02), mat(0x0b1626, { metalness: .4, roughness: .4 })));
  const marco = new THREE.Mesh(new THREE.BoxGeometry(.56, .34, .012), mat(ORO, { metalness: .8, emissive: 0x221a00 })); marco.position.z = -.006; con.add(marco);
  const fila = (y, txt, col, defs) => {
    const r = rotulo(txt, .5, .02, 0, y + .04, col, 30); r.position.z = .011; con.add(r);
    defs.forEach(([e, s, c, fn], i) => { const b = boton(e, s, c, fn, .026); b.position.set(-.205 + i * (.41 / (defs.length - 1)), y, .01); con.add(b); });
  };
  const etq = ['DI', 'DD', 'TI', 'TD'];
  fila(.083, 'DESBLOQUEAR · Shift der.', '#FFCC00', [...etq.map((e, i) => [e, PT[i], ORO, () => acciones.desbloquear(i)]), ['TODAS', '', ORO, acciones.desbloquearTodas]]);
  fila(-.017, 'BLOQUEAR · Shift izq.', '#C9D6E6', [...etq.map((e, i) => [e, PT[i], 0xE8EEF6, () => acciones.bloquear(i)]), ['TODAS', '', ROJO, acciones.bloquearTodas]]);
  fila(-.117, 'CAPOTA · VENTANAS · LUCES', '#9DB2CC', [['CAP.', 'C', 0x0B3D7A, () => toque('C')], ['V.IZQ', 'Q', 0x0B3D7A, () => toque('Q')], ['V.DER', 'E', 0x0B3D7A, () => toque('E')], ['LUZ', 'L', 0x0B3D7A, () => toque('L')]]);
  escena.add(con);
  // parabrisas, pilares y retrovisor
  const pil = mat(0x1d232c, { roughness: .7 });
  escena.add(barra([-.74, .95, -.95], [-.63, 1.56, -.42], .022, pil)); escena.add(barra([1.54, .95, -.95], [1.43, 1.56, -.42], .022, pil));
  escena.add(barra([-.66, 1.56, -.42], [1.46, 1.56, -.42], .04, pil));
  escena.add(quad([[-.74, .95, -.95], [1.54, .95, -.95], [1.43, 1.56, -.42], [-.63, 1.56, -.42]], new THREE.MeshPhysicalMaterial({ color: 0xa8c8ff, transparent: true, opacity: .07, roughness: .02, metalness: 0, side: THREE.DoubleSide, depthWrite: false })));
  const espejo = new THREE.Mesh(new THREE.BoxGeometry(.2, .055, .015), mat(0x9fb3c8, { metalness: 1, roughness: .05 })); espejo.position.set(.38, 1.5, -.55); espejo.rotation.y = .25; escena.add(espejo);
  escena.add(barra([.38, 1.56, -.5], [.38, 1.53, -.54], .006, pil));
  // techo de lona (se retira al abrir la capota)
  forro = new THREE.Group(); escena.add(forro);
  const lona = new THREE.Mesh(new THREE.BoxGeometry(2.2, .02, 1.6), mat(0x3a3f47, { roughness: 1 })); lona.position.set(.4, 1.58, .38); forro.add(lona);
  [.1, .6].forEach(z => { const a = new THREE.Mesh(new THREE.BoxGeometry(2.2, .03, .03), mat(0x9aa3ad, { metalness: .8 })); a.position.set(.4, 1.56, z); forro.add(a); });
  // puertas con ventanillas que bajan (trama de ventanas)
  const vid = new THREE.MeshPhysicalMaterial({ color: 0xb0d0ff, transparent: true, opacity: .16, roughness: .03, side: THREE.DoubleSide, depthWrite: false });
  const puerta = (x, sx) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.06, .64, 1.5), negro); p.position.set(x, .65, -.05); escena.add(p);
    const apoyo = new THREE.Mesh(new THREE.BoxGeometry(.12, .05, .6), cuero); apoyo.position.set(x - sx * .06, .82, .05); escena.add(apoyo);
    const borde = new THREE.Mesh(new THREE.BoxGeometry(.07, .02, 1.5), mat(ORO, { metalness: .8, emissive: 0x221a00 })); borde.position.set(x, .975, -.05); escena.add(borde);
    const v = quad([[x + sx * .012, .97, -.88], [x + sx * .012, .97, .62], [x + sx * .012, 1.52, .62], [x + sx * .012, 1.52, -.46]], vid); escena.add(v);
    return v;
  };
  vIzq = puerta(-.8, -1); vDer = puerta(1.6, 1);
  const as = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .1), cuero); as.position.set(.95, .95, .25); as.rotation.x = -.15; escena.add(as);

  // ---- pedales (recuadro inferior derecho, vista del reposapiés) ----
  pedalEsc = new THREE.Scene(); pedalEsc.environment = escena.environment;
  pedalEsc.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2230, 2.2));
  const dl = new THREE.DirectionalLight(0xffffff, 2.5); dl.position.set(1.5, 3, 2.5); pedalEsc.add(dl);
  const dl2 = new THREE.DirectionalLight(0xFFCC00, .8); dl2.position.set(-2, 1.5, 1); pedalEsc.add(dl2);
  pedalCam = new THREE.PerspectiveCamera(40, 250 / 190, .1, 50); pedalCam.position.set(-.1, 1.75, 2.1); pedalCam.lookAt(-.14, .12, -.15);
  const alfombra = new THREE.Mesh(new THREE.BoxGeometry(2.0, .04, 1.9), mat(0x262c36, { roughness: 1 })); alfombra.position.y = -.08; pedalEsc.add(alfombra);
  const pedalFn = (x, ancho, largo, col, rot) => {
    const g = new THREE.Group(); g.position.set(x, .02, .5); pedalEsc.add(g);
    const brazo = new THREE.Mesh(new THREE.BoxGeometry(.06, .05, largo * .5), mat(0x3a414c, { metalness: .6, roughness: .4 })); brazo.position.set(0, .03, -largo * .25); g.add(brazo);
    const placa = new THREE.Mesh(new THREE.BoxGeometry(ancho, .05, largo * .55), mat(col, { metalness: .7, roughness: .25 })); placa.position.set(0, .07, -largo * .72); g.add(placa);
    for (let k = 0; k < 5; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(ancho * .8, .025, .04), mat(0x1c2027)); r.position.set(0, .1, -largo * .5 - k * largo * .1); g.add(r); }
    g.rotation.x = rot; return g;
  };
  pedalFn(-.55, .42, 1.1, 0x9aa3ad, .42);                        // freno (solo referencia)
  pedalPiv = pedalFn(.25, .3, 1.3, 0xd9dee5, .5);                // acelerador: en reposo arriba
  const tagP = new THREE.Mesh(new THREE.PlaneGeometry(.75, .22), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, ['ACELERAR', '↑ o clic mantenido'], { w: 512, h: 150, tam: 62, sub: '#FFCC00' }), transparent: true }));
  tagP.rotation.x = -Math.PI / 2; tagP.position.set(.25, -.05, .82); pedalEsc.add(tagP);
  const tagF = new THREE.Mesh(new THREE.PlaneGeometry(.5, .14), new THREE.MeshBasicMaterial({ map: texturaTexto(THREE, 'freno', { w: 512, h: 140, tam: 70, color: '#9DB2CC' }), transparent: true }));
  tagF.rotation.x = -Math.PI / 2; tagF.position.set(-.55, -.05, .78); pedalEsc.add(tagF);

  const ajustar = () => { const b = cont.getBoundingClientRect(); render.setSize(b.width, b.height, false); cam.aspect = b.width / b.height; cam.updateProjectionMatrix(); };
  new ResizeObserver(ajustar).observe(cont); ajustar();

  // ---- interacción ----
  const rc = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const tocar = (e) => {
    const b = cont.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    const R = { x: 24, y: b.height - 18 - 190, w: 250, h: 190 };
    if (px >= R.x && px <= R.x + R.w && py >= R.y && py <= R.y + R.h) {
      ptr.set((px - R.x) / R.w * 2 - 1, -((py - R.y) / R.h) * 2 + 1); rc.setFromCamera(ptr, pedalCam);
      return rc.intersectObject(pedalPiv, true).length ? { tipo: 'pedal' } : null;
    }
    ptr.set(px / b.width * 2 - 1, -(py / b.height) * 2 + 1); rc.setFromCamera(ptr, cam);
    const h = rc.intersectObjects([zonaVol, ...clicables], true)[0];
    if (!h) return null;
    if (h.object === zonaVol) return { tipo: 'volante', lado: volante.worldToLocal(h.point.clone()).x < 0 ? 'LEFT' : 'RIGHT' };
    return h.object.userData.tipo ? h.object.userData : null;
  };
  let activo = null;
  render.domElement.addEventListener('pointermove', (e) => render.domElement.classList.toggle('mano', !!tocar(e)));
  render.domElement.addEventListener('pointerdown', (e) => {
    window.focus(); const t = tocar(e); if (!t) return;
    render.domElement.setPointerCapture(e.pointerId);
    if (t.tipo === 'volante') { activo = t.lado; pulsar(activo, true); }
    else if (t.tipo === 'pedal') { activo = 'UP'; pulsar('UP', true); }
    else if (t.tipo === 'boton') { const c = t.cuerpo; c.position.z -= .008; setTimeout(() => c.position.z += .008, 150); t.fn(); }
  });
  const soltar = () => { if (activo) { pulsar(activo, false); activo = null; } };
  render.domElement.addEventListener('pointerup', soltar); render.domElement.addEventListener('pointercancel', soltar);

  // ---- bucle ----
  let t0 = performance.now(), giro = 0, ped = .5, guinada = 0, capT = 0, vI = 0, vD = 0;
  const ciclo = (t) => {
    const dt = Math.min(.05, (t - t0) / 1000); t0 = t;
    leerMando();
    const vel = estado.mph * .44704;                               // m/s
    carretera.material.map.offset.y += vel * dt / 10;              // 10 m por repetición de la textura
    postes.forEach(p => { p.position.z += vel * dt; if (p.position.z > 8) p.position.z -= 300; });
    const objGiro = estado.volante * Math.PI / 180; giro += (objGiro - giro) * Math.min(1, dt * 12); volInt.rotation.z = giro;
    const objG = -estado.volante / 540 * .22 * Math.min(1, estado.mph / 15); guinada += (objG - guinada) * Math.min(1, dt * 2); mundo.rotation.y = guinada;
    ped += ((estado.throttle > 0 ? .08 : .5) - ped) * Math.min(1, dt * 10); pedalPiv.rotation.x = ped;   // pisado: casi plano
    capT += (estado.capota / 100 - capT) * Math.min(1, dt * 6); forro.position.set(0, capT * .25, capT * 1.9); forro.visible = capT < .98;
    vI += (estado.ventanas[0] / 100 - vI) * Math.min(1, dt * 8); vIzq.position.y = -.55 * vI;
    vD += (estado.ventanas[1] / 100 - vD) * Math.min(1, dt * 8); vDer.position.y = -.55 * vD;
    const W = render.domElement.clientWidth, H = render.domElement.clientHeight;
    render.setScissorTest(false); render.setViewport(0, 0, W, H); render.setClearColor(0x000000, 1); render.clear(); render.render(escena, cam);
    render.clearDepth(); render.setScissorTest(true);
    render.setScissor(24, 18, 250, 190); render.setViewport(24, 18, 250, 190);
    render.setClearColor(0x16263d, 1); render.clear(); render.render(pedalEsc, pedalCam);
    requestAnimationFrame(ciclo);
  };
  requestAnimationFrame(ciclo);
}

function aplicar(s) {
  estado = { ...estado, ...s };
  $('#mph').innerHTML = `${Math.round(s.mph)}<small>mph · ${Math.round(s.mph / 0.6213751)} km/h</small>`;
  $('#iAcel').classList.toggle('on', s.throttle > 0);
  $('#iIzq').classList.toggle('on', !!(s.signal & 1)); $('#iDer').classList.toggle('on', !!(s.signal & 2));
  $('#iL').classList.toggle('on', !!s.lock); $('#iR').classList.toggle('on', !!s.unlock);
  $('#iLuz').classList.toggle('on', !!s.luces); $('#iCap').classList.toggle('on', s.capota > 0);
  dibujarCuadro(estado); dibujarPantalla(estado);
  focos.forEach(f => { f.intensity = s.luces ? 120 : 0; });
  if (perillaLuz) perillaLuz.userData.cap.material.emissiveIntensity = s.luces ? 2.5 : 0;
}

(async () => {
  $('#ayudaBtn').onclick = () => { const t = $('#teclas'); t.classList.toggle('oculta'); $('#ayudaBtn').textContent = t.classList.contains('oculta') ? 'Teclas ▸' : 'Teclas ▾'; };
  const inf = await info();
  chipsSesion($('#chips'), inf, inf.difficulty !== undefined ? `<span class="chip">dificultad <b>${inf.difficulty}</b></span>` : '');
  $('#trf').textContent = inf.trafico === false ? 'desactivado (-X)' : 'sample-can.log en bucle';
  await document.fonts.ready;
  dibujarCuadro(estado); dibujarPantalla(estado);
  await construir();
  escuchar(aplicar, marcarConexion);
})();
