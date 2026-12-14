"""Protocolo de ICSim (OpenGarages), reproducido línea a línea de icsim.c y controls.c.

Por defecto: puertas 0x19B (byte 2, bits 0-3 = del. izq., del. der., tras. izq., tras. der.;
bit en 1 = BLOQUEADA), direccionales 0x188 (byte 0: bit 0 izquierda, bit 1 derecha),
velocidad 0x244 (bytes 3-4, big-endian, km/h x 100). Modelo bmw: velocidad en 0x1B4, byte 0.

La semilla se procesa con el mismo generador que glibc (srand/rand), así que una semilla
produce exactamente los mismos ID, posiciones y longitudes que el ICSim original: se pueden
mezclar programas originales y de ICSim V2 en el mismo bus.

Extensiones de ICSim V2 (no existen en el original, que simplemente las ignora):
  capota        ID 0x2C0, 2 bytes, cada 100 ms: byte 0 = estado (0 cerrada, 1 abriendo,
                2 abierta, 3 cerrando), byte 1 = posición 0-100 %
  ventanas del. ID 0x3A2, 2 bytes, cada 100 ms: byte 0 = izquierda, byte 1 = derecha,
                0 = subida ... 100 = bajada
  luces del.    ID 0x1A6, 1 byte, cada 500 ms y al cambiar: bit 0 = encendidas
  volante       ID 0x0A0, 2 bytes, cada 20 ms: ángulo int16 big-endian en décimas de grado,
                positivo = giro a la izquierda, ±540° (1,5 vueltas)
Con semilla, sus ID y posiciones se derivan de generadores aparte (semilla XOR ID) para no
alterar la secuencia de rand() de los tres mensajes originales.
"""


class GlibcRand:
    """rand() de glibc (TYPE_3, generador aditivo r[i] = r[i-3] + r[i-31])."""

    def __init__(self, seed=1):
        self.srand(seed)

    def srand(self, seed):
        seed &= 0xFFFFFFFF
        if seed == 0:
            seed = 1
        r = [seed if seed < 2**31 else seed - 2**32]
        for i in range(1, 31):
            hi, lo = divmod(abs(r[i - 1]), 127773)
            if r[i - 1] < 0:                       # división entera de C (trunca hacia cero)
                hi, lo = -hi, -lo
            w = 16807 * lo - 2836 * hi
            if w < 0:
                w += 2147483647
            r.append(w)
        r = [x & 0xFFFFFFFF for x in r]
        for i in range(31, 34):
            r.append(r[i - 31])
        for i in range(34, 344):
            r.append((r[i - 31] + r[i - 3]) & 0xFFFFFFFF)
        self._r = r[-34:]                          # solo hacen falta los 34 últimos

    def rand(self):
        v = (self._r[-31] + self._r[-3]) & 0xFFFFFFFF
        self._r.append(v)
        del self._r[0]
        return v >> 1


DEFAULT_DOOR_ID, DEFAULT_DOOR_POS = 411, 2          # 0x19B
DEFAULT_SIGNAL_ID, DEFAULT_SIGNAL_POS = 392, 0      # 0x188
DEFAULT_SPEED_ID, DEFAULT_SPEED_POS = 580, 3        # 0x244
BMW_SPEED_ID, BMW_SPEED_POS = 0x1B4, 0
CAN_DOOR_LOCK = (1, 2, 4, 8)
CAN_LEFT_SIGNAL, CAN_RIGHT_SIGNAL = 1, 2
MAX_SPEED = 90.0                                     # mph, limitador de controls.c
ACCEL_RATE = 8.0                                     # s de 0 a MAX_SPEED
DEFAULT_DIFFICULTY = 1
# ---- extensiones V2: (prefijo, ID por defecto, bytes de señal) ----
EXTRAS = (("roof", 0x2C0, 2), ("win", 0x3A2, 2), ("light", 0x1A6, 1), ("steer", 0x0A0, 2))
ROOF_CERRADA, ROOF_ABRIENDO, ROOF_ABIERTA, ROOF_CERRANDO = 0, 1, 2, 3
ROOF_PERIODO_MS, ROOF_TIEMPO_S = 100, 3.0             # trama cada 100 ms; recorrido completo en 3 s
WIN_PERIODO_MS, WIN_TIEMPO_S = 100, 2.0
LIGHT_PERIODO_MS = 500
STEER_PERIODO_MS, STEER_MAX, STEER_VEL, STEER_RETORNO = 20, 540.0, 360.0, 540.0   # °, °/s


def _capota(cfg, seed):
    """Fija <x>_id, <x>_pos y <x>_len de las extensiones. Con semilla, un rand() aparte por trama."""
    ocupados = {cfg.door_id, cfg.signal_id, cfg.speed_id}
    for pre, cid, ancho in EXTRAS:
        pos = 0
        if seed:
            r = GlibcRand((seed ^ cid) & 0x7FFFFFFF or 1)
            cid = r.rand() % 2046 + 1
            while cid in ocupados:
                cid = r.rand() % 2046 + 1
            pos = r.rand() % (9 - ancho)
        ocupados.add(cid)
        setattr(cfg, pre + "_id", cid); setattr(cfg, pre + "_pos", pos); setattr(cfg, pre + "_len", pos + ancho)


def _ids_aleatorios(cfg, rnd):
    cfg.door_id = rnd.rand() % 2046 + 1
    cfg.signal_id = rnd.rand() % 2046 + 1
    cfg.speed_id = rnd.rand() % 2046 + 1
    cfg.door_pos = rnd.rand() % 9
    cfg.signal_pos = rnd.rand() % 9
    cfg.speed_pos = rnd.rand() % 8


class ConfigIC:
    """Configuración de icsim.c (receptor)."""

    def __init__(self, seed=0, model=None):
        self.seed, self.model = seed, model
        self.door_id, self.door_pos = DEFAULT_DOOR_ID, DEFAULT_DOOR_POS
        self.signal_id, self.signal_pos = DEFAULT_SIGNAL_ID, DEFAULT_SIGNAL_POS
        self.speed_id, self.speed_pos = DEFAULT_SPEED_ID, DEFAULT_SPEED_POS
        if seed:
            _ids_aleatorios(self, GlibcRand(seed))
        elif model:
            if not model.startswith("bmw"):
                print("Unknown model.  Acceptable models: bmw")
                raise SystemExit(3)
            self.speed_id, self.speed_pos = BMW_SPEED_ID, BMW_SPEED_POS
        _capota(self, seed)


class ConfigControles:
    """Configuración de controls.c (emisor), incluidas sus peculiaridades."""

    def __init__(self, seed=0, difficulty=DEFAULT_DIFFICULTY, model=None):
        self.seed, self.difficulty, self.model = seed, difficulty, model
        self.rnd = GlibcRand(1)                      # rand() sin srand equivale a srand(1)
        self.door_id, self.door_pos = DEFAULT_DOOR_ID, DEFAULT_DOOR_POS
        self.signal_id, self.signal_pos = DEFAULT_SIGNAL_ID, DEFAULT_SIGNAL_POS
        self.speed_id, self.speed_pos = DEFAULT_SPEED_ID, DEFAULT_SPEED_POS
        self.door_len = DEFAULT_DOOR_POS + 1
        self.signal_len = DEFAULT_DOOR_POS + 1       # sic en controls.c
        self.speed_len = DEFAULT_SPEED_POS + 2
        if seed:
            self.rnd.srand(seed)
            _ids_aleatorios(self, self.rnd)
            self.door_len = self.door_pos + 1
            self.signal_len = self.signal_pos + 1
            self.speed_len = self.speed_len + 2      # sic en controls.c (no usa speed_pos)
        elif model:
            if model.startswith("bmw"):
                self.speed_id, self.speed_pos = BMW_SPEED_ID, BMW_SPEED_POS
            else:
                print("Invalid model.  Valid entries are: bmw")
        if difficulty > 0:
            for k in ("door_len", "signal_len", "speed_len"):
                v = getattr(self, k)
                setattr(self, k, v + self.rnd.rand() % (8 - v) if v < 8 else 0)
        _capota(self, seed)

    def randomize_pkt(self, data, start, stop):
        if self.difficulty < 2:
            return
        for i in range(start, stop):
            if self.rnd.rand() % 3 < 1:
                data[i] = self.rnd.rand() % 255


def _map(x, in_min, in_max, out_min, out_max):
    return (x - in_min) * (out_max - out_min) / (in_max - in_min) + out_min


def angulo_aguja(mph):
    """icsim.c: angle = map(current_speed, 0, 280, 0, 180), recortado a 0-180."""
    return max(0.0, min(180.0, _map(mph, 0, 280, 0, 180)))
