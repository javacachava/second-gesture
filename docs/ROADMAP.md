# Hoja de ruta hacia producción

La [especificación](SPEC.md) define el producto final; esta hoja de ruta ordena el trabajo restante para llegar a él. Cada fase termina con criterios de salida comprobables. No hay fechas: el orden y los criterios importan más que el calendario.

Second Gesture no necesita servidor para llegar a producción: el producto final es la misma aplicación cliente, endurecida, medida y con sus licencias revisadas. Por eso las fases no construyen un *back end*, sino que cierran las brechas entre un prototipo que funciona en el equipo de quien lo desarrolló y un sitio que se puede publicar con garantías.

## Situación actual

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Estudio con seis personajes, seguimiento de rostro y brazos, gestos manuales y retrato PNG, en español e inglés | Hecha (v0.1.0) |
| 1 | Cabeceras de seguridad, política de contenido completa, nombres versionados y presupuesto de activos en CI | Pendiente |
| 2 | Revisión de avisos de terceros del binario de MediaPipe e inventario de licencias | Pendiente |
| 3 | Medición de rendimiento en dispositivos declarados, evaluación del delegado GPU y niveles de calidad | Pendiente |
| 4 | Pruebas con cámara física, móviles reales, lector de pantalla y personas reales | Pendiente |
| 5 | Preferencias locales versionadas (opcional) | Pendiente |
| 6 | Personajes propios y flujo de preparación con Blender (opcional) | Pendiente |

## Fase 1: cabeceras de seguridad, nombres versionados y presupuesto de activos

- Archivo de cabeceras del alojamiento con `Permissions-Policy: camera=(self)`, política de contenido completa y `frame-ancestors`, según el [ADR 0005](adr/0005-privacidad-por-diseno-y-cabeceras-de-despliegue.md). La política se prueba primero en modo solo informe y después se aplica.
- Nombres con huella para los activos pesados que hoy no la tienen (WASM, modelos del seguimiento y personajes) y cabeceras de caché larga, según el [ADR 0006](adr/0006-activos-pesados-y-alojamiento-estatico.md).
- Comprobación en CI de que ningún archivo de `dist/` supera los 25 MiB del alojamiento y de que el número de archivos queda por debajo del límite.
- Verificar si alguna ruta del código usa la variante `module` de WASM; si no, evaluar retirarla para reducir el tamaño del repositorio.
- **Salida:** un script comprueba contra el despliegue de pruebas que las cabeceras esperadas están presentes; la suite completa pasa servida bajo la política completa; una prueba confirma que otro origen no puede incrustar la página; CI falla ante un archivo de más de 25 MiB.

## Fase 2: avisos de terceros y licencias

- Revisar los avisos de terceros del binario precompilado de MediaPipe (el paquete npm no incluye un archivo `NOTICE` propio) y registrar el resultado.
- Generar un `THIRD-PARTY-NOTICES.md` con la licencia de cada dependencia de ejecución y de cada activo incluido, enlazado desde la aplicación.
- Añadir a CI un verificador de licencias de las dependencias de npm con una lista de licencias permitidas.
- **Salida:** el inventario está completo y revisado; CI falla si entra una dependencia con una licencia no permitida; la revisión de MediaPipe queda registrada en [QA.md](QA.md). Esta fase **bloquea** la publicación en producción.

## Fase 3: rendimiento medido y niveles de calidad

- Definir los dispositivos declarados (al menos un equipo de gama baja, uno de gama media y uno de gama alta, con sistema y navegador) y el protocolo del [ADR 0007](adr/0007-presupuesto-de-rendimiento-y-degradacion-adaptativa.md).
- Medir por dispositivo el tiempo de inferencia por fotograma (mediana y percentil 95), los fotogramas por segundo del renderizado, la latencia entre el movimiento y la pantalla, la memoria y la descarga real transferida.
- Comparar el delegado CPU con el delegado GPU de MediaPipe y decidir con datos, con vuelta automática a CPU si el delegado GPU no se crea.
- Extraer la lógica de adaptación del *worker* a una función pura, cubrirla con pruebas de tiempos sintéticos e implementar los niveles de calidad visibles para la persona usuaria.
- **Salida:** un informe `docs/performance.md` con las tablas por dispositivo y la decisión sobre el delegado; los niveles de calidad están probados con tiempos sintéticos; la interfaz muestra el nivel activo.

## Fase 4: pruebas con dispositivos y personas reales

- Cámara física en tres condiciones de luz (luz de día, luz artificial y contraluz) y con personas distintas, con su consentimiento y sin conservar imágenes.
- Un teléfono Android y un iPhone reales; Safari de escritorio.
- Revisión manual con un lector de pantalla en cada sistema disponible.
- **Salida:** un registro fechado en [QA.md](QA.md) con dispositivo, sistema, navegador y versión de cada prueba; los fallos quedan como incidencias. La precisión del seguimiento solo se afirma con lo que este registro respalde.

## Fase 5: preferencias locales versionadas (opcional)

- Un único documento en `localStorage` con versión de esquema, validado con Zod y descartado si no cumple, según la sección 8.2 de [ARCHITECTURE.md](ARCHITECTURE.md).
- Actualizar antes la declaración de privacidad del sitio que aloje la demostración.
- **Salida:** las preferencias persisten entre visitas; un valor corrupto vuelve a los valores por defecto; una prueba confirma que nunca se guardan imágenes ni resultados del seguimiento.

## Fase 6: personajes propios y flujo con Blender (opcional)

- Guía y verificador para añadir un personaje: tamaño, texturas de hasta 1024 px, formas de expresión necesarias, huesos de los brazos y ficha de procedencia con huella.
- Si se modelan personajes propios, un ADR con el flujo de Blender, la licencia y la autoría.
- **Salida:** añadir un personaje sigue una lista de comprobación automática que falla si falta una forma de expresión o excede el presupuesto de peso.

## Preguntas abiertas

| Pregunta | Quién decide | Cuándo |
|---|---|---|
| Qué dispositivos se declaran para la medición | Autoría | Antes de la fase 3 |
| Si el delegado GPU mejora el rendimiento sin inestabilidad en los dispositivos declarados | Medición | Fase 3 |
| Alojamiento definitivo y si la demostración se incrusta en un marco de otra página | Autoría | Fase 1 |
| Licencia de reutilización del código | Autoría | Resuelto el 27 de diciembre de 2026: licencia MIT (archivo `LICENSE`) |
| Si se modelan personajes propios, con qué licencia y quién los autoriza | Autoría | Fase 6 |
| Si hace falta consentimiento por escrito para las pruebas de la fase 4 y cómo se conserva | Autoría | Antes de la fase 4 |

## Definición de terminado (todas las fases)

- Lint, tipos, compilación y pruebas pasan en CI; sin vulnerabilidades altas en `npm audit`.
- Documentación y ADR al día; registro de cambios actualizado.
- Sin credenciales ni datos personales en el repositorio; las imágenes de prueba son de licencia CC0 y su procedencia está registrada.
