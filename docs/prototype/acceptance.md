# Validación · 2 diciembre 2026

En la compilación servida localmente: lint, tipos, build y `npm ci --dry-run`; `npm audit --audit-level=high` informó 0 vulnerabilidades. Las pruebas ejercitan límites, siete anchos Chromium (320–1920), axe a 390 y 1440, cambios visibles de gesto y orientación, PNG de 900 × 1100, idioma, modelo ausente, pérdida WebGL y respaldo 2D. Se probó el modelo local real con cámara falsa; con señales sintéticas se verificaron calibración, pérdida de rostro, cierre al ocultar, cancelación, permisos y liberación de pistas. Firefox y WebKit automatizados recorrieron controles e idioma. No se usó cámara física ni se hicieron pruebas manuales con lector de pantalla.

El PNG y el avatar son locales; los datos de prueba y la cámara simulada no certifican precisión facial con usuarios reales. El puntaje de interfaz del portafolio continúa provisional; no es certificación de seguridad ni de producción.

# Validación · 24 diciembre 2026

Contra `vite preview` en este equipo: `eslint src`, `tsc --noEmit`, `npm run build`, `tests/domain.mjs` y `tests/site.mjs` correctos en Chromium (siete anchos de 320 a 1920 px, axe sin infracciones a 390 y 1440 px, los seis personajes, PNG de 900 × 1100, demostración, movimiento en reposo, modelo ausente, pérdida de WebGL y las pruebas de cámara con señales sintéticas y con cámara falsa) y en Firefox. No se ejecutó WebKit (falta `libmanette-0.2.so.0`), ni se probó cámara física, móvil real ni lector de pantalla. Los resultados con cámara falsa y señales artificiales no certifican la precisión del seguimiento.

# Validación de brazos · 24 diciembre 2026

Contra `vite preview` en este equipo: `eslint src`, `tsc --noEmit`, `npm run build`, `tests/domain.mjs` (incluye datos de brazos, matemática con cifras reales del modelo, gestos y apuntado de huesos) y `tests/site.mjs` (25 pasos en Chromium y Firefox, con seguimiento de brazos mediante un worker de prueba, respaldo sin Worker con los modelos reales y gestos manuales en los seis personajes) correctos. Se probó a mano, con dos fotografías CC0 como cámara falsa, la cadena completa con los modelos reales, también en la compilación publicada bajo `/demos/second-gesture/`. No se ejecutó WebKit (falta `libmanette-0.2.so.0`) ni se probó cámara física, una persona real en directo, móvil real o lector de pantalla. Las cifras de tiempo se midieron sin GPU y solo orientan.
