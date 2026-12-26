# Operación y límites

Puerto de desarrollo 4334 y preview 4335. No hay secretos ni variables obligatorias. Al ejecutar `npm test` debe estar activa la aplicación; por defecto se usa desarrollo, y `GESTURE_ORIGIN` permite probar preview. Se requiere un navegador Playwright y Google Chrome en `/usr/bin/google-chrome` o `CHROMIUM_PATH`.

La carpeta `public/tracking/assets/mediapipe` contiene modelo y variantes WASM locales; no debe excluirse al construir. La descarga de dichos recursos empieza al solicitar cámara; el modelo de pose (unos 6 MB) se pide además solo si la opción de brazos está activa. La app asume despliegue en `/`; comprueba CSP, HTTPS, permisos, ruta de recursos, licencias y límites de dispositivos en un entorno real antes de distribuir. No existen registros ni servicios de captura; no añadir datos sensibles para revisar esta demo.
