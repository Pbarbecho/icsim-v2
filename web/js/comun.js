// ICSim V2 · utilidades compartidas: conexión SSE con el proceso Python y datos de la sesión.
export async function info() {
  try { return await (await fetch('/info')).json(); } catch { return {}; }
}

// Escucha el estado que publica el servidor; avisa si se pierde la conexión.
export function escuchar(alRecibir, alCambiarConexion) {
  let es, t;
  const abrir = () => {
    es = new EventSource('/eventos');
    es.onopen = () => alCambiarConexion(true);
    es.onmessage = (e) => alRecibir(JSON.parse(e.data));
    es.onerror = () => { alCambiarConexion(false); es.close(); clearTimeout(t); t = setTimeout(abrir, 1500); };
  };
  abrir();
}

export function chipsSesion(el, inf, extra = '') {
  const s = inf.seed ? `<span class="chip">semilla <b>${inf.seed}</b></span>` : '';
  const m = inf.model ? `<span class="chip">modelo <b>${inf.model}</b></span>` : '';
  el.innerHTML = `<span class="chip" id="cx"><span class="pt"></span>interfaz <b>${inf.interfaz || '—'}</b></span>${s}${m}${extra}`;
}

export function marcarConexion(ok) {
  const c = document.getElementById('cx');
  if (c) { c.classList.toggle('ok', ok); c.classList.toggle('mal', !ok); }
  const d = document.querySelector('.desconectado');
  if (d) d.classList.toggle('on', !ok);
}

// Textura de texto para etiquetas en 3D
export function texturaTexto(THREE, lineas, { w = 512, h = 256, fondo = null, color = '#FFFFFF', tam = 64, peso = 700, sub = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, w, h); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = Array.isArray(lineas) ? lineas : [lineas];
  L.forEach((s, i) => {
    const f = i === 0 ? tam : Math.round(tam * 0.5);
    g.font = `${i === 0 ? peso : 500} ${f}px "Fira Sans", sans-serif`;
    if (i > 0 && sub) g.fillStyle = sub;
    g.fillText(s, w / 2, h / 2 + (i - (L.length - 1) / 2) * tam * 0.95);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function cargarImagen(src) {
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}
