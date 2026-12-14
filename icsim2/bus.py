"""Acceso al bus CAN, con la misma semántica que ICSim.

BusSocketCAN usa SocketCAN directamente (socket AF_CAN de la biblioteca estándar de Python,
solo Linux): no hace falta instalar python-can. Igual que icsim.c, la recepción acepta tramas
CAN FD (CAN_RAW_FD_FRAMES) y conserva los bytes de datos completos, también los que quedan
más allá de la longitud declarada (icsim.c los lee). Igual que controls.c, el envío usa tramas
clásicas (CAN_MTU, 16 bytes) con los 8 bytes de datos tal como estén en el búfer.

BusMemoria es un bus en memoria para demo.py (sin Linux ni vcan0).
"""
import queue
import socket
import struct
import sys
import threading

CAN_EFF_FLAG = 0x80000000
CAN_RTR_FLAG = 0x40000000
CAN_ERR_FLAG = 0x20000000
CAN_MTU, CANFD_MTU = 16, 72


class Trama:
    """can_id con sus indicadores (como struct can_frame), longitud declarada y datos en bruto."""
    __slots__ = ("can_id", "len", "datos", "fd")

    def __init__(self, can_id, length, datos, fd=False):
        self.can_id, self.len, self.fd = can_id, length, fd
        self.datos = bytes(datos).ljust(64 if fd else 8, b"\0")

    @property
    def maxdlen(self):
        return 64 if self.fd else 8

    def __repr__(self):
        n = min(self.len, self.maxdlen)
        return f"{self.can_id & 0x1FFFFFFF:03X}  [{n}]  " + " ".join(f"{b:02X}" for b in self.datos[:n])


class BusSocketCAN:
    def __init__(self, interfaz):
        if not hasattr(socket, "AF_CAN"):
            raise SystemExit("SocketCAN solo existe en Linux. Use ./demo para probar la interfaz sin Linux.")
        self.interfaz = interfaz
        try:
            self._s = socket.socket(socket.AF_CAN, socket.SOCK_RAW, socket.CAN_RAW)
        except OSError as e:
            print(f"socket: {e.strerror}  (¿falta el módulo del kernel?  sudo modprobe can_raw vcan)")
            sys.exit(1)
        print(f"Using CAN interface {interfaz}")
        try:
            self._s.setsockopt(socket.SOL_CAN_RAW, socket.CAN_RAW_FD_FRAMES, 1)
        except (AttributeError, OSError):
            pass
        try:
            self._s.bind((interfaz,))
        except OSError as e:
            pre = "SIOCGIFINDEX" if e.errno == 19 else "bind"
            print(f"{pre}: {e.strerror}  (¿existe {interfaz} y está en UP?  sudo ip link add dev {interfaz} type vcan && sudo ip link set up {interfaz})")
            sys.exit(1)

    def enviar(self, t):
        if t.len > 8:                              # controls.c: write() falla con CAN_MTU y len > 8
            print("write: Invalid argument")
            return
        try:
            self._s.send(struct.pack("=IB3x8s", t.can_id, t.len, t.datos[:8]))
        except OSError as e:
            print(f"write: {e.strerror}")

    def recibir(self):
        b = self._s.recv(CANFD_MTU)
        if len(b) == CAN_MTU:
            cid, n, d = struct.unpack("=IB3x8s", b)
            return Trama(cid, n, d)
        if len(b) == CANFD_MTU:
            cid, n, _flags, d = struct.unpack("=IBB2x64s", b)
            return Trama(cid, n, d, fd=True)
        raise SystemExit("read: incomplete CAN frame")


class BusMemoria:
    """Bus compartido en memoria: cada trama llega a todos los demás puertos."""

    def __init__(self, nombre="demo"):
        self.interfaz = nombre
        self._lock = threading.Lock()
        self._colas = []

    def puerto(self):
        return _PuertoMemoria(self)

    def _difundir(self, origen, t):
        with self._lock:
            colas = list(self._colas)
        for q in colas:
            if q is not origen:
                try:
                    q.put_nowait(t)
                except queue.Full:
                    pass


class _PuertoMemoria:
    def __init__(self, bus):
        self.bus, self.interfaz = bus, bus.interfaz
        self.q = queue.Queue(maxsize=5000)
        with bus._lock:
            bus._colas.append(self.q)

    def enviar(self, t):
        if t.len <= 8:
            self.bus._difundir(self.q, Trama(t.can_id, t.len, t.datos[:8]))

    def recibir(self):
        return self.q.get()
