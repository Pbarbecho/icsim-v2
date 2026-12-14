"""Servidor web mínimo (biblioteca estándar): archivos estáticos, eventos SSE y POST de control."""
import json
import mimetypes
import os
import queue
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("model/gltf-binary", ".glb")


class Difusor:
    """Reparte el estado a los navegadores conectados (Server-Sent Events)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._clientes = set()
        self.ultimo = None

    def suscribir(self):
        q = queue.Queue(maxsize=50)
        with self._lock:
            self._clientes.add(q)
        if self.ultimo is not None:
            q.put_nowait(self.ultimo)
        return q

    def baja(self, q):
        with self._lock:
            self._clientes.discard(q)

    def publicar(self, obj):
        msg = json.dumps(obj, separators=(",", ":"))
        self.ultimo = msg
        with self._lock:
            cl = list(self._clientes)
        for q in cl:
            try:
                q.put_nowait(msg)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(msg)
                except queue.Empty:
                    pass


def servir(puerto, pagina, difusor, al_recibir=None, info=None, host="127.0.0.1"):
    """Arranca el servidor en un hilo. pagina: archivo HTML de web/ que se sirve en «/»."""

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _enviar(self, code, cuerpo, tipo):
            self.send_response(code)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(cuerpo)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(cuerpo)

        def do_GET(self):
            ruta = self.path.split("?")[0]
            if ruta == "/eventos":
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                q = difusor.suscribir()
                try:
                    while True:
                        try:
                            msg = q.get(timeout=10)
                            self.wfile.write(f"data: {msg}\n\n".encode())
                        except queue.Empty:
                            self.wfile.write(b": latido\n\n")
                        self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass
                finally:
                    difusor.baja(q)
                return
            if ruta == "/info":
                return self._enviar(200, json.dumps(info or {}).encode(), "application/json")
            if ruta == "/":
                ruta = "/" + pagina
            f = os.path.normpath(os.path.join(WEB, ruta.lstrip("/")))
            if not f.startswith(WEB) or not os.path.isfile(f):
                return self._enviar(404, b"no encontrado", "text/plain")
            with open(f, "rb") as fh:
                self._enviar(200, fh.read(), mimetypes.guess_type(f)[0] or "application/octet-stream")

        def do_HEAD(self):
            ruta = self.path.split("?")[0]
            ruta = "/" + pagina if ruta == "/" else ruta
            f = os.path.normpath(os.path.join(WEB, ruta.lstrip("/")))
            ok = f.startswith(WEB) and os.path.isfile(f)
            self.send_response(200 if ok else 404)
            if ok:
                self.send_header("Content-Type", mimetypes.guess_type(f)[0] or "application/octet-stream")
                self.send_header("Content-Length", str(os.path.getsize(f)))
            self.end_headers()

        def do_POST(self):
            if self.path != "/control" or al_recibir is None:
                return self._enviar(404, b"", "text/plain")
            n = int(self.headers.get("Content-Length", 0) or 0)
            try:
                al_recibir(json.loads(self.rfile.read(n) or b"{}"))
            except (ValueError, TypeError):
                return self._enviar(400, b"", "text/plain")
            self._enviar(204, b"", "text/plain")

    srv = ThreadingHTTPServer((host, puerto), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
