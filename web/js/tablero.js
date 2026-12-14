// ICSim V2 · tablero. Solo dibuja: el estado llega del proceso «icsim», que lo calcula con las
// tramas del bus exactamente como icsim.c (velocidad en mph; aguja = map(mph, 0, 280, 0, 180°)).
import * as THREE from '../vendor/three.module.min.js';
import { info, escuchar, chipsSesion, marcarConexion, cargarImagen } from './comun.js';
import { crearCoche, crearSuelo, luces, entorno } from './coche.js';
import { crearFerrari } from './ferrari.js';

const NOMBRES = ['Delantera izquierda', 'Delantera derecha', 'Trasera izquierda', 'Trasera derecha'];
const $ = (s) => document.querySelector(s);

// ---------- velocímetro (SVG) ----------
const CX = 300, CY = 300, A0 = 135, BARRIDO = 270;
const pol = (r, a) => [CX + r * Math.cos(a * Math.PI / 180), CY + r * Math.sin(a * Math.PI / 180)];
const arco = (r, a1, a2) => { const [x1, y1] = pol(r, a1), [x2, y2] = pol(r, a2); return `M${x1} ${y1} A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
function construirVelocimetro() {
  const ang = (mph) => A0 + BARRIDO * Math.min(mph, 280) / 280;
  let s = `<defs>
    <radialGradient id="fondoG" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#0E4482"/><stop offset=".7" stop-color="#062A55"/><stop offset="1" stop-color="#021A36"/></radialGradient>
    <linearGradient id="arcoG" x1="0" x2="1"><stop offset="0" stop-color="#5FA8FF"/><stop offset=".75" stop-color="#FFCC00"/><stop offset="1" stop-color="#FF4D3D"/></linearGradient>
    <filter id="resplandor" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <circle cx="${CX}" cy="${CY}" r="282" fill="url(#fondoG)" stroke="rgba(255,255,255,.14)" stroke-width="3"/>
  <circle cx="${CX}" cy="${CY}" r="270" fill="none" stroke="#A51008" stroke-width="2" opacity=".55"/>
  <path d="${arco(236, A0, A0 + BARRIDO)}" stroke="rgba(255,255,255,.10)" stroke-width="18" fill="none" stroke-linecap="round"/>
  <path id="arcoV" d="${arco(236, A0, A0 + BARRIDO)}" stroke="url(#arcoG)" stroke-width="18" fill="none" stroke-linecap="round" pathLength="1000" stroke-dasharray="0 1000" filter="url(#resplandor)"/>
  <path d="${arco(256, ang(220), ang(280))}" stroke="#E0362A" stroke-width="6" fill="none"/>`;
  for (let v = 0; v <= 280; v += 10) {
    const a = ang(v), may = v % 20 === 0;
    const [x1, y1] = pol(may ? 250 : 255, a), [x2, y2] = pol(268, a);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${v >= 220 ? '#FF6B5E' : '#E8EEF6'}" stroke-width="${may ? 4 : 2}" stroke-linecap="round"/>`;
    if (may) { const [tx, ty] = pol(205, a); s += `<text x="${tx}" y="${ty + 8}" text-anchor="middle" font-size="24" font-weight="700" fill="${v >= 220 ? '#FF8A80' : '#F3F6FA'}" font-family="Fira Sans">${v}</text>`; }
  }
  for (let k = 0; k <= 450; k += 50) {     // escala interior en km/h
    const a = ang(k * 0.6213751), [tx, ty] = pol(158, a), [x1, y1] = pol(170, a), [x2, y2] = pol(178, a);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFCC00" stroke-width="2" opacity=".7"/><text x="${tx}" y="${ty + 5}" text-anchor="middle" font-size="14" fill="#FFCC00" opacity=".8" font-family="Fira Sans">${k}</text>`;
  }
  s += `<text x="${CX}" y="${CY - 62}" text-anchor="middle" font-size="18" letter-spacing="4" fill="#9DB2CC" font-family="Fira Sans" font-weight="700">MPH</text>
  <text x="${CX}" y="${CY - 40}" text-anchor="middle" font-size="13" letter-spacing="2" fill="#FFCC00" opacity=".8" font-family="Fira Sans">km/h</text>
  <g id="aguja" style="transition:transform .09s linear;transform-origin:${CX}px ${CY}px;transform:rotate(${A0}deg)">
    <path d="M${CX - 26} ${CY - 7} L${CX + 238} ${CY - 1.5} L${CX + 238} ${CY + 1.5} L${CX - 26} ${CY + 7} Z" fill="#FF3B2F" filter="url(#resplandor)"/>
  </g>
  <circle cx="${CX}" cy="${CY}" r="30" fill="#021A36" stroke="#FFCC00" stroke-width="5"/>
  <circle cx="${CX}" cy="${CY}" r="10" fill="#FFCC00"/>
  <text id="mphT" x="${CX}" y="${CY + 132}" text-anchor="middle" font-size="86" font-weight="800" fill="#FFFFFF" font-family="Fira Sans">0</text>
  <text x="${CX}" y="${CY + 166}" text-anchor="middle" font-size="18" letter-spacing="5" fill="#9DB2CC" font-family="Fira Sans" font-weight="600">MPH</text>
  <text x="${CX}" y="${CY + 238}" text-anchor="middle" font-size="16" letter-spacing="3" fill="#FFCC00" font-family="Fira Sans" font-weight="700">UNIVERSIDAD DE CUENCA</text>`;
  $('#velo').innerHTML = s;
}

const CANDADO = `<svg viewBox="0 0 44 44"><rect x="8" y="19" width="28" height="21" rx="4" fill="currentColor"/><path class="cand" d="M14 19 V13 a8 8 0 0 1 16 0 V19" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>`;
const ICON = {
  capota: '<svg viewBox="0 0 40 40"><path d="M4 28 H36 M8 28 C10 14 20 10 32 14 L34 28" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>',
  ventanas: '<svg viewBox="0 0 40 40"><path d="M6 30 L14 8 H34 V30 Z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path id="vl" d="M10 30 V22 H30 V30" fill="currentColor" opacity=".35"/></svg>',
  luces: '<svg viewBox="0 0 40 40"><path d="M18 6 C8 6 4 12 4 20 C4 28 8 34 18 34 Z" fill="currentColor"/><path d="M24 10 H36 M24 17 H36 M24 24 H36 M24 31 H36" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  volante: '<svg viewBox="0 0 40 40"><g id="vg"><circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="20" cy="20" r="4" fill="currentColor"/><path d="M5 20 H16 M24 20 H35 M20 24 V35" stroke="currentColor" stroke-width="3.5"/></g></svg>',
};
const ESTADO_CAPOTA = ['Cerrada', 'Abriendo', 'Abierta', 'Cerrando'];
function construirExtras() {
  // sin ID en pantalla: descubrirlos con el Sniffer es parte del taller
  const E = [['capota', 'Capota'], ['ventanas', 'Ventanas delanteras'], ['luces', 'Luces delanteras'], ['volante', 'Volante']];
  $('#extras').innerHTML = E.map(([k, n]) => `<div class="panel ex" id="ex-${k}">${ICON[k]}<div><div class="n">${n}</div><div class="e">—</div></div></div>`).join('');
}

function construirPuertas() {
  $('#puertas').innerHTML = NOMBRES.map((n, i) => `<div class="panel pu" id="pu${i}">${CANDADO}<div><div class="n">${n}</div><div class="e">Bloqueada</div></div></div>`).join('');
}

// ---------- escena 3D ----------
let coche, render, camara, escena, mph = 0;
async function construirEscena() {
  const cont = $('#escena');
  if (!document.createElement('canvas').getContext('webgl2')) {
    cont.insertAdjacentHTML('beforeend', '<div id="sin3d">Este navegador no tiene WebGL2: el vehículo 3D no se puede mostrar. Las tarjetas y el velocímetro sí funcionan. Use Chrome o Firefox actualizados y active la aceleración por hardware.</div>');
    return;
  }
  render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  render.setPixelRatio(Math.min(2, devicePixelRatio)); render.shadowMap.enabled = true; render.shadowMap.type = THREE.PCFSoftShadowMap;
  render.toneMapping = THREE.ACESFilmicToneMapping; render.outputColorSpace = THREE.SRGBColorSpace;
  cont.appendChild(render.domElement);
  escena = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(30, 1, .1, 100);
  luces(escena); entorno(render, escena); escena.add(crearSuelo());
  const logo = await cargarImagen('img/logo_ucuenca_blanco.png');
  const modelos = {}, cargando = document.getElementById('cargando');
  const usar = (m) => {
    if (coche) escena.remove(coche);
    if (!modelos[m]) {
      if (m === 'ferrari') {
        cargando.textContent = 'Cargando modelo 3D…'; cargando.classList.add('on');
        modelos[m] = crearFerrari(() => { cargando.classList.remove('on'); if (ultimo) aplicar(ultimo); },
          (motivo) => {                                   // no se pudo: aviso y descapotable UCuenca
            delete modelos.ferrari; cargando.classList.remove('on');
            const av = document.getElementById('aviso3d');
            av.innerHTML = `No se pudo cargar el modelo Ferrari (${motivo}). Se muestra el descapotable UCuenca. Pruebe a recargar con Ctrl+Shift+R o a actualizar el navegador.`;
            av.classList.add('on'); usar('ucuenca'); localStorage.setItem('icsimv2-modelo', 'ferrari');
          });
      }
      else modelos[m] = crearCoche(logo);
    }
    coche = modelos[m]; escena.add(coche); localStorage.setItem('icsimv2-modelo', m);
    document.querySelectorAll('.modelos button').forEach(b => b.classList.toggle('sel', b.dataset.m === m));
    if (ultimo) aplicar(ultimo);
  };
  document.querySelectorAll('.modelos button').forEach(b => b.addEventListener('click', () => usar(b.dataset.m)));
  usar(localStorage.getItem('icsimv2-modelo') || 'ferrari');
  let az = -0.75, el = 0.42, auto = true, arrastre = null;
  window.__vista = (a, e) => { az = a; el = e; auto = false; };
  const fijarCam = () => { const R = 8.6; camara.position.set(R * Math.cos(el) * Math.cos(az), R * Math.sin(el), R * Math.cos(el) * Math.sin(az)); camara.lookAt(0, .55, 0); };
  cont.addEventListener('pointerdown', e => { if (e.target.closest('.modelos')) return; arrastre = [e.clientX, e.clientY, az, el]; auto = false; cont.setPointerCapture(e.pointerId); });
  cont.addEventListener('pointermove', e => { if (!arrastre) return; az = arrastre[2] + (e.clientX - arrastre[0]) * .008; el = Math.max(.08, Math.min(1.2, arrastre[3] + (e.clientY - arrastre[1]) * .006)); });
  cont.addEventListener('pointerup', () => { arrastre = null; setTimeout(() => auto = true, 6000); });
  const ajustar = () => { const r = cont.getBoundingClientRect(); render.setSize(r.width, r.height, false); camara.aspect = r.width / r.height; camara.updateProjectionMatrix(); };
  new ResizeObserver(ajustar).observe(cont); ajustar();
  let t0 = performance.now();
  const ciclo = (t) => {
    const dt = Math.min(.05, (t - t0) / 1000); t0 = t;
    if (auto && !matchMedia('(prefers-reduced-motion: reduce)').matches) az += dt * .12;
    fijarCam(); coche.userData.animar(dt, mph); render.render(escena, camara);
    requestAnimationFrame(ciclo);
  };
  requestAnimationFrame(ciclo);
}

// ---------- estado ----------
let ultimo = null;
function aplicar(s) {
  ultimo = s; mph = s.mph;
  const g = document.getElementById('aguja');
  g.style.transform = `rotate(${A0 + BARRIDO * s.ang / 180}deg)`;
  document.getElementById('arcoV').setAttribute('stroke-dasharray', `${1000 * s.ang / 180} 1000`);
  $('#mphT').textContent = s.mph;
  $('#kmh').innerHTML = `${Math.round(s.mph / 0.6213751)}<small>km/h</small>`;
  $('#fps').innerHTML = `${s.fps}<small>tramas/s</small>`;
  $('#fIzq').classList.toggle('on', s.izq); $('#fDer').classList.toggle('on', s.der);
  s.puertas.forEach((b, i) => { const e = $('#pu' + i); e.classList.toggle('abierta', !b); e.querySelector('.e').textContent = b ? 'Bloqueada' : 'Desbloqueada'; });
  // extensiones de ICSim V2
  const ex = (k, txt, on) => { const e = $('#ex-' + k); e.classList.toggle('on', on); e.querySelector('.e').textContent = txt; };
  ex('capota', `${ESTADO_CAPOTA[s.capota_estado] || '—'} · ${s.capota} %`, s.capota > 0);
  ex('ventanas', `Izq. ${s.ventanas[0]} % · Der. ${s.ventanas[1]} %`, s.ventanas[0] > 0 || s.ventanas[1] > 0);
  ex('luces', s.luces ? 'Encendidas' : 'Apagadas', s.luces);
  ex('volante', `${s.volante > 0 ? '↺ ' : s.volante < 0 ? '↻ ' : ''}${Math.abs(s.volante).toFixed(0)}°`, Math.abs(s.volante) > 1);
  document.getElementById('vg').setAttribute('transform', `rotate(${-s.volante} 20 20)`);
  $('#tLuz').classList.toggle('on', s.luces);
  if (coche) {
    const u = coche.userData;
    u.fijarPuertas(s.puertas); u.fijarDireccionales(s.izq, s.der);
    u.fijarCapota(s.capota); u.fijarVentanas(s.ventanas); u.fijarLuces(s.luces); u.fijarVolante(s.volante);
  }
}

(async () => {
  construirVelocimetro(); construirPuertas(); construirExtras();
  chipsSesion($('#chips'), await info());
  await construirEscena();
  escuchar(aplicar, marcarConexion);
})();
