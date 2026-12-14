# ICSim V2 · Universidad de Cuenca

Simulador de tablero sobre bus CAN con interfaz renovada (marca UCuenca, vehículo y controles en 3D),
**totalmente compatible con ICSim de OpenGarages**: mismas órdenes, mismas opciones, mismas tramas y
misma semilla. Se pueden mezclar programas originales y de ICSim V2 en el mismo `vcan0`, y todas las
técnicas del Taller 8B (Sniffer de SavvyCAN, `cansniffer`, `cansend`, Send Frames) funcionan igual.

## Descarga

```bash
git clone https://github.com/Pbarbecho/icsim-v2.git
cd icsim-v2
```

O, sin git: botón verde **Code → Download ZIP** en esta página, descomprimir y abrir una terminal
dentro de la carpeta. Si los programas pierden el permiso de ejecución al descomprimir:
`chmod +x icsim controls demo`.

## Requisitos

- Linux nativo con SocketCAN (Ubuntu 22.04 o 24.04) y `can-utils` (`sudo apt install can-utils`).
- Python 3.8 o superior. **No hay que instalar nada más**: usa SocketCAN directamente desde la
  biblioteca estándar de Python, sin `python-can` ni SDL, y Three.js viene incluido (funciona sin internet).
- Un navegador moderno (Firefox o Chrome).

## Uso (igual que ICSim)

```bash
sudo modprobe vcan
sudo ip link add dev vcan0 type vcan && sudo ip link set up vcan0

cd icsimV2
./icsim vcan0          # terminal 1: tablero  → abre http://127.0.0.1:8081
./controls vcan0       # terminal 2: controles → abre http://127.0.0.1:8082
```

Modo entrenamiento, exactamente como el original:

```bash
./icsim -r vcan0                      # imprime "Seed: <semilla>" y la guarda en /tmp/icsim_seed.txt
./controls -s <semilla> vcan0
./controls -s <semilla> -l 2 vcan0    # nivel difícil
```

| Programa | Opciones (idénticas a ICSim) | Propias de V2 |
|---|---|---|
| `icsim` | `-r` aleatorio · `-s semilla` · `-d` depuración · `-m bmw` | `--puerto N` (8081) · `--no-abrir` |
| `controls` | `-s semilla` · `-l 0-2` (por defecto 1) · `-t archivo` · `-m bmw` · `-X` sin tráfico · `-d` | `--puerto N` (8082) · `--no-abrir` |

`./demo` arranca tablero y controles en un solo proceso con un bus en memoria: sirve para proyectar
o revisar la interfaz en macOS o Windows, pero **candump, SavvyCAN y Wireshark no ven esas tramas**.

## Controles

Teclado (la ventana de controles debe tener el foco), igual que `controls`:

| Tecla | Acción |
|---|---|
| ↑ (mantener) | Acelerar; al soltar frena poco a poco |
| ← / → (mantener) | Direccional izquierda / derecha |
| Shift der. + A · B · X · Y | Desbloquear puerta del. izq. · del. der. · tras. izq. · tras. der. |
| Shift izq. + A · B · X · Y | Bloquear esa puerta |
| Shift izq. y luego Shift der. | Desbloquear todas |
| Shift der. y luego Shift izq. | Bloquear todas |

Ratón: mantener pulsado el volante (mitad izquierda o derecha) o el pedal; los botones de la consola
de puertas envían la misma secuencia de teclas. Mando: stick izquierdo, gatillo RT, LB/RB + A/B/X/Y,
Start (mapeo estándar del navegador).

## Qué se reproduce del original (y cómo se comprobó)

- **Tramas por defecto**: puertas `0x19B` (byte 2, bits 0–3, 1 = bloqueada), direccionales `0x188`
  (byte 0, bit 0 izq., bit 1 der.), velocidad `0x244` (bytes 3–4, km/h × 100). Con la dificultad por
  defecto (1) las longitudes son **6, 4 y 5 bytes**, igual que el `controls` original; con `-l 0`, 3/3/5.
- **Temporización**: velocidad cada 10 ms (también parado, con el byte de ralentí `01 xx`),
  direccionales cada 500 ms (alternando el bit), puertas solo al pulsar.
- **Semilla**: `srand()`/`rand()` de glibc reproducidos en Python (comprobado contra glibc real:
  mismas secuencias), con el mismo orden de llamadas de `icsim.c` y `controls.c`, incluidas sus
  peculiaridades (`speed_len + 2`, longitudes 0 si llegan a 8, `-l 2` con bytes aleatorios).
- **Tablero**: misma lectura que `icsim.c` (comprobaciones de longitud, bytes más allá de la longitud,
  tramas CAN FD aceptadas), velocidad convertida a mph con aritmética entera y aguja
  `map(mph, 0, 280, 0, 180)`. El velocímetro muestra MPH como el original y añade km/h.
- **Modelo `-m bmw`**: velocidad en `0x1B4`, byte 0, con la codificación del original.
- **Tráfico de fondo**: `canplayer -I data/sample-can.log -l i vcan0=can0`, el mismo archivo y la
  misma orden que el original (`-t` para otro archivo, `-X` para desactivarlo).
- **Mensajes y códigos de salida** de las opciones (`Usage: …`, `Seed: …`, `You must specify…`).

Sin probar todavía en un Linux con `vcan0` real (el entorno de desarrollo no tenía el módulo CAN):
hacer un ensayo con `candump vcan0` antes de la clase.

## Licencia

GPL-3.0, como ICSim (`LICENSE`). `data/sample-can.log` procede del repositorio de ICSim
(OpenGarages). Three.js (MIT) en `web/vendor/`. Logotipos de la Universidad de Cuenca para uso
institucional.
