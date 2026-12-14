# ICSim V2 · Universidad de Cuenca

Simulador de tablero sobre bus CAN para el **Taller 8B (CAN II) de Redes Inalámbricas de Sensores**.
Este repositorio trae **dos versiones** que funcionan sobre la misma interfaz virtual `vcan0`:

| Orden | Carpeta | Qué es | Hay que compilar |
|---|---|---|---|
| **1.º (recomendado)** | raíz: `icsim`, `controls`, `demo` | **ICSim V2** (UCuenca): misma línea de órdenes y mismas tramas que el original, interfaz web 3D, vehículo deportivo y tramas extra | No |
| **2.º (si V2 no funciona)** | `icsim-original/` | **ICSim original** de OpenGarages, copia íntegra de [zombieCraig/ICSim](https://github.com/zombieCraig/ICSim) (commit `2b3333e`, GPL-3) | Sí, con un script que instala lo que falte |

Las dos generan las mismas tramas CAN, así que se pueden mezclar en el mismo bus, por ejemplo el
`controls` original con el tablero V2. Si el repositorio del curso no estuviera disponible, el original se descarga de
<https://github.com/zombieCraig/ICSim>.

## 1. Requisitos

- **Linux nativo** con SocketCAN. Probado en **Ubuntu 22.04 y 24.04**, tanto x86_64 como ARM.
  En macOS, Windows o WSL2 no hay `vcan`: allí solo funciona `./demo` (ver la sección 6).
- `can-utils` y un navegador moderno (Chrome o Firefox, con WebGL2).
- ICSim V2: **Python ≥ 3.7**, sin paquetes adicionales (usa SocketCAN desde la biblioteca estándar;
  Three.js y el modelo 3D vienen incluidos y funcionan sin internet).
- ICSim original: Meson, SDL2 y SDL2_image. **No hace falta instalarlos a mano**:
  `./icsim-original/compilar.sh` instala con `apt` lo que falte (pide la contraseña de `sudo`).

```bash
sudo apt update
sudo apt install git can-utils python3      # lo único previo: git para clonar
```

| Componente | Ubuntu 22.04 | Ubuntu 24.04 | Mínimo / nota |
|---|---|---|---|
| Python 3 | 3.10 | 3.12 | ≥ 3.7 |
| can-utils | 2020.11 | 2023.03 | cualquiera |
| Meson | 0.61 | 1.3 | si falla: `make` en x86_64 |
| SDL2 | 2.0.20 | 2.30 | ≥ 2.0 |

## 2. Descargar

```bash
git clone https://github.com/Pbarbecho/icsim-v2.git
cd icsim-v2
```

Sin git: botón verde **Code → Download ZIP**, descomprimir y abrir una terminal dentro de la carpeta.
Si los programas pierden el permiso de ejecución: `chmod +x icsim controls demo icsim-original/compilar.sh`.

## 3. Crear el bus virtual `vcan0`

```bash
sudo modprobe vcan
sudo ip link add dev vcan0 type vcan
sudo ip link set up vcan0
ip link show vcan0            # debe aparecer UP
```

Si `modprobe` responde «Module vcan not found»: `sudo apt install linux-modules-extra-$(uname -r)`.

## 4. Opción 1 · ICSim V2 (UCuenca, recomendada)

```bash
./icsim vcan0          # terminal 1: tablero   → http://127.0.0.1:8081
./controls vcan0       # terminal 2: controles → http://127.0.0.1:8082
```

Cada programa abre su ventana en el navegador (si no se abre, copie la dirección).

### Modo entrenamiento: semillas

Con una semilla cambian los ID y las posiciones de byte. Tablero y controles deben usar
**la misma semilla**; vale igual en V2 y en el ICSim original.

```bash
# semilla aleatoria: el tablero la elige y la imprime («Seed: N», también en /tmp/icsim_seed.txt)
./icsim -r vcan0                  # terminal 1
./controls -s N vcan0             # terminal 2, con la N impresa

# semilla fija: útil para dar la misma a todo un grupo
./icsim -s 12345 vcan0            # terminal 1
./controls -s 12345 vcan0         # terminal 2

# otra semilla = otros ID; nivel difícil con -l 2 (bytes aleatorios extra)
./icsim -s 2027 vcan0
./controls -s 2027 -l 2 vcan0

# sin semilla: ID por defecto de ICSim (0x19B, 0x188, 0x244)
./icsim vcan0
./controls vcan0

# en macOS/Windows, modo demostración con semilla
./demo -s 12345
./demo -s 12345 -l 2
```

| Programa | Opciones (idénticas a ICSim) | Propias de V2 |
|---|---|---|
| `icsim` | `-r` aleatorio · `-s semilla` · `-d` depuración · `-m bmw` | `--puerto N` (8081) · `--no-abrir` |
| `controls` | `-s semilla` · `-l 0-2` (por defecto 1) · `-t archivo` · `-m bmw` · `-X` sin tráfico de fondo · `-d` | `--puerto N` (8082) · `--no-abrir` · `--sin-extras` |

Para comprobar que el bus funciona, abra otra terminal con `candump vcan0` (o SavvyCAN o Wireshark).

### Tablero V2

- Velocímetro en MPH (con km/h), como el original, y aguja con la misma escala.
- Vehículo 3D a elegir con los botones del panel:
  - **Deportivo (Ferrari 458 Spider)**, pintado con los colores UCuenca. Las puertas delanteras se abren, las ventanas bajan, el techo rígido se pliega, las ruedas giran con la velocidad y el volante, y tiene faros e intermitentes. El 458 tiene dos puertas: las traseras de ICSim se indican con insignias.
  - **Descapotable UCuenca**, con cuatro puertas y capota de lona.
- Las tarjetas muestran puertas, capota, ventanas, luces y ángulo del volante. Si el modelo 3D no aparece, recargue con **Ctrl + Shift + R**.

### Controles V2 (puesto de conducción)

Teclado, igual que el `controls` original (la pestaña debe tener el foco):

| Tecla | Acción |
|---|---|
| ↑ (mantener) | Acelerar; al soltar frena poco a poco |
| ← / → (mantener) | Direccional izquierda / derecha (y giro del volante en V2) |
| Shift der. + A · B · X · Y | Desbloquear puerta del. izq. · del. der. · tras. izq. · tras. der. |
| Shift izq. + A · B · X · Y | Bloquear esa puerta |
| Shift izq. y luego Shift der. | Desbloquear todas |
| Shift der. y luego Shift izq. | Bloquear todas |

Teclas propias de V2 (el original no las tiene):

| Tecla | Acción |
|---|---|
| C | Abrir / cerrar la capota |
| Q / E | Bajar / subir la ventana delantera izquierda / derecha |
| L | Encender / apagar las luces delanteras |

Cada una genera una **trama CAN propia** con su identificador; el `icsim` original las ignora.
Encontrar sus ID y su codificación con el Sniffer forma parte del taller (están en
`icsim2/protocolo.py`). `./controls --sin-extras vcan0` las desactiva y deja un tráfico idéntico
al del `controls` original.

Ratón: mantener pulsado el volante (mitad izquierda o derecha) o el pedal, y pulsar los botones de
la consola central y el mando de luces. Mando de consola: stick izquierdo, gatillo RT, LB/RB + A/B/X/Y,
Back = capota, cruceta = ventanas y luces.

## 5. Opción 2 · ICSim original (si V2 no funciona)

```bash
./icsim-original/compilar.sh          # instala lo que falte y compila (en ARM recompila lib.o)
cd icsim-original/builddir            # los programas buscan sus imágenes en ./data/
./icsim vcan0                         # terminal 1: tablero
./controls vcan0                      # terminal 2: controles (la ventana debe tener el foco)
```

## 6. Sin Linux: modo demostración

`./demo` arranca tablero y controles en un solo proceso con un bus en memoria. Sirve en macOS o
Windows para ver la interfaz o proyectarla en clase, pero **candump, SavvyCAN y Wireshark no ven
esas tramas**.

```bash
./demo                 # tablero http://127.0.0.1:8081 · controles http://127.0.0.1:8082
./demo --puerto 9001   # si el 8081/8082 está ocupado (usa 9001 y 9002)
```

## 7. Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `Module vcan not found` | `sudo apt install linux-modules-extra-$(uname -r)` |
| `SIOCGIFINDEX: No such device` | Falta crear `vcan0` (sección 3) |
| `Could not execute canplayer` | `sudo apt install can-utils` |
| ICSim original: error al enlazar `lib.o` | Use `./icsim-original/compilar.sh`, que lo recompila en ARM |
| ICSim original abre sin imágenes | Ejecútelo desde `icsim-original/builddir` |
| Las teclas no hacen nada | Haga clic en la ventana o pestaña de controles |
| La página del tablero queda vacía | Recargue con Ctrl + Shift + R; use Chrome o Firefox actualizados |
| `Address already in use` | Otro programa usa el puerto: `--puerto 9001` |

## 8. Compatibilidad con ICSim (qué se reproduce y cómo se comprobó)

- **Tramas por defecto**:
  - puertas `0x19B` (byte 2, bits 0–3; 1 = bloqueada);
  - direccionales `0x188` (byte 0: bit 0 izquierda, bit 1 derecha);
  - velocidad `0x244` (bytes 3–4, km/h × 100).

  Con la dificultad por defecto (1) las longitudes son **6, 4 y 5 bytes**, como en el original; con `-l 0`, 3/3/5.
- **Temporización**: la velocidad se envía cada 10 ms, también parado, con el byte de ralentí `01 xx`. Las direccionales, cada 500 ms. Las puertas, solo al pulsar.
- **Semilla**: `srand()`/`rand()` de glibc reproducidos en Python y comprobados contra glibc real, con el mismo orden de llamadas que `icsim.c` y `controls.c`. Las tramas propias de V2 usan un generador aparte para no alterar esa secuencia.
- **Tablero**: misma lectura que `icsim.c`: comprobaciones de longitud, bytes más allá de la longitud y tramas CAN FD. La velocidad pasa a mph con aritmética entera y la aguja usa `map(mph, 0, 280, 0, 180)`.
- **Modelo `-m bmw`**, **tráfico de fondo** (`canplayer -I data/sample-can.log -l i vcan0=can0`) y los mismos **mensajes y códigos de salida**.
- **Comprobado en Ubuntu 22.04 y 24.04** (x86_64 y ARM): compilación de `icsim-original` y arranque de V2 desde una copia limpia del repositorio. La prueba con `vcan0` real se hace en el laboratorio.

## Licencia y créditos

- Código: **GPL-3.0**, como ICSim (`LICENSE`).
- `icsim-original/` y `data/sample-can.log`: ICSim de Craig Smith / OpenGarages (GPL-3).
- Three.js, GLTFLoader y DRACOLoader (MIT), en `web/vendor/`.
- Modelo 3D «Ferrari 458 Italia» de **vicent091036** ([Sketchfab](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6)), distribuido con los ejemplos de three.js, repintado y modificado (puertas, ventanas y techo animables). Ferrari es una marca registrada de su titular; este proyecto es educativo y no tiene relación con la marca.
- Logotipos de la Universidad de Cuenca para uso institucional.
