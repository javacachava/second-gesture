# ADR 0006: Activos pesados y alojamiento estático

- **Estado:** aceptada. La entrega del mismo origen y las cargas condicionales están implementadas; los nombres versionados, la caché larga y el presupuesto en CI son diseño.
- **Fecha:** 2026-12-26

## Contexto

La [especificación](../SPEC.md) pide modelos y WASM alojados en el mismo origen cuando la licencia lo permita, y la aplicación debe poder servirse como archivos estáticos. Eso la convierte en un problema de peso: el seguimiento necesita un binario de WebAssembly, dos modelos de inferencia y los personajes 3D.

| Activo | Archivo | Tamaño (bytes) | Cuándo se descarga |
|---|---|---|---|
| WebAssembly de MediaPipe | `vision_wasm_internal.wasm` | 11.153.617 | Con la cámara, si el navegador admite SIMD |
| WebAssembly de MediaPipe (variante `module`) | `vision_wasm_module_internal.wasm` | 11.153.641 | Con la cámara, según la selección de MediaPipe |
| WebAssembly de MediaPipe (sin SIMD) | `vision_wasm_nosimd_internal.wasm` | 10.481.398 | Con la cámara, si el navegador no admite SIMD |
| Cargadores de WebAssembly | `vision_wasm*_internal.js` (tres) | unos 322.000 cada uno | Con la cámara, uno por variante |
| Modelo de rostro | `face_landmarker.task` | 3.758.596 | Con la cámara |
| Modelo de pose lite | `pose_landmarker_lite.task` | 5.777.746 | Con la cámara y la opción de brazos activa |
| Biblioteca de MediaPipe | `vision_bundle.mjs` | 136.993 | Con la cámara |
| Personaje Juanita | `juanita.vrm` | 3.198.884 | Al elegirlo |
| Personaje Cyberpal | `cyberpal.vrm` | 2.785.912 | Al elegirlo |
| Personaje Vladi | `vladi.vrm` | 2.075.620 | Al elegirlo |
| Personaje Kiba | `kiba.vrm` | 1.583.536 | Al elegirlo |
| Personaje Cute Moth | `cutemoth.vrm` | 1.268.688 | Al elegirlo |
| Personaje Polybot | `polybot.vrm` | 997.048 | Al elegirlo (es el inicial) |

En el repositorio, los activos de `public/` suman unos 55 MB (43,5 MB de seguimiento y 11,9 MB de personajes). La persona que visita la aplicación descarga mucho menos: un personaje de 1,0 a 3,2 MB y, solo si enciende la cámara, una variante de WebAssembly con su cargador y los modelos, es decir, unos 20,3 a 21,0 MB adicionales con los brazos activos.

Los límites del destino previsto son estos: en [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) un archivo no puede pasar de 25 MiB; en [GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) se advierte por encima de 50 MiB y se bloquea por encima de 100 MiB. El mayor archivo de este repositorio pesa 10,6 MiB.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Todo del mismo origen, como archivos estáticos** (elegida) | Sin terceros en ejecución, sin dependencias de disponibilidad externas y compatible con la política `connect-src 'self'`; cabe en los límites | El repositorio y el despliegue pesan; cada actualización de MediaPipe cambia unos 33 MB de binarios |
| WebAssembly y modelos desde la red de entrega de contenido de un tercero | Menos peso en el alojamiento y una caché compartida | Peticiones a terceros en ejecución que exponen la dirección IP de la persona, amplían la cadena de suministro y obligan a abrir `connect-src`; contradice la especificación |
| Git LFS | Repositorio liviano | No hace falta: el mayor archivo pesa unos 11 MB y GitHub solo bloquea por encima de 100 MiB; LFS añade cuotas y un paso más para clonar |
| Almacenamiento de objetos y dominio de entrega propios | Control de caché y escala | Más piezas y costos; se justifica cuando el tráfico lo pida y después de medirlo |
| *Service worker* que precarga los modelos | Segundas visitas instantáneas y uso sin conexión | Añade una superficie de actualización y de caché difícil de invalidar, y es un trabajo adicional para un beneficio no medido |

## Decisión

1. **Mismo origen y versiones fijadas.** MediaPipe 0.10.35, los dos modelos y los seis personajes se sirven desde el propio sitio, con su procedencia y su huella SHA-256 documentadas en `public/tracking/assets/mediapipe/README.md` y `public/assets/models/CREDITS.md`.
2. **Cargas diferidas y condicionales:**
   - La escena 3D se carga de forma diferida.
   - Cada personaje se descarga una sola vez, al elegirlo, y su archivo se conserva en memoria como promesa; el selector lo precarga al apuntarlo o enfocarlo, con un tiempo máximo de 20 s, y el personaje anterior sigue en pantalla hasta que el nuevo está listo.
   - El módulo de seguimiento se importa tras el clic en iniciar la cámara.
   - El modelo de pose se descarga solo si la opción de brazos está activa.
   - MediaPipe elige una sola variante de WebAssembly según el navegador (SIMD y contexto de ejecución).
3. **Texturas reducidas.** Las texturas de cinco de los seis personajes se redujeron a 1024 px como máximo con `tools/shrink-vrm-textures.py`, de modo que ninguno pese más de 3,2 MB. Polybot se sirve sin cambios.
4. **Nombres versionados y caché larga (objetivo).** Vite aplica una huella al nombre de lo que importa desde `src`, pero [copia `public/` tal cual](https://vite.dev/guide/assets), sin huella. Hoy los modelos y el WebAssembly tienen nombres estables, de modo que una caché larga podría servir una versión antigua tras una actualización. El objetivo es:
   - mover los activos pesados a rutas versionadas (por ejemplo, `/tracking/0.10.35/`) o darles nombre con huella;
   - servir esas rutas y `/assets/*` con `Cache-Control: public, max-age=31536000, immutable`;
   - servir el HTML con revalidación, para que una publicación nueva se vea de inmediato.
5. **Presupuesto de activos en CI (objetivo).** La integración continua falla si algún archivo de `dist/` supera los 25 MiB o si el número de archivos se acerca al límite del alojamiento. Como propuesta inicial, calibrada sobre las cifras de hoy con margen, la descarga adicional con cámara y brazos no pasa de 25 MB y ningún personaje pasa de 3,5 MB.
6. **Variantes de WebAssembly:** se conservan las tres porque la selección ocurre en ejecución. Si el análisis de la fase 1 de la [hoja de ruta](../ROADMAP.md) muestra que ninguna ruta del código usa la variante `module`, se retira para ahorrar unos 11 MB en el repositorio.

## Consecuencias

- **Actualizar MediaPipe pesa:** cambia unos 33 MB de binarios y los modelos, y el historial de Git crece cada vez. Se actualiza con poca frecuencia y solo con una razón (seguridad o una mejora medida).
- **El clonado inicial es lento** (unos 55 MB de activos); un clon superficial lo reduce para quien solo quiere ejecutar la aplicación.
- **Una caché larga exige nombres versionados.** Sin ellos, un cambio de versión podría dejar a una persona con un modelo antiguo que no corresponde al código.
- **El peso se concentra en la primera activación de la cámara.** La interfaz debe indicar que se están cargando los modelos; ya muestra el estado «Cargando el modelo local de seguimiento…», y la fase 3 medirá cuánto se tarda en una red real.
- **Sin terceros en ejecución, la disponibilidad depende solo del alojamiento.**

## Verificación

- Hecha: las pruebas con la cámara y los modelos reales comprueban que no hay peticiones a otros orígenes y que el modelo de pose se pide al sitio propio cuando la opción de brazos está activa. Que no se pida con la opción apagada, o antes de encender la cámara, lo garantiza el código y todavía no tiene una prueba específica.
- Prevista: pruebas de ausencia de esas peticiones; comprobación de presupuesto en CI; medición del tamaño transferido real (con la compresión que aplique el alojamiento) en la fase 3; prueba de que una publicación nueva no sirve activos antiguos.

## Referencias

- [Cloudflare Pages: límites](https://developers.cloudflare.com/pages/platform/limits/) · [archivo `_headers`](https://developers.cloudflare.com/pages/configuration/headers/)
- [GitHub: archivos grandes](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- [Vite: recursos estáticos y el directorio `public`](https://vite.dev/guide/assets)
- [MediaPipe Tasks Vision en npm](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.35)
