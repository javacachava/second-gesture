# QA — Second Gesture

> Registro histórico de la revisión del prototipo. Menciona maquetas estáticas, capturas y pruebas de revisión que pertenecen al repositorio de portafolio y no se incluyen aquí; las pruebas de este repositorio están en `tests/` y se describen en el README.

30 noviembre 2026. `node tests/ui.mjs`: Chromium con WebGL por software a 360, 390, 430, 768, 1440 y 1920 px; controles y presets, estados, movimiento reducido, sin desbordamiento del documento ni errores JS detectados; axe automático en 390 y 1440 sin infracciones detectadas. Firefox móvil: controles. WebGL desactivado: alternativa 2D interactiva; sin JavaScript: ilustración estática. Se instrumentó el acceso a cámara para detectar una solicitud inesperada. Capturas reales en `captures/`.

`node tests/extra.mjs` verificó que el render WebGL por software cambia al girar y que un rango responde al teclado; se inspeccionó visualmente la escena. Una carga local aislada llegó a network idle en 895 ms, no es un benchmark de producción. Pendientes GPU real, pantalla táctil, lector de pantalla y WebKit (biblioteca del sistema ausente). Las verificaciones automáticas no certifican accesibilidad.

## Nueva revisión visual · 1 diciembre 2026

`CHROMIUM_PATH=/usr/bin/google-chrome node tests/ui.mjs` pasó seis anchos, controles y fallback 2D sin WebGL; Firefox móvil y alternativa sin JS. `tests/extra.mjs` verificó cambios visibles del render en WebGL por software y teclado. En esa primera revisión el avatar era procedural; la revisión posterior usa el VRM licenciado descrito a continuación.

`CHROMIUM_PATH=/usr/bin/google-chrome node tests/vrm.mjs` verificó carga local de Polybot, cambios visibles de parpadeo, boca y giro, ausencia de solicitudes externas y ausencia de cámara. El modelo VRM contiene metadatos CC0; la atribución y licencias se incluyen en `assets/`. Se mantienen los límites de prueba de hardware físico y seguimiento no implementado.

`tests/capture.mjs` verificó intensidad, descarga PNG de 900 × 1100, presencia del personaje, imagen diferente tras cambiar expresión y giro, y ausencia de cámara y solicitudes externas en Chromium con VRM y con fallback 2D. También comprobó el error de creación de imagen sin bloquear los controles, axe a 390 y 1440 y el control de intensidad en Firefox. Se inspeccionó el PNG 3D generado. El filtro de color del retrato usa Canvas 2D y puede variar donde ese filtro no esté disponible; la exportación y el rendimiento en WebKit y hardware físico siguen pendientes.

## Cámara opcional local · 1 diciembre 2026

`CHROMIUM_PATH=/usr/bin/google-chrome node tests/tracking.mjs` probó el modelo real con una cámara simulada sin rostro: la cámara permanece apagada hasta la acción del usuario, no detecta una cara inexistente y se libera al detener. Con señales faciales sintéticas verificó mapeo de boca/ojos/giro, calibración, pérdida de rostro y detención al ocultar; además probó permiso denegado, una autorización tardía y desconexión de cámara. Axe no detectó incidencias en el estado de cámara activa. `tests/ui.mjs` pasó seis anchuras y alternativas sin JS/WebGL; `tests/vrm.mjs` y `tests/capture.mjs` volvieron a pasar. La cámara real, precisión en personas, rendimiento, WebKit y lector de pantalla no se han probado.

En una prueba inicial con entrada de cámara simulada, MediaPipe 1.2.3 inició una solicitud POST de telemetría a Google. Se reemplazó por 0.10.35 y se restringió `connect-src` al origen y `blob:` local. La repetición con el modelo real observó solo solicitudes locales GET y comprobó que la política bloquea un destino externo; `tests/vrm.mjs` confirmó que los recursos locales `blob:` del avatar siguen cargando. La carpeta de licencia documenta la procedencia y el aviso de terceros pendiente antes de distribuir.

El seguimiento se trasladó a un worker local con un fotograma en tránsito a la vez y alternativa al hilo principal cuando el worker no está disponible. `tests/tracking.mjs` verificó el modelo real y cámara simulada en Chromium y Firefox, mapeo/calibración con valores sintéticos, detención, cancelación de carga, permiso denegado, espera agotada y liberación tardía o por desconexión. Comprobó que el worker hereda la política de red y no llega a un destino externo, además del fallback sin worker. No se usó cámara física ni se probó la precisión del modelo sobre personas.

## WebKit automatizado · 1 diciembre 2026

`tests/webkit-front.mjs` comprobó control manual y estado de cámara detenido en 390 y 1440 px, ausencia de desbordamiento y errores de página, y axe en 390 sin infracciones automáticas. `tests/webkit-depth.mjs` comprobó una alternativa visible sin JavaScript en 390. El navegador WebKit de Playwright se ejecutó con bibliotecas aisladas en `/tmp`; ver `09-qa/validacion-webkit.md`. Son pruebas puntuales en WebKit automatizado, no una prueba de Safari en dispositivo físico ni una certificación.

En `tests/webkit-depth.mjs` se comprobó además el permiso de cámara denegado simulado, con controles manuales disponibles y sin solicitudes externas, a 390 px. No se utilizó cámara real.

## Revisión bilingüe · 1 diciembre 2026

`tests/second-language.mjs` comprobó en español siete anchos de 320 a 1920 px, controles manuales y ausencia de solicitudes de cámara al cargar; axe automático no detectó infracciones a 390 y 1440 px. Comprobó descarga local de PNG, mensajes y calibración con cámara de lienzo simulada y worker de señales sintéticas, detención y liberación al cambiar de idioma, ausencia de solicitudes externas, enlace desde el sitio y alternativa sin JavaScript. Firefox y WebKit verificaron controles y permiso de cámara denegado simulado. `tests/test_second_translation.py` verificó reproducción y rechazo de textos o etiquetas sin traducir. Capturas inspeccionables en `captures/spanish-390.webp` y `captures/spanish-1440.webp`. No se utilizó una cámara física ni se probó precisión de seguimiento en personas; quedan revisión editorial, Safari real, lector de pantalla y hardware físico.

Tras la localización, `tests/ui.mjs` volvió a pasar los seis anchos y fallbacks ingleses, y `tests/capture.mjs` volvió a pasar PNG, intensidad y fallos en WebGL/2D. Se regeneraron las 30 portadas y las fichas estáticas; `npm run check` terminó sin errores ni avisos y `npm run build` generó 94 páginas. `tests/static-build.mjs` comprobó el sitio compilado y `tests/case-ribbon-lifecycle.mjs` su ciclo de vida en Chromium, Firefox y WebKit automatizados.

## Frontend independiente · 2 diciembre 2026

En `app-vite/` pasaron lint, tipos, build, `npm ci --dry-run` y `npm audit --audit-level=high` (0 vulnerabilidades). En preview: Chromium a 320, 360, 390, 430, 768, 1440 y 1920 px; axe a 390 y 1440; gestos renderizados, PNG 900 × 1100, cambio ES/EN, modelo ausente, pérdida WebGL y alternativas. Modelo local real con cámara falsa: inicio explícito, cuadros en worker y liberación de pista. Señales simuladas: calibración, ausencia de rostro, cierre al ocultar, denegación, cancelación en carga, permiso tardío y cambio de idioma. Firefox y WebKit automatizados verificaron controles, diseño e idioma. Una prueba adicional comprobó la posición del personaje al desplazar escritorio.

La advertencia de compilación indica un chunk 3D de 1,1 MB sin comprimir (291 kB gzip), cargado diferido. Pendientes: cámara y tacto físicos, lector de pantalla, revisión editorial y avisos de terceros MediaPipe antes de distribución. No hay backend, almacenamiento ni envío de video.

## Estudio rediseñado como herramienta · 24 diciembre 2026

`app-vite/` se rediseñó: escenario oscuro con el modelo Polybot en sus colores, panel de controles claro con un color y una lectura numérica por canal, presets con pictograma, retrato PNG con el mismo fondo, Archivo y Geist Mono en lugar de Space Grotesk, y sin portada explicativa. Detalle en `DESIGN-SYSTEM.md`.

En preview (puerto 4335) pasaron `tsc --noEmit`, `eslint src`, `npm run build`, `tests/domain.mjs` y `tests/site.mjs`: Chromium a 320, 360, 390, 430, 768, 1440 y 1920 px (axe, movimiento, PNG e inglés a 390 y 1440 px), modelo ausente, pérdida de WebGL, modelo local real con cámara falsa, señales sintéticas, permiso denegado, carga cancelada, cambio de idioma, permiso tardío y Firefox. El paso del modelo real solo funciona contra preview: el servidor de desarrollo de Vite devuelve 500 al importar `public/tracking/tracking.js`. WebKit no abrió en este equipo (falta `libmanette-0.2.so.0`). La demo servida por el sitio en `/demos/second-gesture/` se revisó a 1440 y 390 px sin respuestas 4xx ni errores de página.

Pendientes: cámara y tacto físicos, lector de pantalla y avisos de terceros de MediaPipe antes de distribuir.


## Seis personajes · 24 diciembre 2026

`app-vite/` pasó de un solo personaje a seis modelos CC0 (serie 100Avatars) con selector, demostración guiada, movimiento en reposo y una interfaz neutra teñida por personaje. Resultados reales en este equipo, contra `vite preview` (puerto 4335): `eslint src` y `tsc --noEmit` sin avisos; `npm run build` correcto (chunk 3D de 1,1 MB sin comprimir, 291 kB gzip); `tests/domain.mjs` correcto; `tests/site.mjs` correcto en Chromium a 320, 360, 390, 430, 768, 1440 y 1920 px (axe sin infracciones a 390 y 1440 px, movimiento, PNG de 900 × 1100 e inglés), con los seis personajes (miniaturas, carga, boca, cierre de ojos donde se ve, alegría donde existe), cada archivo pedido una sola vez, cambio con flechas del teclado, elección rápida de los seis, dirección con idioma y personaje, demostración con Escape, respiración con y sin movimiento reducido, modelo ausente, pérdida de WebGL, modelo local real con cámara falsa, señales sintéticas, permiso denegado, carga cancelada, cambio de idioma, cambio de personaje con la cámara encendida y permiso tardío; y en Firefox (controles, selector e inglés). Revisión visual con capturas a 1440 × 900, 1366 × 650, 768 × 1024 y 390 × 844 px.

No verificado: WebKit (no abre en este equipo por falta de `libmanette-0.2.so.0`), cámara física, móvil o tableta reales, lector de pantalla y avisos de terceros de MediaPipe. La prueba de movimiento en reposo compara capturas en renderizado por software y no mide fluidez ni consumo en un dispositivo real.

## Brazos y gestos · 24 diciembre 2026

`app-vite/` suma seguimiento opcional de brazos (Pose Landmarker lite, solo direcciones de hombro a codo y de codo a muñeca) y tres gestos manuales (Reposo, Saludo y Celebrar). Decisión y límites en `app-vite/docs/adr/003-brazos-con-pose.md`.

Resultados reales en este equipo, contra `vite preview` (puerto 4335): `eslint src`, `tsc --noEmit` y `npm run build` sin avisos; `tests/domain.mjs` correcto (datos de brazos validados, matemática de landmarks con cifras reales del modelo, gestos y apuntado de huesos sobre un esqueleto de prueba, con error menor de 1e-5 en la dirección de cada tramo); `tests/site.mjs` con 25 pasos correctos en Chromium (siete anchos, los seis personajes, gestos en los seis, la demostración con saludo y celebración restituidos al detenerla, movimiento en reposo, modelo ausente, pérdida de WebGL, modelo local real con cámara falsa, señales sintéticas, seguimiento de brazos con un worker de prueba —opción activa por defecto, la cámara manda sobre el gesto, apagar con la cámara encendida, fallo del modelo de pose y liberación—, respaldo sin Worker con los dos modelos reales en la página, permiso denegado, carga cancelada, cambio de idioma y de personaje, permiso tardío) y Firefox. La carga cancelada tenía una ventana de 900 ms que en este equipo cargado no alcanzaba para el clic; se amplió a 6 s sin cambiar lo que verifica.

Comprobación manual, no automatizada (las fotos no se guardan en el repositorio): se usaron dos fotografías CC0 y de dominio público como cámara falsa de Chromium (una persona de frente con los brazos abajo y una persona de espaldas saludando), con los modelos reales de rostro y pose. Los brazos se detectaron, las direcciones concuerdan con las fotos, el personaje los imitó, la cámara del escenario no se alejó con los brazos abajo y sí con el brazo en alto, y no hubo solicitudes fuera del origen; esto se repitió en la compilación publicada bajo `/demos/second-gesture/`, que además permitió detectar y corregir una ruta absoluta del respaldo sin Worker. Revisión visual de los seis personajes con los tres gestos a 1440 × 900 px y de los botones a 1440, 1024, 390 y 320 px.

Medidas, solo orientativas: unos 0,5 s para cargar el modelo de pose y de 84 a 100 ms por cuadro de pose en Chromium sin GPU. Con movimiento activo y render por software, los brazos tardaron de 12 a 20 s en verse la primera vez; con movimiento reducido, unos 2 s. En una de cinco ejecuciones en la compilación publicada con movimiento activo el seguimiento se detuvo por tiempo de espera (el bucle principal estaba saturado por el render por software); las repeticiones pasaron.

No verificado: cámara física, una persona real de frente en directo, móvil o tableta, WebKit (no abre en este equipo por falta de `libmanette-0.2.so.0`), lector de pantalla y rendimiento en hardware real. Los dedos no se siguen. La precisión del seguimiento de brazos no está certificada.
