# Arquitectura de Second Gesture

Este documento sigue el esquema [arc42](https://arc42.org/) en versión reducida y usa el modelo [C4](https://c4model.com/) para los diagramas. Describe dos cosas por separado, para que nadie confunda una con la otra:

- **Prototipo (hoy):** lo que el repositorio ejecuta realmente.
- **Producción (objetivo):** el diseño al que se llegaría, derivado de la [especificación](SPEC.md) y razonado en los [ADR](adr).

A diferencia de otros prototipos del portafolio, aquí **la arquitectura de producción es la misma aplicación cliente, sin servidor**. No es una carencia: la especificación exige inferencia en el navegador y ninguna grabación ni transferencia de fotogramas, y esa restricción es la que ordena el diseño. Lo que separa al prototipo de producción no es un *back end* por construir, sino el endurecimiento del despliegue, la medición en dispositivos reales y la revisión de avisos de terceros. Nada de lo descrito como objetivo está implementado ni verificado en este repositorio.

## 1. Objetivos y alcance

Second Gesture es un **estudio de expresión para personajes 3D**: un personaje responde a controles manuales, a gestos preparados o, si la persona lo decide, a su rostro y sus brazos captados por la cámara del equipo.

| Objetivo | Cómo se mide |
|---|---|
| Ningún fotograma sale del dispositivo | Con la cámara y los modelos reales activos, una prueba automática verifica que no hay peticiones a otros orígenes, y la política de contenido bloquea conexiones externas en la página y en el *worker* |
| La cámara se libera siempre | Pruebas que cambian de idioma, ocultan la pestaña, cancelan una carga y simulan un permiso tardío, y comprueban que las pistas se detienen |
| El estudio se usa sin cámara | Controles manuales y gestos completos; con el permiso denegado siguen disponibles |
| Se aloja de forma estática | Ningún archivo supera el límite de 25 MiB por archivo de Cloudflare Pages (el mayor pesa unos 11 MB) |
| Degrada con elegancia | Personaje 3D de respaldo, respaldo 2D, seguimiento sin *worker* y menos trabajo de pose cuando el equipo es lento |
| Se mide en dispositivos declarados | Protocolo y umbrales en el [ADR 0007](adr/0007-presupuesto-de-rendimiento-y-degradacion-adaptativa.md) (pendiente de ejecutar) |

**Fuera de alcance:** cuerpo completo, dedos y piernas; clonar el rostro o la voz de terceros; inferir emociones o identidad; grabar o transmitir imagen; servidor, cuentas y almacenamiento de imágenes.

## 2. Restricciones

- Sin servidor y sin almacenamiento de imágenes. El PNG se genera en el navegador, solo bajo petición.
- Modelos y WASM del mismo origen (licencia permitida: MediaPipe es Apache 2.0 y los personajes son CC0).
- La cámara solo se pide tras un clic y requiere un contexto seguro (HTTPS o `localhost`).
- Alojamiento estático con un máximo de 25 MiB por archivo y 20.000 archivos en Cloudflare Pages, el destino previsto.
- Solo se admiten personajes con licencia verificable y con las formas de expresión que la interfaz necesita.
- De los datos de la cámara solo se usan cuatro canales del rostro y direcciones de los tramos del brazo.

## 3. Contexto

```mermaid
flowchart LR
    visitor(["Visitante<br/>usa el estudio"])
    app["Second Gesture<br/>aplicación estática<br/>que corre en el navegador"]
    host["Alojamiento estático<br/>HTML, JavaScript, modelos y WASM"]
    camera["Cámara del equipo<br/>permiso explícito"]
    avatars["Open Source Avatars<br/>modelos CC0<br/>solo en la preparación"]
    mediapipe["MediaPipe<br/>runtime y modelos<br/>copiados al repositorio"]
    visitor -->|"controla y observa"| app
    host -->|"entrega archivos del mismo origen"| app
    app -->|"pide acceso tras un clic"| camera
    avatars -. "procedencia, sin dependencia en ejecución" .-> host
    mediapipe -. "procedencia, sin dependencia en ejecución" .-> host
```

Los dos últimos sistemas aparecen con línea punteada porque solo intervienen al preparar el repositorio: sus archivos se copian, se fijan por versión y huella, y la aplicación no los pide en ejecución.

## 4. Estrategia de la solución

| Requisito | Decisión | Documento |
|---|---|---|
| Personaje y cámara optativa | Un personaje local, controles manuales y seguimiento con permiso explícito | [ADR 0001](adr/0001-avatar-y-camara.md) |
| Mostrar que el control sirve para modelos distintos | Seis personajes CC0 cargados de uno en uno | [ADR 0002](adr/0002-seis-personajes.md) |
| Que el personaje no sea una cabeza flotante | Brazos con Pose Landmarker lite y gestos manuales | [ADR 0003](adr/0003-brazos-con-pose.md) |
| Privacidad de la imagen | Inferencia local con MediaPipe Tasks Vision, sin servidor | [ADR 0004](adr/0004-inferencia-local-con-mediapipe-tasks-vision.md) |
| Seguridad en el despliegue | Cabeceras HTTP, política de contenido completa y ciclo de vida de la cámara | [ADR 0005](adr/0005-privacidad-por-diseno-y-cabeceras-de-despliegue.md) |
| Peso de los activos en alojamiento estático | Mismo origen, cargas condicionales y nombres versionados | [ADR 0006](adr/0006-activos-pesados-y-alojamiento-estatico.md) |
| Rendimiento en equipos modestos | Cadencia acotada, adaptación de la pose y medición declarada | [ADR 0007](adr/0007-presupuesto-de-rendimiento-y-degradacion-adaptativa.md) |

## 5. Vista de bloques

### 5.1 Aplicación (hoy y objetivo)

```mermaid
flowchart LR
    subgraph nav["Navegador del visitante"]
        ui["Interfaz React<br/>controles, idioma y URL"]
        domain["Dominio validado con Zod<br/>valores, ajustes y brazos"]
        scene["Escena React Three Fiber<br/>VRM, respaldo 3D y respaldo 2D"]
        gestures["Gestos manuales<br/>Reposo, Saludo y Celebrar"]
        camhook["useCamera<br/>ciclo de vida de la cámara"]
        tracker["tracking.js<br/>cámara, cadencia, suavizado y calibración"]
        worker["Worker clásico<br/>MediaPipe: rostro y pose"]
    end
    host["Alojamiento estático"]
    ui --> domain
    gestures --> domain
    domain --> scene
    ui -->|"solo con un clic"| camhook
    camhook --> tracker
    tracker -->|"ImageBitmap transferido"| worker
    worker -->|"canales acotados y direcciones"| tracker
    tracker -->|"valores y direcciones validados"| domain
    host -->|"VRM, WASM y modelos del mismo origen"| nav
```

| Módulo | Responsabilidad |
|---|---|
| `src/App.tsx` | Estructura de la interfaz, idioma, estado en la URL, retrato PNG y modo de demostración |
| `src/Scene.tsx` | Escena con renderizado bajo demanda, carga de VRM, encuadre de la cabeza, alejamiento de la cámara cuando suben los brazos y respaldos |
| `src/Roster.tsx`, `src/characters.ts` | Selector de personajes y definición de cada uno (modelo, acento, encuadre, formas de emoción, ojos y apertura de brazos) |
| `src/models.ts` | Caché de bytes de cada modelo como promesa, precarga al apuntar o enfocar y tiempo máximo de 20 s |
| `src/domain.ts` | Esquemas Zod, ajustes preestablecidos, valores efectivos y validación de las direcciones de los brazos |
| `src/gestures.ts`, `src/arms.ts` | Gestos manuales y apuntado de cada hueso del brazo hacia una dirección, con la cámara por encima del gesto |
| `src/useCamera.ts` | Ciclo de vida del seguimiento: arranque con clic, contador de generaciones y detención en todas las salidas |
| `public/tracking/tracking.js` | Control de la cámara, cadencia de muestreo, suavizado, calibración y respaldo sin *worker* |
| `public/tracking/tracking-worker.js`, `tracking-math.js` | *Worker* con MediaPipe y la matemática que convierte *blendshapes* y puntos de pose en canales y direcciones |

### 5.2 Despliegue de producción (objetivo)

```mermaid
flowchart LR
    build["Compilación<br/>dist con nombres con huella"]
    headers["Archivo de cabeceras<br/>Permissions-Policy, CSP y caché"]
    host["Alojamiento estático<br/>Cloudflare Pages u otro"]
    ci["Integración continua<br/>presupuesto de activos,<br/>pruebas y cabeceras"]
    visitor(["Visitante"])
    ci -->|"verifica antes de publicar"| build
    build --> host
    headers --> host
    host -->|"mismo origen, sin terceros"| visitor
```

## 6. Vista de ejecución

### 6.1 Arranque de la cámara y ciclo de seguimiento

```mermaid
sequenceDiagram
    actor V as Visitante
    participant UI as Interfaz y useCamera
    participant T as tracking.js
    participant B as Navegador
    participant W as Worker de seguimiento
    participant S as Escena
    V->>UI: pulsa Iniciar cámara
    UI->>T: importa el módulo y crea el seguimiento
    T->>B: getUserMedia con vídeo y sin audio
    B-->>V: solicita el permiso
    V-->>B: concede
    T->>W: crea el worker desde un Blob
    W->>W: carga WASM y modelos del mismo origen
    W-->>T: listo
    loop como máximo cada 100 ms
        T->>W: ImageBitmap del fotograma
        W->>W: detecta el rostro y, si procede, la pose
        W-->>T: canales y direcciones
        T->>UI: valores suavizados y acotados
        UI->>S: actualiza el estado e invalida la escena
    end
    V->>UI: detiene, oculta la pestaña o cambia de idioma
    UI->>T: stop
    T->>B: detiene las pistas y pausa el vídeo
    T->>W: cierra los modelos y el worker
```

Si llega un resultado de un arranque anterior (permiso tardío, carga cancelada), un contador de generaciones lo descarta y las pistas de vídeo que ese arranque hubiera abierto se detienen.

### 6.2 Estados de la cámara

```mermaid
stateDiagram-v2
    [*] --> Apagada
    Apagada --> Cargando: clic en iniciar
    Cargando --> SinRostro: cámara y modelo listos
    Cargando --> Apagada: error, permiso denegado o cancelación
    SinRostro --> Detectado: rostro visible
    Detectado --> SinRostro: rostro perdido
    SinRostro --> Apagada: detener, ocultar la pestaña o cambiar de idioma
    Detectado --> Apagada: detener, ocultar la pestaña o cambiar de idioma
```

En el código, el modo de la cámara es el trío `active`, `detected` y `loading`; «Apagada» es todo en falso, «Cargando» es `loading`, «SinRostro» es `active` sin `detected` y «Detectado» tiene ambos. Cada cambio de estado va acompañado de un mensaje de texto; el color nunca es la única señal.

### 6.3 Estados del seguimiento de brazos

```mermaid
stateDiagram-v2
    [*] --> Apagado
    Apagado --> Cargando: cámara encendida y opción activa
    Cargando --> NoVistos: modelo de pose listo
    Cargando --> Fallo: el modelo no carga
    NoVistos --> Vistos: brazos visibles
    Vistos --> NoVistos: sin brazos tras 1 s de margen
    Vistos --> Apagado: opción desactivada o cámara detenida
    NoVistos --> Apagado: opción desactivada o cámara detenida
    Fallo --> Apagado: la opción se desactiva sola
```

Los estados de la aplicación son `off`, `loading`, `unseen`, `seen` y `error`. Un modelo de pose que no carga apaga la opción para que la casilla refleje la realidad, y el seguimiento del rostro continúa.

### 6.4 Respaldos y degradación

```mermaid
flowchart TD
    start(["Carga de la página"]) --> gl{"WebGL disponible"}
    gl -->|"no"| svg["Respaldo 2D en SVG"]
    gl -->|"sí"| vrm{"El modelo VRM carga a tiempo"}
    vrm -->|"sí"| ok["Personaje VRM"]
    vrm -->|"no, o más de 20 s"| f3["Personaje 3D de respaldo"]
    ok --> lost{"Se pierde el contexto WebGL"}
    f3 --> lost
    lost -->|"sí"| svg
    lost -->|"no"| keep["Se mantiene"]
    cam(["Clic en iniciar cámara"]) --> w{"Worker e ImageBitmap disponibles"}
    w -->|"sí"| inworker["Seguimiento en el worker"]
    w -->|"no"| inmain["Seguimiento en el hilo principal"]
    inworker --> slow{"Tiempo medio por fotograma"}
    inmain --> slow
    slow -->|"mayor de 120 ms"| half["Pose en uno de cada dos fotogramas"]
    slow -->|"menor de 90 ms"| full["Pose en cada fotograma"]
    cam --> denied{"Permiso y modelos disponibles"}
    denied -->|"no"| manual["Controles manuales y gestos"]
```

La escena 2D también aparece si un error en la escena 3D llega al límite de errores de React. Los controles manuales y los gestos están siempre disponibles, con o sin cámara.

### 6.5 Carga de activos

```mermaid
flowchart LR
    page["Página y JavaScript con huella"] --> pick["Selección de personaje"]
    pick -->|"una vez, con precarga al apuntar o enfocar"| vrm["Archivo VRM del personaje<br/>1,0 a 3,2 MB"]
    page -->|"solo tras el clic en iniciar"| trk["tracking.js y worker"]
    trk --> wasm["Una variante WASM y su cargador<br/>10,5 a 11,2 MB"]
    trk --> face["Modelo de rostro<br/>3,8 MB"]
    trk -->|"solo si la opción de brazos está activa"| pose["Modelo de pose lite<br/>5,8 MB"]
```

MediaPipe elige la variante de WASM en tiempo de ejecución según el navegador, así que cada visitante descarga una sola. Con la cámara y los brazos activos se descargan unos 21 MB más que sin cámara. El detalle por archivo está en el [ADR 0006](adr/0006-activos-pesados-y-alojamiento-estatico.md).

## 7. Vista de despliegue

| Entorno | Origen | Cómo |
|---|---|---|
| Desarrollo | `http://127.0.0.1:4334/` | `npm run dev` |
| Compilación servida (pruebas y CI) | `http://127.0.0.1:4335/` | `npm run preview` tras `npm run build`; las pruebas de cámara y de modelo real solo corren aquí |
| Producción (objetivo) | Alojamiento estático en `/` o en una subruta | `dist/` con las cabeceras del [ADR 0005](adr/0005-privacidad-por-diseno-y-cabeceras-de-despliegue.md) y nombres versionados para los activos pesados |

La aplicación calcula las rutas con `BASE_URL`, de modo que funciona en la raíz o bajo `/demos/second-gesture/`.

## 8. Modelo de datos

La aplicación **no tiene base de datos y no guarda nada en el dispositivo**: no usa `localStorage`, `sessionStorage` ni `indexedDB`. Estos esquemas describen datos que viven en memoria y en el fragmento de la URL.

### 8.1 Prototipo: estado del estudio

```mermaid
erDiagram
    CHARACTER ||--o{ STUDIO_STATE : "se elige en"
    PRESET ||--o{ STUDIO_STATE : "se aplica a"
    GESTURE ||--o{ ARM_POSE : "produce"
    TRACKED_CHANNELS ||--o{ STUDIO_STATE : "sobrescribe cuatro valores de"
    ARM_POSE ||--o{ STUDIO_STATE : "la cámara manda sobre el gesto en"
    CHARACTER {
        string id
        string model
        string accent
        boolean emotions
        boolean eyes
        number zoom
        number lift
    }
    PRESET {
        string id
        number smile
        number blink
        number turn
        number tilt
        number joy
        number sorrow
        number angry
        number fun
    }
    STUDIO_STATE {
        string locale
        string model
        number smile
        number blink
        number turn
        number tilt
        number strength
        number joy
        number sorrow
        number angry
        number fun
    }
    TRACKED_CHANNELS {
        number smile
        number blink
        number turn
        number tilt
    }
    ARM_POSE {
        string source
        vec3 left_upper
        vec3 left_lower
        vec3 right_upper
        vec3 right_lower
    }
    GESTURE {
        string id
        number frequency_hz
    }
```

Reglas de validación (`src/domain.ts`, estrictas):

- Porcentajes de 0 a 100; giro de −35° a 35° e inclinación de −20° a 20°; ningún valor infinito ni campos desconocidos.
- El seguimiento solo puede escribir los cuatro canales de `TRACKED_CHANNELS`; nunca toca las emociones ni la intensidad.
- Las direcciones de los brazos deben ser vectores unitarios; una dirección ausente es válida y deja ese tramo en su postura de reposo.
- Un valor inválido en la URL vuelve a un estado seguro.

### 8.2 Producción: preferencias locales versionadas (opcional)

La especificación contempla presets locales versionados (intensidad, avatar y calidad) y excluye guardar imágenes. Si se implementan, serían un único documento en `localStorage`:

```mermaid
erDiagram
    PREFERENCES {
        number schema_version
        string locale
        string character_id
        number strength
        string quality
        boolean arms
    }
```

- Se valida con Zod al leerlo; si no cumple el esquema o la versión es desconocida, se descarta y se usan los valores por defecto.
- Nunca incluye imágenes, fotogramas, puntos del rostro ni resultados del seguimiento.
- La página de privacidad debe declarar su existencia antes de implementarlo.

## 9. Conceptos transversales

- **Minimización de datos:** del rostro se toman cuatro canales (apertura de boca, parpadeo, giro e inclinación); del cuerpo, solo la dirección de cada tramo del brazo, sin posiciones ni longitudes. No se identifican personas ni se clasifican emociones.
- **Ciclo de vida de la cámara:** inicio solo con clic, sin audio; detención al terminar, al desmontar la interfaz, al cambiar de idioma, al ocultar la pestaña, al abandonar la página y al cancelar una carga. Un contador de generaciones evita que un arranque antiguo reactive la cámara.
- **Calibración:** la persona fija su expresión neutra; el seguimiento resta esa línea base y mantiene el aviso durante 2 s.
- **Renderizado:** bajo demanda (`frameloop="demand"`), con resolución limitada a 1,5 y preferencia de GPU de bajo consumo; el movimiento en reposo solo se activa con la pestaña visible, la escena en pantalla y sin preferencia de movimiento reducido, y con un intervalo de 30 fotogramas por segundo.
- **Accesibilidad:** todo está disponible sin cámara, con teclado y foco visible, con mensajes de estado en texto, movimiento reducido respetado y alternativa 2D. axe sin infracciones a 390 y 1440 px.
- **Idioma:** español e inglés; el idioma se conserva en la URL y cambiarlo libera la cámara.
- **Licencias y procedencia:** cada personaje y cada binario tiene su procedencia y su huella SHA-256 documentadas.

### Amenazas y controles

| Amenaza | Control | Estado |
|---|---|---|
| Un fotograma o un dato del rostro sale del dispositivo | Inferencia local; `connect-src 'self' blob:` por `<meta>`; prueba automática sin peticiones externas con los modelos reales | Implementado |
| Telemetría de una dependencia | Una versión anterior de la librería la hizo en una prueba; se sustituyó por la 0.10.35 y Google confirmó que ese SDK web no la incluye; la política y la prueba detectarían una regresión | Implementado; revisión de avisos de terceros pendiente |
| La cámara queda encendida | Ciclo de vida descrito arriba, probado con permiso tardío, carga cancelada, cambio de idioma y ocultación | Implementado |
| Incrustación en una página ajena para abusar de la cámara | `Permissions-Policy: camera=(self)` y `frame-ancestors`, solo por cabecera HTTP; el `<meta>` no admite `frame-ancestors` | Diseñado |
| Contenido inyectado por la URL | Validación con Zod del fragmento; un valor inválido vuelve a un estado seguro | Implementado |
| Un modelo VRM manipulado o de licencia dudosa | Modelos propios del repositorio, con procedencia y huellas; la aplicación no admite cargas del visitante | Implementado |
| Carga de WASM o *worker* bloqueada | Respaldo al hilo principal y mensaje de texto; los controles manuales siguen disponibles | Implementado |
| Datos faciales conservados por descuido | Ningún almacenamiento; si se añaden preferencias, un esquema que excluye imágenes y resultados del seguimiento | Implementado, con una regla de diseño para el futuro |
| Dependencia comprometida | `npm audit`, Dependabot, acciones fijadas por *commit* y archivo de bloqueo | Implementado |

## 10. Calidad

| Atributo | Escenario | Verificación |
|---|---|---|
| Privacidad | Con la cámara y los modelos reales no hay peticiones a otros orígenes | Prueba automática con cámara falsa |
| Fiabilidad | Un permiso denegado, un modelo ausente o una pérdida de WebGL no dejan la interfaz inservible | Pruebas de cada caso |
| Accesibilidad | La interfaz se usa con teclado y se anuncian los estados | axe en tres navegadores; revisión con lector de pantalla pendiente |
| Rendimiento | La escena sigue siendo fluida en un equipo de gama media | Medición declarada, pendiente (fase 3 de la [hoja de ruta](ROADMAP.md)) |
| Eficiencia de carga | Sin cámara no se descargan los modelos de seguimiento | Garantizado por el código (el módulo de seguimiento se importa solo tras el clic); sin una prueba automática específica todavía |
| Portabilidad | Funciona en Chromium, Firefox y WebKit | Pruebas en los tres; WebKit se ejecuta en CI. Firefox y WebKit verifican controles, selector de personajes e idioma, y exigen el modelo 3D solo si el motor ofrece WebGL; en caso contrario exigen el respaldo 2D |

## 11. Riesgos y deuda técnica

| Riesgo o deuda | Efecto | Tratamiento |
|---|---|---|
| El rendimiento con delegado CPU no se midió en equipos reales | Un equipo modesto podría ir lento | Medición y evaluación del delegado GPU en la fase 3 |
| Falta la revisión de avisos de terceros del binario de MediaPipe | No se puede distribuir con garantías | Fase 2 de la hoja de ruta; bloquea la publicación en producción |
| La política de contenido por `<meta>` es parcial | No cubre `frame-ancestors` ni `Permissions-Policy` | Cabeceras HTTP en el alojamiento (ADR 0005) |
| La precisión se probó con cámara falsa | Los resultados no certifican el seguimiento con personas reales | Fase 4: dispositivos y personas reales, con consentimiento |
| Los activos pesados no tienen nombre con huella | Una caché larga serviría una versión antigua tras actualizar | Nombres versionados (ADR 0006) |
| El repositorio pesa unos 55 MB por los binarios | Clonado más lento; cada actualización de MediaPipe añade unos 33 MB al historial | Actualizar con poca frecuencia; no se justifica Git LFS con el mayor archivo en unos 11 MB |
| El modelo de pose lite no cubre varias personas, más de 4 m ni una cabeza fuera de plano | Brazos incorrectos en esos casos | Documentado como límite; los gestos manuales son la alternativa |
| WebKit no se ejecuta en el equipo de desarrollo (falta una biblioteca del sistema) | Un fallo de WebKit se vería solo en CI | CI ejecuta los tres navegadores |
| Firefox y WebKit pueden carecer de WebGL en un ejecutor de CI sin GPU | El modelo 3D no se verifica en esos motores durante la integración continua | La prueba exige el modelo si hay WebGL y el respaldo 2D si no, e indica cuál comprobó; el modelo 3D se verifica en Chromium con WebGL por software |

## 12. Glosario

| Término | Significado |
|---|---|
| VRM | Formato abierto de personajes 3D humanoides sobre glTF, con huesos y formas de expresión estandarizados |
| *Blendshape* | Forma de expresión de un modelo 3D cuyo peso, de 0 a 1, deforma la malla (boca, ojos, cejas) |
| MediaPipe Tasks Vision | Biblioteca de Google para ejecutar modelos de visión, como Face Landmarker y Pose Landmarker, en el navegador |
| Face Landmarker | Modelo que detecta puntos del rostro y entrega *blendshapes* |
| Pose Landmarker lite | Modelo ligero que detecta puntos del cuerpo; aquí solo se usan hombro, codo y muñeca |
| WASM | WebAssembly: formato de código que el navegador ejecuta a velocidad cercana a la nativa |
| *Worker* | Hilo de ejecución del navegador separado de la interfaz |
| `ImageBitmap` | Imagen ya decodificada que puede transferirse a un *worker* sin copiarla |
| Delegado CPU o GPU | Dónde ejecuta MediaPipe la inferencia: en el procesador o en la tarjeta gráfica |
| Renderizado bajo demanda | La escena solo se redibuja cuando algo cambia, no en cada fotograma de pantalla |
| CC0 | Dedicación al dominio público de Creative Commons: sin restricciones de uso |
| CSP | Política de seguridad de contenido: lista de orígenes y acciones permitidos a una página |
| `Permissions-Policy` | Cabecera que limita qué funciones del navegador, como la cámara, puede usar la página y sus marcos |
