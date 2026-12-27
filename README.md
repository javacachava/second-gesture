# Second Gesture

**Estudio de avatar que sigue el rostro y los brazos con la cámara del equipo: seis personajes 3D de licencia CC0, controles manuales y gestos preparados para quien no usa cámara, en español e inglés.**
El repositorio contiene el prototipo funcional, cuya inferencia se ejecuta **por completo en el navegador, sin servidor y sin que ningún fotograma salga del dispositivo**, y el diseño de su endurecimiento para producción: cabeceras de seguridad, distribución de activos pesados en alojamiento estático y presupuesto de rendimiento medido en dispositivos declarados.

*English: an avatar studio that follows the face and arms through the device camera, with six CC0 3D characters, manual controls and preset gestures. Inference runs entirely in the browser, with no server and no frame leaving the device. The repository also documents the production hardening design: security headers, heavy-asset delivery on static hosting and a measured performance budget.*

[![CI](https://github.com/javacachava/second-gesture/actions/workflows/ci.yml/badge.svg)](https://github.com/javacachava/second-gesture/actions/workflows/ci.yml)

[Demo en vivo](https://oliverascencio.com/demos/second-gesture/) · [Arquitectura](docs/ARCHITECTURE.md) · [Hoja de ruta](docs/ROADMAP.md) · [Decisiones (ADR)](docs/adr) · [Índice de documentación](docs/README.md)

![Estudio de Second Gesture con un personaje y los controles de expresión](docs/evidence/second-gesture-vite-1440.png)

## Estado

> **Prototipo, versión 0.1.0.** El seguimiento se probó con una **cámara falsa del navegador** y con fotografías de licencia CC0, no con una persona en directo ni con un dispositivo físico, de modo que **no hay una medición de precisión ni de rendimiento en hardware real**. La aplicación no es un producto certificado ni una herramienta de identificación: no reconoce personas ni infiere emociones.

| Área | Estado | Detalle |
|---|---|---|
| Seis personajes VRM de licencia CC0 | Implementado | Carga de uno en uno, con precarga al apuntar o enfocar el selector; respaldo 3D propio y respaldo 2D en SVG si WebGL falla. |
| Controles manuales de expresión | Implementado | Boca, parpadeo, giro, inclinación e intensidad, más seis ajustes preestablecidos; validados con Zod. Funcionan sin cámara. |
| Seguimiento del rostro con la cámara | Implementado | MediaPipe Face Landmarker en un worker local; la cámara está apagada por defecto, se enciende solo con un clic y se libera al detener, al ocultar la pestaña o al cambiar de idioma. |
| Seguimiento de los brazos | Implementado | MediaPipe Pose Landmarker lite en el mismo worker; solo direcciones de hombro a codo y de codo a muñeca, nunca posiciones ni longitudes. Opción activada por defecto y desactivable. |
| Gestos manuales de brazos | Implementado | Reposo, Saludo y Celebrar, para quien no usa cámara; si la cámara ve un brazo, manda sobre el gesto. |
| Retrato en PNG | Implementado | 900 × 1100 px, generado en el navegador y solo bajo petición. |
| Idioma y personaje en la URL | Implementado | Estado validado con Zod en el fragmento de la URL. |
| Precisión del seguimiento con personas reales | Parcial | Verificado con cámara falsa y señales sintéticas; falta probar con cámara física, distintas condiciones de luz y personas reales (ver [hoja de ruta](docs/ROADMAP.md)). |
| Cabeceras de seguridad (CSP completa, `Permissions-Policy`, `frame-ancestors`) | Parcial | Hoy hay una política mínima por `<meta>`; las cabeceras HTTP están diseñadas en el [ADR 0005](docs/adr/0005-privacidad-por-diseno-y-cabeceras-de-despliegue.md). |
| Revisión de avisos de terceros del binario de MediaPipe | Parcial | Licencia Apache 2.0 documentada con huellas SHA-256; falta la revisión de avisos del binario precompilado antes de distribuir. |
| Medición de rendimiento en dispositivos declarados y evaluación del delegado GPU | Diseñado | Protocolo y niveles de calidad en el [ADR 0007](docs/adr/0007-presupuesto-de-rendimiento-y-degradacion-adaptativa.md). |
| Preferencias locales versionadas | Diseñado | Opcional; hoy la aplicación no guarda nada en el dispositivo. Ver [ARCHITECTURE.md](docs/ARCHITECTURE.md). |
| Servidor, cuentas, almacenamiento de imágenes, grabación, transmisión remota, voz, identificación biométrica e inferencia de emociones | Fuera de alcance | Decisión de privacidad: ver el [ADR 0004](docs/adr/0004-inferencia-local-con-mediapipe-tasks-vision.md). |
| Cuerpo completo, dedos y piernas | Fuera de alcance | El seguimiento llega solo hasta la muñeca. |

## Qué incluye

- **Estudio de expresión:** un personaje 3D que responde a controles de boca, parpadeo, giro, inclinación e intensidad, y a seis ajustes preestablecidos (Neutral, Alegría, Boca abierta, Tristeza, Enojo y Suave), con español e inglés.
- **Seguimiento con la cámara:** el rostro mueve la boca, los ojos y la cabeza del personaje, y los brazos, con calibración de una expresión neutra y un aviso claro cuando no se detecta a nadie. Si se niega el permiso, los controles manuales siguen disponibles.
- **Seis personajes:** Juanita, Cyberpal, Vladi, Cute Moth, Kiba y Polybot, de la serie 100Avatars (CC0). Cada uno tiene su encuadre, su acento de color y su apertura de brazos; la interfaz toma el color del personaje elegido.
- **Gestos de brazos:** Reposo, Saludo y Celebrar, que no requieren cámara.
- **Calidad de interfaz:** movimiento reducido, foco visible, estados siempre acompañados de texto, alternativa 2D, siete anchos de pantalla de 320 a 1920 px y comprobación con axe.
- **Privacidad por construcción:** modelos y WASM se sirven del mismo origen; la política de contenido bloquea conexiones a otros orígenes y una prueba automática comprueba que, con la cámara y los modelos reales activos, no hay peticiones externas.

## Stack

| Capa | Prototipo (hoy) | Producción (objetivo) |
|---|---|---|
| Interfaz | React 19, Vite 8, TypeScript estricto, Zod 4, Lucide | Igual |
| Escena 3D | Three.js 0.187, React Three Fiber 9, `@pixiv/three-vrm` 3.6 | Igual; Blender para preparar los personajes propios que se añadan |
| Seguimiento | MediaPipe Tasks Vision 0.10.35 (Face Landmarker y Pose Landmarker lite) en un worker, delegado CPU | Igual; evaluación medida del delegado GPU |
| Activos pesados | Servidos del mismo origen: WASM, modelos `.task` y personajes `.vrm` | Igual, con nombres versionados y caché larga ([ADR 0006](docs/adr/0006-activos-pesados-y-alojamiento-estatico.md)) |
| Servidor y datos | Ninguno; nada se guarda en el dispositivo | Ninguno; preferencias locales opcionales y versionadas |
| Seguridad de despliegue | Política de contenido mínima por `<meta>` | Cabeceras HTTP en el alojamiento estático |
| Pruebas | Dominio y Playwright con axe en Chromium; controles, selector e idioma en Firefox y WebKit (modelo 3D donde hay WebGL, respaldo 2D donde no) | Además, medición de rendimiento y pruebas en dispositivos y con personas reales |

## Empezar

Requisitos: Node 24 (`nvm use`) y npm. Las pruebas de interfaz necesitan Google Chrome (en `/usr/bin/google-chrome` o en la ruta de `CHROMIUM_PATH`) y los navegadores de Playwright.

```sh
npm ci
npm run dev        # http://127.0.0.1:4334/
```

Verificación completa, igual que en CI. Las pruebas de cámara y de modelo real solo corren contra la compilación servida, no contra el servidor de desarrollo:

```sh
npm run lint && npm run typecheck && npm run build
npx playwright install --with-deps chromium firefox webkit
npm run preview &  # sirve dist/ en http://127.0.0.1:4335/
GESTURE_ORIGIN=http://127.0.0.1:4335 npm test
```

## Estructura

```text
src/
  App.tsx             Estructura de la interfaz, idioma, estado en la URL, retrato PNG y demostración
  Scene.tsx           Escena React Three Fiber, carga VRM, encuadre de la cabeza y respaldos 3D y 2D
  Roster.tsx          Selector de personajes con precarga
  characters.ts       Definición de cada personaje: modelo, acento, encuadre y apertura de brazos
  models.ts           Caché de archivos de modelo con precarga y tiempo máximo de 20 s
  domain.ts           Esquemas Zod, ajustes preestablecidos y validación de brazos
  gestures.ts         Gestos manuales y su combinación con la cámara
  arms.ts             Orientación de los huesos del brazo a partir de direcciones
  useCamera.ts        Ciclo de vida de la cámara y del seguimiento
  studio.css          Identidad visual
public/
  tracking/           Control de cámara, worker y matemática del seguimiento, y los modelos y WASM de MediaPipe
  assets/models/      Seis personajes VRM CC0 y sus miniaturas, con CREDITS.md
tests/                domain.mjs (límites, brazos, gestos) y site.mjs (interfaz, cámara, axe, tres navegadores)
tools/                shrink-vrm-textures.py (reduce las texturas de los personajes a 1024 px)
docs/                 Arquitectura, hoja de ruta, ADR, especificación, QA, diseño y evidencias
```

## Documentación

| Documento | Contenido |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Contexto, bloques, flujo de la cámara, estados, degradación, modelo de datos, amenazas y calidad, con diagramas |
| [ROADMAP.md](docs/ROADMAP.md) | Fases hacia producción, criterios de aceptación y preguntas abiertas |
| [adr/](docs/adr) | Decisiones de arquitectura con alternativas y consecuencias |
| [SPEC.md](docs/SPEC.md) | Especificación del producto |
| [QA.md](docs/QA.md) | Registro histórico de verificaciones del prototipo |
| [design/](docs/design) | Identidad de marca y sistema visual |

## Calidad y seguridad

- TypeScript estricto, ESLint, compilación y pruebas en cada cambio (GitHub Actions con permisos de solo lectura y acciones fijadas por *commit*).
- `npm audit` y Dependabot semanal. Política de reporte en [SECURITY.md](SECURITY.md).
- La cámara se enciende solo con un clic y se libera al detener, al cerrar o abandonar la página, al ocultar la pestaña, al cambiar de idioma y al cancelar una carga pendiente. Los fotogramas se procesan en memoria y nunca se guardan ni se envían.
- **Límites declarados del modelo de brazos:** la ficha de Pose Landmarker señala como fuera de alcance a varias personas a la vez, una distancia mayor de 4 m y una cabeza no visible.
- Este repositorio no contiene credenciales ni datos personales. Los archivos de los personajes conservan los metadatos de sus autores originales, que figuran en [CREDITS.md](public/assets/models/CREDITS.md).

## Licencia y créditos

El código y los textos propios se publican bajo licencia MIT (véase [LICENSE](LICENSE)). Los seis personajes son de la serie 100Avatars del registro Open Source Avatars (CC0 1.0), con procedencia y huellas SHA-256 en [CREDITS.md](public/assets/models/CREDITS.md). MediaPipe Tasks Vision y sus modelos son Apache 2.0; Archivo y Geist Mono, SIL OFL; Three.js, React y Zod, MIT; Lucide, ISC. El detalle está en [docs/licenses.md](docs/licenses.md).

Autoría: Oliver Ascencio · [oliverascencio.com](https://oliverascencio.com)
