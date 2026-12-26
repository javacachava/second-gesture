# ADR 0007: Presupuesto de rendimiento y degradación adaptativa

- **Estado:** aceptada. La separación entre inferencia y renderizado, la cadencia acotada y la adaptación de la pose están implementadas; la medición en dispositivos declarados, la evaluación del delegado GPU y los niveles de calidad visibles son diseño.
- **Fecha:** 2026-12-26

## Contexto

La [especificación](../SPEC.md) exige medir los fotogramas por segundo en un dispositivo declarado y degradar la calidad cuando haga falta, con el bucle de renderizado separado de la inferencia. La inferencia corre en el equipo de la persona, sin servidor al que delegar, así que el rendimiento depende de hardware que no se controla: un portátil moderno y un teléfono modesto son el mismo código con presupuestos muy distintos.

Hoy no existen mediciones en hardware real. Las pruebas automáticas usan una cámara falsa del navegador y comprueban que el flujo funciona, no cuánto tarda. Este ADR registra lo que ya está implementado y fija cómo se medirá lo que falta.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Cadencia acotada, un solo fotograma en vuelo y adaptación de la pose por tiempo medido** (hoy) | Simple, predecible y se adapta al equipo sin detectar su modelo | La cadencia de 100 ms limita la fluidez del seguimiento incluso en equipos potentes |
| Procesar todos los fotogramas del vídeo | Menor latencia | Mayor consumo de CPU y batería; sin un control, un equipo lento acumularía retraso |
| Delegado GPU de MediaPipe | Mayor rendimiento potencial en inferencia | No evaluado en este proyecto; comparte el contexto WebGL con la escena y puede comportarse distinto según el controlador; solo se adopta con datos |
| Calidad fija | Sin lógica adicional | Falla en equipos lentos: retraso acumulado o interfaz poco útil |
| Decidir por heurísticas del dispositivo (`hardwareConcurrency`, memoria) | Evita medir en ejecución | Poco fiables y aproximadas; el tiempo real por fotograma es una señal mejor |

## Decisión

**Implementado hoy:**

1. **Inferencia y renderizado desacoplados.** La escena usa `frameloop="demand"`: solo se redibuja cuando algo cambia (`invalidate()`), con resolución limitada a 1,5 y preferencia de GPU de bajo consumo. El movimiento en reposo se activa solo con la pestaña visible, la escena en pantalla y sin preferencia de movimiento reducido, con un intervalo de 30 fotogramas por segundo.
2. **Cadencia acotada.** El seguimiento toma una muestra como máximo cada 100 ms, con un solo fotograma en vuelo, y lo entrega al *worker* como `ImageBitmap` en la lista de transferencia, sin copiarlo.
3. **Adaptación de la pose.** El *worker* mantiene una media móvil del tiempo por fotograma. Si pasa de 120 ms, mide la pose en uno de cada dos fotogramas; si baja de 90 ms, vuelve a medirla en cada uno. La diferencia entre los dos umbrales evita oscilaciones.
4. **Vigilancia de tiempos.** Un temporizador de vigilancia de 8 s sobre el fotograma en curso y un límite de 15 s para que el *worker* esté listo; si se agotan, el seguimiento se detiene con un mensaje y los controles manuales siguen disponibles.
5. **Suavizado.** Filtro exponencial de factor 0,35 con límites, para que la cadencia baja no se vea a saltos.
6. **Respaldos.** Seguimiento en el hilo principal si no hay `Worker` o `createImageBitmap`; personaje 3D de respaldo y escena 2D en SVG si falta WebGL o se pierde el contexto.

**Objetivo (sin implementar):**

7. **Protocolo de medición** en tres perfiles de dispositivo declarados (gama baja, media y alta, cada uno con sistema y navegador y su versión). Se ejecuta con una entrada reproducible (un vídeo grabado como cámara falsa) y de forma manual con cámara real. Se miden, con tres repeticiones de un minuto después de un calentamiento:
   - tiempo de inferencia por fotograma, con mediana y percentil 95;
   - fotogramas por segundo del renderizado;
   - latencia entre el movimiento y su reflejo en pantalla;
   - descarga transferida real de los recursos del mismo origen (con `transferSize`);
   - memoria, desde las herramientas del navegador.
   Los resultados se publican en `docs/performance.md` junto con las versiones. No hay telemetría: las medidas se toman y se leen en local.
8. **Umbrales de aceptación.** Se fijan antes de medir y se anotan en ese documento. Hipótesis de partida, sujeta a revisión: que la mediana de la inferencia por fotograma sea menor que el intervalo de muestreo de 100 ms en el perfil de gama media, para que cada muestra se procese.
9. **Niveles de calidad visibles** (propuesta, por validar con los datos): *Alto* (rostro y brazos, pose en cada fotograma), *Medio* (pose en uno de cada dos) y *Bajo* (solo rostro, con los gestos manuales para los brazos). La interfaz muestra el nivel activo y deja forzar uno.
10. **Evaluación del delegado GPU.** Se compara con el delegado CPU en cada perfil; se adopta solo si mejora la mediana y el percentil 95 sin pérdidas de contexto, con vuelta automática a CPU si la creación del delegado falla.
11. **Lógica de adaptación como función pura.** Se extrae del *worker* para cubrirla con pruebas de tiempos sintéticos (umbrales, histéresis y recuperación).
12. **Revisar `preserveDrawingBuffer`.** Hoy el lienzo lo conserva para exportar el retrato PNG; se evaluará su costo y si basta con redibujar y capturar bajo demanda.

## Consecuencias

- **Una cadencia de 10 muestras por segundo con suavizado introduce una latencia perceptible.** El protocolo debe medirla; si resulta alta en equipos capaces, se podrá subir la cadencia en los perfiles que lo admitan.
- **La degradación automática debe ser comprensible:** se muestra el nivel activo y se puede forzar, para que una caída de calidad no parezca un fallo.
- **Medir exige dispositivos.** Hasta entonces, el rendimiento queda declarado como no medido en la documentación pública.
- **El delegado GPU puede mejorar el rendimiento y empeorar la estabilidad;** por eso no se adopta sin datos y mantiene la vuelta a CPU.

## Verificación

- Hecha: pruebas del dominio y de las matemáticas del seguimiento con cifras reales del modelo; pruebas con señales sintéticas de calibración, pérdida del rostro, cancelación y permisos; respaldo sin *worker*; pérdida de WebGL con vuelta a la escena 2D; siete anchos de pantalla de 320 a 1920 px.
- Prevista: el protocolo del punto 7 en tres dispositivos, las pruebas de la función de adaptación y la comparación de delegados.

## Referencias

- [MediaPipe: Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) · [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)
- [React Three Fiber: renderizado bajo demanda](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
- [MDN: `createImageBitmap`](https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap)
