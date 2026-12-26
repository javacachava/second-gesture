# ADR 0005: Privacidad por diseño y cabeceras de despliegue

- **Estado:** parcialmente implementada. El ciclo de vida de la cámara y la política mínima por `<meta>` existen; las cabeceras HTTP son diseño para producción.
- **Fecha:** 2026-12-26

## Contexto

La aplicación pide acceso a la cámara, una de las funciones más sensibles del navegador. Tres hechos delimitan el diseño:

- `getUserMedia` solo está disponible en un [contexto seguro](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia): HTTPS o `localhost`.
- La política de contenido (CSP) puede entregarse en un elemento `<meta>`, pero según MDN las directivas [`frame-ancestors`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors), [`report-uri`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/report-uri) y [`sandbox`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox) **no se admiten en `<meta>`**. Quien quiera impedir que otra página incruste la aplicación necesita una cabecera HTTP.
- [`Permissions-Policy`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy) es una cabecera HTTP: con `camera=(self)` la cámara queda disponible solo para el documento y los marcos del mismo origen, y con una lista vacía, como en `microphone=()`, se desactiva una función para todos los contextos.

Hoy el `index.html` lleva una política mínima por `<meta>`: `connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'`. Cubre las conexiones de salida, los *workers*, los complementos y la base de las rutas; no cubre `default-src`, `script-src` ni `frame-ancestors`.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| Solo `<meta>`, como hoy | Funciona en cualquier alojamiento y no requiere configuración | No cubre `frame-ancestors`, `sandbox` ni `Permissions-Policy`; la página podría incrustarse en otro sitio |
| **Cabeceras HTTP en el alojamiento estático** (objetivo) | Cobertura completa sin servidor; en Cloudflare Pages, un archivo `_headers` con hasta 100 reglas y 2.000 caracteres por línea | Depende del alojamiento y no puede probarse con `vite preview` |
| Cabeceras desde un servidor o una función propia | Permite valores dinámicos, como *nonces* | Añade cómputo y mantenimiento a una aplicación que hoy es solo archivos |
| Sin política, confiando en el código propio | Cero fricción | Un error o una dependencia comprometida podría sacar datos sin freno, lo cual no es aceptable con datos del rostro |

## Decisión

1. **Se conserva la política mínima por `<meta>`** como defensa que funciona en cualquier alojamiento.
2. **En producción se entregan cabeceras HTTP desde el alojamiento estático:**
   - `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. La aplicación no usa audio ni ubicación y pide la cámara con `audio: false`.
   - Una política de contenido completa, cuya propuesta inicial figura abajo.
   - `X-Content-Type-Options: nosniff`.
3. **La política completa se introduce en dos pasos:** primero con `Content-Security-Policy-Report-Only` y la suite completa de pruebas ejecutándose bajo la política, y después en modo de bloqueo. El *worker* clásico se crea desde un `Blob` y carga su código con `importScripts`: es la combinación que más probablemente exija ajustes, y por eso la política no se aplica sin probarla.
4. **Ciclo de vida de la cámara (implementado):** la cámara solo se pide tras un clic, sin audio; se libera al detener, al desmontar la interfaz, al cambiar de idioma, al ocultar la pestaña (`visibilitychange`), al abandonar la página (`pagehide`) y al cancelar una carga pendiente. Un contador de generaciones descarta los resultados de un arranque anterior, de modo que un permiso tardío no reactiva la cámara.
5. **Reglas de datos (implementadas):** ningún fotograma ni resultado del seguimiento se guarda o se envía; el retrato PNG se genera en el navegador solo bajo petición y se descarga localmente; la aplicación no guarda nada en el dispositivo; no se infieren identidad ni emociones.
6. **Verificación de cabeceras contra el despliegue:** un script comprueba las cabeceras esperadas en una URL desplegada y falla si falta alguna.

### Política de contenido: propuesta inicial, no probada

| Directiva | Valor propuesto | Motivo |
|---|---|---|
| `default-src` | `'self'` | Base restrictiva |
| `script-src` | `'self' 'wasm-unsafe-eval'` | `'wasm-unsafe-eval'` permite cargar y ejecutar WebAssembly sin habilitar la evaluación general de JavaScript |
| `worker-src` | `'self' blob:` | El *worker* se crea desde un `Blob`; ya vigente por `<meta>` |
| `connect-src` | `'self' blob:` | Ya vigente por `<meta>`; evita salidas a otros orígenes |
| `img-src` | `'self' data: blob:` | Miniaturas, texturas del modelo y retrato PNG; se ajusta al probar |
| `style-src` | `'self'`, más lo que exijan los estilos en línea de React | Se determina al ejecutar la suite bajo la política |
| `font-src` | `'self'` | Tipografías propias |
| `object-src` | `'none'` | Ya vigente por `<meta>` |
| `base-uri` | `'self'` | Ya vigente por `<meta>` |
| `form-action` | `'none'` | La aplicación no envía formularios |
| `frame-ancestors` | `'self'`, o `'none'` si el sitio no incrusta la demostración | Solo por cabecera |

## Consecuencias

- **Las cabeceras dependen del alojamiento** y no se pueden probar con el servidor local. La verificación ocurre contra el entorno de pruebas desplegado.
- **Una política demasiado estricta puede romper el seguimiento** (WebAssembly o *worker*): por eso se prueba primero en modo de solo informe y con la suite completa.
- **La política mínima por `<meta>` y la completa por cabecera conviven.** Una página puede tener varias políticas y el navegador aplica la intersección de todas.
- **La privacidad no depende de una cabecera:** aunque falten, no hay ninguna ruta de código que envíe un fotograma. Las cabeceras reducen el daño de un error o de una dependencia comprometida.
- **La política de datos debe seguir siendo verdadera:** si se añaden preferencias locales (fase 5 de la [hoja de ruta](../ROADMAP.md)), la declaración de privacidad del sitio se actualiza antes.

## Verificación

- Hecha: pruebas de liberación de la cámara (cambio de idioma, ocultación, cancelación, permiso tardío y pistas cerradas), de permiso denegado y de ausencia de peticiones externas con la cámara y los modelos reales.
- Prevista: script de cabeceras contra el despliegue de pruebas; la suite completa bajo la política en modo de solo informe y después de bloqueo; una prueba de que otro origen no puede incrustar la página.

## Referencias

- [MDN: `getUserMedia` y contexto seguro](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [MDN: `Permissions-Policy`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy) · [`script-src` y `'wasm-unsafe-eval'`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)
- [MDN: directivas de CSP que no se admiten en `<meta>`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)
- [Cloudflare Pages: archivo `_headers`](https://developers.cloudflare.com/pages/configuration/headers/) · [límites de Pages](https://developers.cloudflare.com/pages/platform/limits/)
- [OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/)
