"""Línea de órdenes idéntica a la de ICSim: mismas opciones (getopt), mismos mensajes y códigos de salida.

  icsim    [options] <can>   -r  -s <seed>  -d  -m <model>
  controls [options] <can>   -s <seed>  -l <0-2>  -t <file>  -m <model>  -X  -d

Opciones propias de ICSim V2 (largas, para no chocar con las originales):
  --puerto N     puerto web local (icsim 8081, controls 8082)
  --no-abrir     no abrir el navegador
  --sin-extras   controls: no enviar las tramas propias de V2 (capota 0x2C0, ventanas 0x3A2,
                 luces 0x1A6, volante 0x0A0): tráfico idéntico al del controls original
"""
import getopt
import os
import signal
import sys
import time
import webbrowser

from .servidor import Difusor, servir

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(RAIZ, "data")


def _esperar(limpieza=None):
    signal.signal(signal.SIGTERM, lambda *a: sys.exit(0))
    try:
        while True:
            time.sleep(3600)
    except (KeyboardInterrupt, SystemExit):
        if limpieza:
            limpieza()


def _abrir(url, no_abrir):
    print(f"Interfaz: {url}")
    if not no_abrir:
        try:
            webbrowser.open(url)
        except Exception:
            pass


def usage_icsim(msg=None):
    if msg:
        print(msg)
    print("Usage: icsim [options] <can>")
    print("\t-r\trandomize IDs")
    print("\t-s\tseed value")
    print("\t-d\tdebug mode")
    print("\t-m\tmodel NAME  (Ex: -m bmw)")
    print("\t--puerto N\tpuerto web (ICSim V2, por defecto 8081)")
    print("\t--no-abrir\tno abrir el navegador (ICSim V2)")
    sys.exit(1)


def usage_controls(msg=None):
    if msg:
        print(msg)
    print("Usage: controls [options] <can>")
    print("\t-s\tseed value from IC")
    print("\t-l\tdifficulty level. 0-2 (default: 1)")
    print("\t-t\ttraffic file to use for bg CAN traffic")
    print("\t-m\tModel (Ex: -m bmw)")
    print("\t-X\tDisable background CAN traffic.  Cheating if doing RE but needed if playing on a real CANbus")
    print("\t-d\tdebug mode")
    print("\tC · Q/E · L\tcapota 0x2C0 · ventanas del. 0x3A2 · luces 0x1A6 (teclas propias de ICSim V2)")
    print("\t← / →\t\tademás del intermitente, giran el volante: ángulo en 0x0A0 (ICSim V2)")
    print("\t--sin-extras\tno enviar esas tres tramas: tráfico idéntico al original (ICSim V2)")
    print("\t--puerto N\tpuerto web (ICSim V2, por defecto 8082)")
    print("\t--no-abrir\tno abrir el navegador (ICSim V2)")
    sys.exit(1)


def _atoi(s):
    """atoi() de C: dígitos iniciales con signo opcional; 0 si no hay número."""
    s, n = s.strip(), ""
    for i, ch in enumerate(s):
        if ch.isdigit() or (i == 0 and ch in "+-"):
            n += ch
        else:
            break
    try:
        return int(n)
    except ValueError:
        return 0


def main_icsim(argv=None):
    from .bus import BusSocketCAN
    from .motores import Tablero
    from .protocolo import ConfigIC
    try:
        opts, args = getopt.getopt(sys.argv[1:] if argv is None else argv, "rs:dm:h?", ["puerto=", "no-abrir"])
    except getopt.GetoptError:
        usage_icsim()
    randomize = debug = no_abrir = False
    seed, model, puerto = 0, None, 8081
    for o, v in opts:
        if o == "-r": randomize = True
        elif o == "-s": seed = _atoi(v)
        elif o == "-d": debug = True
        elif o == "-m": model = v
        elif o == "--puerto": puerto = int(v)
        elif o == "--no-abrir": no_abrir = True
        else: usage_icsim()
    if not args:
        usage_icsim("You must specify at least one can device")
    if seed and randomize:
        usage_icsim("You can not specify a seed value AND randomize the seed")
    bus = BusSocketCAN(args[0])
    if randomize:
        seed = int(time.time()) & 0x7FFFFFFF
    cfg = ConfigIC(seed, None if seed else model)
    if seed:
        print(f"Seed: {seed}")
        try:
            with open("/tmp/icsim_seed.txt", "w") as fh:
                fh.write(f"{seed}\n")
        except OSError:
            pass
    d = Difusor()
    Tablero(bus, cfg, d, debug).arrancar()
    servir(puerto, "tablero.html", d, info={"rol": "icsim", "interfaz": bus.interfaz, "seed": seed, "model": cfg.model})
    _abrir(f"http://127.0.0.1:{puerto}/", no_abrir)
    _esperar()


def main_controls(argv=None):
    from .bus import BusSocketCAN
    from .motores import Controles, TraficoFondo
    from .protocolo import ConfigControles, DEFAULT_DIFFICULTY
    try:
        opts, args = getopt.getopt(sys.argv[1:] if argv is None else argv, "Xdl:s:t:m:h?", ["puerto=", "no-abrir", "sin-extras", "sin-capota"])
    except getopt.GetoptError:
        usage_controls()
    difficulty, seed, model, debug, play, no_abrir, puerto = DEFAULT_DIFFICULTY, 0, None, False, True, False, 8082
    capota = True
    traffic = os.path.join(DATA_DIR, "sample-can.log")
    for o, v in opts:
        if o == "-l": difficulty = _atoi(v)
        elif o == "-s": seed = _atoi(v)
        elif o == "-t": traffic = v
        elif o == "-d": debug = True
        elif o == "-m": model = v
        elif o == "-X": play = False
        elif o == "--puerto": puerto = int(v)
        elif o == "--no-abrir": no_abrir = True
        elif o in ("--sin-extras", "--sin-capota"): capota = False
        else: usage_controls()
    if not args:
        usage_controls("You must specify at least one can device")
    if not os.path.exists(traffic):
        usage_controls(f"CAN Traffic file not found: {traffic}\n")
    bus = BusSocketCAN(args[0])
    cfg = ConfigControles(seed, difficulty, model)
    if seed:
        print(f"Seed: {seed}")
    fondo = None
    if play:
        fondo = TraficoFondo(bus, traffic)
        fondo.arrancar()
    d = Difusor()
    c = Controles(bus, cfg, d, debug, capota)
    c.arrancar()
    servir(puerto, "controles.html", d, al_recibir=c.evento,
           info={"rol": "controls", "interfaz": bus.interfaz, "seed": seed, "difficulty": difficulty, "model": model, "trafico": play})
    _abrir(f"http://127.0.0.1:{puerto}/", no_abrir)
    _esperar(fondo.detener if fondo else None)


def main_demo(argv=None):
    """Tablero y controles en un proceso, con bus en memoria (sin Linux). Acepta -s, -l, -m, -X, -d."""
    from .bus import BusMemoria
    from .motores import Controles, Tablero, TraficoFondo
    from .protocolo import ConfigControles, ConfigIC, DEFAULT_DIFFICULTY
    opts, _ = getopt.getopt(sys.argv[1:] if argv is None else argv, "Xdl:s:m:", ["puerto=", "no-abrir", "sin-extras", "sin-capota"])
    o = dict(opts)
    seed, model = _atoi(o.get("-s", "0")), o.get("-m")
    puerto, no_abrir = int(o.get("--puerto", 8081)), "--no-abrir" in o
    bus = BusMemoria("demo")
    print("ICSim V2 · demostración con bus en memoria (candump/SavvyCAN no ven estas tramas)")
    d1, d2 = Difusor(), Difusor()
    Tablero(bus.puerto(), ConfigIC(seed, None if seed else model), d1, "-d" in o).arrancar()
    p2 = bus.puerto()
    if "-X" not in o:
        TraficoFondo(p2, os.path.join(DATA_DIR, "sample-can.log"), usar_canplayer=False).arrancar()
    c = Controles(p2, ConfigControles(seed, _atoi(o.get("-l", str(DEFAULT_DIFFICULTY))), model), d2, "-d" in o, not ({"--sin-extras", "--sin-capota"} & set(o)))
    c.arrancar()
    servir(puerto, "tablero.html", d1, info={"rol": "icsim", "interfaz": "demo", "seed": seed, "model": model})
    servir(puerto + 1, "controles.html", d2, al_recibir=c.evento, info={"rol": "controls", "interfaz": "demo", "seed": seed})
    _abrir(f"http://127.0.0.1:{puerto}/", no_abrir)
    _abrir(f"http://127.0.0.1:{puerto + 1}/", no_abrir)
    _esperar()
