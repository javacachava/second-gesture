# ADR 0004: Inferencia local con MediaPipe Tasks Vision

- **Estado:** aceptada e implementada en el prototipo. La revisión de avisos de terceros del binario precompilado sigue pendiente.
- **Fecha:** 2026-12-26 (formaliza decisiones aplicadas en el código desde el 24 de diciembre de 2026)

## Contexto

La [especificación](../SPEC.md) pide seguimiento facial en el navegador, suavizado temporal, ningún *back end* y ninguna grabación ni transferencia de fotogramas. Los datos del rostro son sensibles: un fotograma permite reconocer a una persona y los puntos del rostro permiten reconstruir su expresión. El diseño debe, por tanto, impedir por construcción que esa información salga del dispositivo, y no limitarse a prometerlo.

El [ADR 0001](0001-avatar-y-camara.md) fijó una cámara optativa con MediaPipe en un *worker* local y el [ADR 0003](0003-brazos-con-pose.md) añadió los brazos con un segundo modelo. Este ADR deja por escrito las alternativas que se descartaron y las reglas que gobiernan la inferencia.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **MediaPipe Tasks Vision en el navegador, con WebAssembly y delegado CPU** (elegida) | Sin servidor y sin salida de imágenes; el Face Landmarker entrega *blendshapes* y el Pose Landmarker puntos del cuerpo; modo `VIDEO` y Apache 2.0 | El binario pesa unos 11 MB, los modelos 3,8 y 5,8 MB, y es un binario precompilado cuyos avisos de terceros hay que revisar |
| Inferencia en un servidor propio o en un servicio de visión en la nube | Permite modelos más grandes y no carga el equipo de la persona | Exige enviar vídeo fuera del dispositivo, con consentimiento, retención, cifrado y latencia de red; contradice la especificación |
| Otra biblioteca de inferencia en el navegador (por ejemplo, TensorFlow.js con un modelo de puntos del rostro) | Misma familia de ejecución local | No se evaluó en este prototipo; se reevaluaría si MediaPipe dejara de mantenerse o de entregar *blendshapes* |
| Solo controles manuales, sin cámara | Cero riesgo de privacidad | Pierde el propósito del estudio; se conserva como modo alternativo, no como sustituto |

## Decisión

1. **Dos modelos de MediaPipe Tasks Vision 0.10.35 en un *worker* clásico**, en modo `VIDEO`: Face Landmarker (`numFaces: 1`, con *blendshapes*) y Pose Landmarker lite (`numPoses: 1`). Delegado `CPU`. Si el navegador no admite `Worker` o `createImageBitmap`, el mismo código corre en el hilo principal.
2. **Minimización de datos.** Del rostro solo se toman cuatro canales: apertura de la boca (a partir de `jawOpen`), parpadeo (media de ambos ojos), giro de la cabeza (por el desplazamiento de la nariz entre dos puntos laterales) e inclinación (por el ángulo de la línea de los ojos). Del cuerpo solo se toma la **dirección** de cada tramo, de hombro a codo y de codo a muñeca, con una visibilidad mínima del 50 % y una longitud mínima del segmento; nunca posiciones ni longitudes. No se identifican personas ni se clasifican emociones.
3. **Los resultados se validan antes de llegar al estado.** Los canales se acotan y se suavizan con un filtro exponencial; las direcciones de los brazos deben ser vectores unitarios según el esquema Zod, y todo lo que no cumpla se descarta. El seguimiento solo puede escribir sus cuatro canales; no puede tocar las emociones ni la intensidad.
4. **Calibración.** La persona fija su expresión neutra y el seguimiento resta esa línea base.
5. **Todo del mismo origen y sin telemetría.** El paquete se fija en la versión 0.10.35 con la huella SHA-256 del archivo npm y la de cada modelo. Una versión anterior de la biblioteca hizo una petición de telemetría durante una prueba con cámara simulada y se sustituyó; Google confirmó en la [incidencia 6306](https://github.com/google-ai-edge/mediapipe/issues/6306) que el SDK web de esa generación no incluye telemetría y permite bloquear destinos externos. La política de contenido (`connect-src 'self' blob:`) cierra el resto.
6. **Los modelos se piden solo con la cámara encendida.** El módulo de seguimiento se importa tras el clic; el modelo de pose se descarga únicamente si la opción de brazos está activa.

## Consecuencias

- **La privacidad es una propiedad de la arquitectura:** no existe ninguna ruta de código que envíe un fotograma, porque no hay servidor al que enviarlo y la política bloquea otros orígenes.
- **El rendimiento depende del dispositivo.** La inferencia corre en CPU en el equipo de la persona (ver el [ADR 0007](0007-presupuesto-de-rendimiento-y-degradacion-adaptativa.md)).
- **El peso de la descarga es considerable** y se gestiona con cargas condicionales (ver el [ADR 0006](0006-activos-pesados-y-alojamiento-estatico.md)).
- **La precisión es la del modelo lite.** La ficha del modelo de pose declara fuera de alcance a varias personas a la vez, una distancia mayor de 4 m y una cabeza no visible; con más de un rostro, el seguimiento toma uno solo.
- **Un binario precompilado entra en el repositorio.** Su licencia es Apache 2.0 según las fichas, pero el paquete npm no incluye un archivo `NOTICE` propio: la revisión de avisos de terceros es condición para publicar (fase 2 de la [hoja de ruta](../ROADMAP.md)).
- **Actualizar MediaPipe exige repetir la verificación:** una versión nueva podría reintroducir telemetría; la prueba de peticiones externas y la política de contenido la detectarían.

## Verificación

- Hecha: la prueba con el modelo local real y una cámara falsa comprueba que no hay peticiones a otros orígenes y que las pistas se liberan; otra prueba verifica que la política bloquea conexiones externas en la página y en el *worker*; las matemáticas de los canales y de las direcciones se prueban con cifras reales del modelo.
- Prevista: pruebas con cámara física y personas reales (fase 4) y revisión de avisos de terceros (fase 2).

## Referencias

- [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) · [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)
- [Ficha del modelo BlazePose GHUM 3D](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf)
- [Paquete `@mediapipe/tasks-vision` 0.10.35](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.35)
- [Incidencia sobre telemetría del SDK web](https://github.com/google-ai-edge/mediapipe/issues/6306)
