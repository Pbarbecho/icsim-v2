"""Lógica de icsim.c (tablero) y controls.c (controles), reproducida función a función.

La interfaz web solo dibuja: el estado del tablero cambia únicamente con las tramas que llegan
por el bus, y los controles reciben del navegador las mismas teclas que controls.c (flechas,
Shift izquierdo y derecho, A, B, X, Y, Enter) y aplican su misma máquina de estados.
"""
import re
import shutil
import struct
import subprocess
import threading
import time

from . import protocolo as P
from .bus import Trama


def _trunc(x):
    return int(x)                                  # conversión de C a entero: trunca hacia cero


def _f32(x):
    """Redondeo a float de 32 bits, como la variable float current_speed de controls.c."""
    return struct.unpack('f', struct.pack('f', x))[0]


class Tablero:
    def __init__(self, bus, cfg, difusor, debug=False):
        self.bus, self.cfg, self.dif, self.debug = bus, cfg, difusor, debug
        self.current_speed = 0                     # mph (long en icsim.c)
        self.turn = [False, False]
        self.doors = [True] * 4                    # init_car_state(): todas bloqueadas
        self.roof_state, self.roof_pct = 0, 0      # extensiones V2: capota cerrada,
        self.win = [0, 0]                          # ventanas delanteras subidas
        self.light = False                         # luces apagadas
        self.steer = 0.0                           # volante centrado (grados, + izquierda)
        self._n, self._fps, self._t0, self._cambio = 0, 0, time.monotonic(), True

    def arrancar(self):
        threading.Thread(target=self._leer, daemon=True).start()
        threading.Thread(target=self._publicar, daemon=True).start()

    # ---- update_*_status de icsim.c ----
    def _speed(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.speed_pos + 1:
            return
        d = f.datos
        if c.model and c.model.startswith("bmw"):
            self.current_speed = _trunc((((d[c.speed_pos + 1] - 208) * 256) + d[c.speed_pos]) / 16)
        else:
            speed = (d[c.speed_pos] << 8) + d[c.speed_pos + 1]
            speed = speed // 100                   # km/h (int)
            self.current_speed = _trunc(speed * 0.6213751)
        self._cambio = True

    def _signal(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.signal_pos:
            return
        b = f.datos[c.signal_pos]
        self.turn = [bool(b & P.CAN_LEFT_SIGNAL), bool(b & P.CAN_RIGHT_SIGNAL)]
        self._cambio = True

    def _door(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.door_pos:
            return
        b = f.datos[c.door_pos]
        self.doors = [bool(b & m) for m in P.CAN_DOOR_LOCK]
        self._cambio = True

    def _roof(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.roof_pos + 2:
            return
        self.roof_state = f.datos[c.roof_pos] & 0x03
        self.roof_pct = min(100, f.datos[c.roof_pos + 1])
        self._cambio = True

    def _win(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.win_pos + 2:
            return
        self.win = [min(100, f.datos[c.win_pos]), min(100, f.datos[c.win_pos + 1])]
        self._cambio = True

    def _light(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.light_pos + 1:
            return
        self.light = bool(f.datos[c.light_pos] & 1)
        self._cambio = True

    def _steer(self, f):
        c, n = self.cfg, min(f.len, f.maxdlen)
        if n < c.steer_pos + 2:
            return
        v = (f.datos[c.steer_pos] << 8) | f.datos[c.steer_pos + 1]
        self.steer = (v - 65536 if v & 0x8000 else v) / 10.0
        self._cambio = True

    def _leer(self):
        c = self.cfg
        while True:
            f = self.bus.recibir()
            self._n += 1
            if self.debug:
                print(f"  {self.bus.interfaz}  {f!r}")
            if f.can_id == c.door_id:
                self._door(f)
            if f.can_id == c.signal_id:
                self._signal(f)
            if f.can_id == c.speed_id:
                self._speed(f)
            if f.can_id == c.roof_id:
                self._roof(f)
            if f.can_id == c.win_id:
                self._win(f)
            if f.can_id == c.light_id:
                self._light(f)
            if f.can_id == c.steer_id:
                self._steer(f)

    def _publicar(self):
        while True:
            time.sleep(1 / 30)
            ahora = time.monotonic()
            if ahora - self._t0 >= 1:
                self._fps, self._n, self._t0, self._cambio = round(self._n / (ahora - self._t0)), 0, ahora, True
            if self._cambio:
                self._cambio = False
                self.dif.publicar({"mph": self.current_speed, "ang": P.angulo_aguja(self.current_speed),
                                   "izq": self.turn[0], "der": self.turn[1], "puertas": self.doors, "fps": self._fps,
                                   "capota": self.roof_pct, "capota_estado": self.roof_state,
                                   "ventanas": self.win, "luces": self.light, "volante": self.steer})


class Controles:
    def __init__(self, bus, cfg, difusor, debug=False, capota=True):
        self.bus, self.cfg, self.dif, self.debug = bus, cfg, difusor, debug
        self.capota = capota                       # extensiones V2 (--sin-extras las desactiva)
        self.roof_state, self.roof_pct = P.ROOF_CERRADA, 0.0
        self.win_obj, self.win_pct = [0, 0], [0.0, 0.0]
        self.light = False
        self.steer = 0.0
        self._abajo = set()
        self.current_speed = 0.0                   # mph (float en controls.c)
        self.throttle = 0
        self.turning = 0
        self.door_state = 0x0F
        self.signal_state = 0
        self.lock_enabled = self.unlock_enabled = 0
        self.kk = 0
        self._lock = threading.Lock()
        self._ult = ""

    # ---- envío (send_* de controls.c) ----
    def _send(self, can_id, length, data):
        f = Trama(can_id, length, bytes(data[:8]))
        self.bus.enviar(f)
        if self.debug:
            print(f"  TX {f!r}")

    def send_lock(self, door):
        self.door_state |= door
        self._door()

    def send_unlock(self, door):
        self.door_state &= ~door & 0xFF
        self._door()

    def _door(self):
        c = self.cfg
        d = bytearray(64)
        d[c.door_pos] = self.door_state
        if c.door_pos:
            c.randomize_pkt(d, 0, c.door_pos)
        if c.door_len != c.door_pos + 1:
            c.randomize_pkt(d, c.door_pos + 1, c.door_len)
        self._send(c.door_id, c.door_len, d)

    def send_speed(self):
        c = self.cfg
        d = bytearray(64)
        if c.model and c.model.startswith("bmw"):
            b = _trunc((16 * self.current_speed) / 256) + 208
            a = _trunc(16 * self.current_speed - ((b - 208) * 256))
            d[c.speed_pos + 1], d[c.speed_pos] = b & 0xFF, a & 0xFF
            if self.current_speed == 0:
                d[c.speed_pos] = c.rnd.rand() % 80
                d[c.speed_pos + 1] = 208
        else:
            kph = _trunc((self.current_speed / 0.6213751) * 100)
            d[c.speed_pos + 1] = kph & 0xFF
            d[c.speed_pos] = (kph >> 8) & 0xFF
            if kph == 0:                           # ralentí
                d[c.speed_pos] = 1
                d[c.speed_pos + 1] = (c.rnd.rand() % 255 + 100) & 0xFF
        if c.speed_pos:
            c.randomize_pkt(d, 0, c.speed_pos)
        if c.speed_len != c.speed_pos + 2:
            c.randomize_pkt(d, c.speed_pos + 2, c.speed_len)
        self._send(c.speed_id, c.speed_len, d)

    def send_turn_signal(self):
        c = self.cfg
        d = bytearray(64)
        d[c.signal_pos] = self.signal_state
        if c.signal_pos:
            c.randomize_pkt(d, 0, c.signal_pos)
        if c.signal_len != c.signal_pos + 1:
            c.randomize_pkt(d, c.signal_pos + 1, c.signal_len)
        self._send(c.signal_id, c.signal_len, d)

    def send_roof(self):
        c = self.cfg
        d = bytearray(64)
        d[c.roof_pos] = self.roof_state
        d[c.roof_pos + 1] = int(round(self.roof_pct))
        self._send(c.roof_id, c.roof_len, d)

    def send_win(self):
        c = self.cfg
        d = bytearray(64)
        d[c.win_pos], d[c.win_pos + 1] = int(round(self.win_pct[0])), int(round(self.win_pct[1]))
        self._send(c.win_id, c.win_len, d)

    def send_light(self):
        c = self.cfg
        d = bytearray(64)
        d[c.light_pos] = 1 if self.light else 0
        self._send(c.light_id, c.light_len, d)

    def send_steer(self):
        c = self.cfg
        d = bytearray(64)
        v = int(round(self.steer * 10)) & 0xFFFF
        d[c.steer_pos], d[c.steer_pos + 1] = v >> 8, v & 0xFF
        self._send(c.steer_id, c.steer_len, d)

    def _alternar_capota(self):
        if self.roof_state in (P.ROOF_CERRADA, P.ROOF_CERRANDO):
            self.roof_state = P.ROOF_ABRIENDO
        else:
            self.roof_state = P.ROOF_CERRANDO

    # ---- teclado (SDL_KEYDOWN / SDL_KEYUP de controls.c) ----
    def tecla(self, k, abajo):
        A = (1, 2, 4, 8)
        with self._lock:
            if abajo:
                if k == "UP":
                    self.throttle = 1
                elif k == "LEFT":
                    self.turning = -1
                elif k == "RIGHT":
                    self.turning = 1
                elif k == "LSHIFT":
                    self.lock_enabled = 1
                    if self.unlock_enabled:
                        self.send_lock(15)
                elif k == "RSHIFT":
                    self.unlock_enabled = 1
                    if self.lock_enabled:
                        self.send_unlock(15)
                elif k in ("A", "B", "X", "Y"):
                    m = A["ABXY".index(k)]
                    if self.lock_enabled:
                        self.send_lock(m)
                    elif self.unlock_enabled:
                        self.send_unlock(m)
                elif self.capota and k in ("C", "Q", "E", "L") and k not in self._abajo:
                    if k == "C":                   # extensiones V2 (se ignora la autorrepetición)
                        self._alternar_capota()
                    elif k in ("Q", "E"):
                        i = 0 if k == "Q" else 1
                        self.win_obj[i] = 0 if self.win_obj[i] else 100
                    elif k == "L":
                        self.light = not self.light
                        self.send_light()
                if k in ("C", "Q", "E", "L"):
                    self._abajo.add(k)
                self._kk(k)
            else:
                if k == "UP":
                    self.throttle = -1
                elif k in ("LEFT", "RIGHT"):
                    self.turning = 0
                elif k == "LSHIFT":
                    self.lock_enabled = 0
                elif k == "RSHIFT":
                    self.unlock_enabled = 0
                elif k in ("C", "Q", "E", "L"):
                    self._abajo.discard(k)

    def _kk(self, k):
        kk = self.kk
        if k == "RETURN":
            if kk == 0xA:
                print("KK")
            kk = 0
        elif k == "UP":
            kk = kk + 1 if kk < 2 else 0
        elif k == "DOWN":
            kk = kk + 1 if 1 < kk < 4 else 0
        elif k == "LEFT":
            kk = kk + 1 if kk in (4, 6) else 0
        elif k == "RIGHT":
            kk = kk + 1 if kk in (5, 7) else 0
        elif k == "A":
            kk = kk + 1 if kk == 9 else 0
        elif k == "B":
            kk = kk + 1 if kk == 8 else 0
        else:
            kk = 0
        self.kk = kk

    def evento(self, ev):
        """Del navegador: {"tecla": "LSHIFT", "abajo": true}, o una lista de ellas en "teclas"."""
        for e in ev.get("teclas", [ev]):
            if "tecla" in e:
                self.tecla(str(e["tecla"]).upper(), bool(e.get("abajo")))

    # ---- bucle principal: checkAccel cada 10 ms, checkTurn cada 500 ms ----
    def arrancar(self):
        threading.Thread(target=self._ciclo, daemon=True).start()

    def _ciclo(self):
        rate = _f32(P.MAX_SPEED / (P.ACCEL_RATE * 100))
        t0 = time.monotonic()
        last_accel = last_turn = last_pub = last_roof = last_win = last_light = last_steer = 0
        paso_roof = 100.0 / (P.ROOF_TIEMPO_S * 1000 / P.ROOF_PERIODO_MS)
        paso_win = 100.0 / (P.WIN_TIEMPO_S * 1000 / P.WIN_PERIODO_MS)
        while True:
            now = int((time.monotonic() - t0) * 1000)      # currentTime = SDL_GetTicks()
            with self._lock:
                if now > last_accel + 10:
                    if self.throttle < 0:
                        self.current_speed = _f32(self.current_speed - rate)
                        if self.current_speed < 1:
                            self.current_speed = 0.0
                    elif self.throttle > 0:
                        self.current_speed = _f32(self.current_speed + rate)
                        if self.current_speed > P.MAX_SPEED:
                            self.current_speed = P.MAX_SPEED
                    self.send_speed()
                    last_accel = now
                if now > last_turn + 500:
                    if self.turning < 0:
                        self.signal_state ^= P.CAN_LEFT_SIGNAL
                    elif self.turning > 0:
                        self.signal_state ^= P.CAN_RIGHT_SIGNAL
                    else:
                        self.signal_state = 0
                    self.send_turn_signal()
                    last_turn = now
                if self.capota and now >= last_roof + P.ROOF_PERIODO_MS:
                    if self.roof_state == P.ROOF_ABRIENDO:
                        self.roof_pct = min(100.0, self.roof_pct + paso_roof)
                        if self.roof_pct >= 100:
                            self.roof_state = P.ROOF_ABIERTA
                    elif self.roof_state == P.ROOF_CERRANDO:
                        self.roof_pct = max(0.0, self.roof_pct - paso_roof)
                        if self.roof_pct <= 0:
                            self.roof_state = P.ROOF_CERRADA
                    self.send_roof()
                    last_roof = now
                if self.capota and now >= last_win + P.WIN_PERIODO_MS:
                    for i in (0, 1):
                        d = self.win_obj[i] - self.win_pct[i]
                        self.win_pct[i] += max(-paso_win, min(paso_win, d))
                    self.send_win()
                    last_win = now
                if self.capota and now >= last_steer + P.STEER_PERIODO_MS:
                    dt = (now - last_steer) / 1000 if last_steer else P.STEER_PERIODO_MS / 1000
                    if self.turning < 0:
                        self.steer = min(P.STEER_MAX, self.steer + P.STEER_VEL * dt)
                    elif self.turning > 0:
                        self.steer = max(-P.STEER_MAX, self.steer - P.STEER_VEL * dt)
                    else:                          # autocentrado
                        self.steer -= max(-P.STEER_RETORNO * dt, min(P.STEER_RETORNO * dt, self.steer))
                    self.send_steer()
                    last_steer = now
                if self.capota and now >= last_light + P.LIGHT_PERIODO_MS:
                    self.send_light()
                    last_light = now
                if now > last_pub + 50:
                    last_pub = now
                    self.dif.publicar({"mph": round(self.current_speed, 1), "throttle": self.throttle, "turning": self.turning,
                                       "signal": self.signal_state, "puertas": [bool(self.door_state & b) for b in P.CAN_DOOR_LOCK],
                                       "lock": self.lock_enabled, "unlock": self.unlock_enabled,
                                       "capota": round(self.roof_pct), "capota_estado": self.roof_state, "capota_on": self.capota,
                                       "ventanas": [round(v) for v in self.win_pct], "luces": self.light, "volante": round(self.steer, 1)})
            time.sleep(0.005)                       # SDL_Delay(5)


class TraficoFondo:
    """Como play_can_traffic(): canplayer -I <log> -l i <if>=can0. Sin canplayer (o en demo.py)
    reproduce el mismo archivo desde Python con la misma temporización."""

    def __init__(self, bus, archivo, usar_canplayer=True):
        self.bus, self.archivo, self.usar_canplayer = bus, archivo, usar_canplayer
        self.proc = None

    def arrancar(self):
        if self.usar_canplayer and shutil.which("canplayer"):
            self.proc = subprocess.Popen(["canplayer", "-I", self.archivo, "-l", "i", f"{self.bus.interfaz}=can0"])
            import atexit
            atexit.register(self.detener)
            return
        if self.usar_canplayer:
            print("WARNING: Could not execute canplayer. No bg data")
            return
        threading.Thread(target=self._python, daemon=True).start()

    def detener(self):
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()

    def _python(self):
        lin = re.compile(r"\((\d+\.\d+)\)\s+(\S+)\s+([0-9A-Fa-f]{3}|[0-9A-Fa-f]{8})#(R?)([0-9A-Fa-f]*)")
        tramas = []
        with open(self.archivo) as fh:
            for l in fh:
                m = lin.match(l.strip())
                if m and m.group(2) == "can0" and not m.group(4):
                    cid = int(m.group(3), 16) | (0x80000000 if len(m.group(3)) == 8 else 0)
                    d = bytes.fromhex(m.group(5)[:16])
                    tramas.append((float(m.group(1)), cid, d))
        while tramas:
            t0, w0 = tramas[0][0], time.monotonic()
            for ts, cid, d in tramas:
                esp = (ts - t0) - (time.monotonic() - w0)
                if esp > 0:
                    time.sleep(esp)
                self.bus.enviar(Trama(cid, len(d), d))
