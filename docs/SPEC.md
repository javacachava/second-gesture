# Especificación del producto: Second Gesture — Avatar digital

> Extracto del plan maestro. Describe la versión de producción objetivo. El prototipo implementa solo una parte; consulte la sección *Estado* del README.

**Slug:** `second-gesture`. **MVP:** seguimiento facial local y expresión de avatar 3D.

- Permiso explícito de cámara, vista previa opcional, un avatar GLB/VRM original o licenciado, cabeza y blendshapes de ojos/boca/cejas, calibración, control de intensidad, fallback manual de expresión, captura de imagen local opcional. No clonar cara/voz de terceros. Sin inferencia de emociones ni identidad.
- Arquitectura: React/Vite/TS, Three.js + React Three Fiber, MediaPipe Tasks Vision Face Landmarker, worker cuando sea compatible, Blender para rig; inferencia en navegador, suavizado temporal; render loop separado de inferencia. Modelo y WASM alojados bajo mismo origen cuando licencia permita. Sin backend ni grabación/transferencia de frames.
- Datos: presets locales versionados (intensidad, avatar, calidad), no imágenes almacenadas por defecto. Componentes CameraController, TrackingWorker, BlendshapeMapper, AvatarRenderer, Controls. Liberar cámara al detener/desmontar.
- Identidad: `#342453`, `#DDD2F4`, `#9279BD`, `#171320`; Space Grotesk (propuesta original; la aplicación `app-vite/` usa desde el 24 de diciembre de 2026 grafito, menta y coral con Archivo y Geist Mono, ver `DESIGN-SYSTEM.md`). Escenario 3D de estudio, malla geométrica, panel discreto de controles. No simular detección si no hay señal.
- Aceptación: activar y detener cámara, demostrar parpadeo y apertura de boca; negar permiso mantiene controles manuales; no solicitudes de red con video; fallback ante WebGL/MediaPipe no disponible; medir FPS en dispositivo declarado y degradar calidad.
- Excluye: cuerpo completo (la aplicación `app-vite/` sigue solo los brazos, hasta la muñeca; no piernas, torso ni dedos), animación fotorrealista, voz clonada, streaming remoto, identificación biométrica.



