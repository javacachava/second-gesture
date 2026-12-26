# Arquitectura

```mermaid
flowchart LR
  UI[Controles React ES/EN] --> Schema[Valores validados Zod]
  Schema --> Scene[Escena React Three Fiber diferida]
  Scene --> VRM[Seis personajes VRM CC0 locales]
  Scene --> F3[Personaje 3D de respaldo]
  Scene --> F2[SVG de respaldo]
  UI -->|solo al iniciar| Tracker[Seguimiento local opcional]
  Tracker --> Worker[Worker y MediaPipe locales: rostro y pose]
  Tracker -->|valores acotados| Schema
  Tracker -->|direcciones de brazos validadas| Arms[Brazos: la cámara manda sobre el gesto]
  Gestures[Gestos manuales de brazos] --> Arms
  Arms --> Scene
  Scene -->|solo al solicitar| PNG[PNG generado en navegador]
```

Los personajes viven en `src/characters.ts` (modelo, miniatura, acento, si tienen formas de emoción y ojos visibles, y el encuadre). `src/models.ts` descarga cada archivo una sola vez y lo guarda en memoria como promesa; el selector lo precarga al apuntarlo o enfocarlo, y el modelo anterior sigue en pantalla hasta que el nuevo está listo. Al cargar, `Scene.tsx` escala y coloca el modelo por la distancia de la cabeza a la coronilla y mide el giro que baja cada brazo. El movimiento en reposo solo se activa con la pestaña visible, el escenario en pantalla y sin preferencia de movimiento reducido; fuera de ello el bucle sigue bajo demanda. La cámara está en el gancho `src/useCamera.ts`; además de los valores del rostro entrega las direcciones de los brazos y el estado del modelo de pose. La escena se renderiza bajo demanda; el estado de los controles es temporal en memoria y el tracker se carga solo al pulsar «Iniciar cámara». Un token de generación invalida peticiones tardías y se detienen las pistas de video al cerrar u ocultar. Si no hay rostro se conservan los controles manuales. La limitación de conexiones `connect-src 'self' blob:` se instala mediante meta CSP; el servidor final debe añadir cabeceras adecuadas y comprobar la política. No se almacenan ni transmiten cuadros de cámara; sin embargo, un proveedor de alojamiento sirve la aplicación y sus recursos si se publica.

Brazos. El Face Landmarker no ve el cuerpo, de modo que los brazos usan un segundo modelo, Pose Landmarker lite (unos 6 MB), que vive en el mismo worker y solo se descarga si la opción «Seguir también mis brazos» está activa (lo está por defecto) y se inicia la cámara; se puede apagar con la cámara encendida. Del modelo solo se toma la dirección de cada tramo (hombro a codo y codo a muñeca) en coordenadas del mundo y sin longitudes: `public/tracking/tracking-math.js` las pasa al espacio del escenario y `acceptArms`, en `src/domain.ts`, las valida como vectores unitarios. `src/arms.ts` apunta cada hueso hacia su dirección partiendo de la postura de reposo que trae el modelo, así que funciona con los seis rigs aunque sus brazos midan distinto. `src/gestures.ts` ofrece tres gestos manuales (Reposo, Saludo y Celebrar) para quien no usa cámara; lo que ve la cámara manda sobre el gesto, tramo por tramo, y el gesto vuelve cuando los brazos salen del encuadre. La cámara del escenario se aleja solo cuando una mano sube por encima del hombro o un brazo se extiende hacia un lado, no por el mero hecho de seguir los brazos, y con movimiento reducido las poses se aplican sin transición y el saludo no se agita. No se siguen dedos: los seis modelos traen entre 6 y 30 huesos de dedos distintos, de modo que el resultado no sería coherente. Si el modelo de pose falla, la cara sigue funcionando y la opción queda apagada hasta reiniciar la cámara. Sin soporte de Worker ambos modelos corren en la página.

Referencias técnicas: [React Three Fiber](https://r3f.docs.pmnd.rs/), [renderizado bajo demanda](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [expresiones VRM](https://vrm.dev/en/vrm/vrm_features/) y [MediaStreamTrack.stop](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop).
