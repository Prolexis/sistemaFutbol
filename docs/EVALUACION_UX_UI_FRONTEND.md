# Evaluación UX/UI y Rediseño Frontend — `sistemaFutbol` (Prompt 9)

**Módulo intervenido:** `api-gateway/src/main/resources/static/`  
**Rama:** `rama_Germain`  
**Arquitectura preservada:** 100% compatible con API Gateway, Eureka Server, Spring Cloud LoadBalancer y los 3 microservicios de negocio sin alterar endpoints ni bases de datos.

---

## 1. Problemas Encontrados en la Auditoría UX/UI (Fase 1)

1. **Contraste insuficiente en Modo Oscuro y Modo Claro (WCAG 2.2 AA):**
   - `--text-muted` (`#64748b`) sobre `--card-bg` (`#131929`) en modo oscuro tenía ~3.3:1 (**fallaba AA >= 4.5:1**), y sobre `--bg-page` (`#f8fafc`) en claro bajaba a 4.37:1.
   - Los badges del podio (`#fef3c7` / `#fff7ed`) no estaban adaptados al modo oscuro.
2. **Brechas de accesibilidad (WCAG 2.2 AA):**
   - Faltaba enlace "Saltar al contenido principal" (`skip-link`).
   - Faltaba un `<h1>` semántico (saltaba de `<span>` a `<h2>` y luego `<h4>`).
   - Varios campos (`#inputBuscarEquipo`, filtros de encuentros) tenían `outline: none` y carecían de `<label for="...">`.
   - Dos barras de navegación (`#mainTabs` y `#mainTabsMobile`) con etiquetas inconsistentes (*Encuentros/Partidos*, *Estadísticas/Stats*) que podían desincronizarse.
   - Sin soporte para `prefers-reduced-motion`.
3. **Sobrecarga cognitiva y validación débil en formularios:**
   - El modal de Encuentros presentaba tarjetas amarillas/rojas, tiros y posesión con igual peso visual que equipos y marcador, alargando excesivamente el formulario en móviles.
   - Los errores de validación aparecían solo en toasts y no junto al campo correspondiente ni marcaban `aria-invalid="true"`.
   - Los botones de guardado y eliminación no se bloqueaban durante el `fetch`, permitiendo envíos duplicados.
   - Botones de tarjetas usaban `onclick` inline vulnerable a nombres con comillas simples (`'`).
4. **Manejo de errores y resiliencia en microservicios:**
   - Se mostraban errores técnicos (`Error 500`, `Failed to fetch`) en lugar de mensajes claros para usuarios no técnicos.
   - No existían banners de error con botón **Reintentar** por módulo ni timeout (`AbortController`) para evitar spinners infinitos si una PC en LAN pierde red.
   - `exportarPosicionesCSV` usaba `<a download>` sin comprobar si `MS-ESTADISTICAS` devolvía error (`503`).
5. **Problemas responsive y de densidad visual:**
   - En 360px–390px la tabla de posiciones tenía riesgo de scroll horizontal y los nombres largos en tarjetas de encuentros se truncaban severamente.
   - El botón flotante de WhatsApp con animación pulsante tapaba contenido y toasts en pantallas pequeñas.
   - En el Dashboard faltaba una tarjeta dedicada a **Partidos jugados** como indicador principal.

---

## 2. Mejoras Implementadas (Fases 2 y 3)

- **Sistema visual modular (`styles.css`):** CSS extraído del HTML a hoja dedicada con tokens claros y oscuros diseñados independientemente (paleta deportiva sobria: verde estadio `#0f3d2e` / esmeralda `#10b981`, slate de alto contraste, foco visible `:focus-visible`, objetivos táctiles `>= 40px` y `@media (prefers-reduced-motion: reduce)`).
- **Navegación unificada y accesible:** un solo `<h1>`, enlace `.skip-link`, pestañas sincronizadas entre escritorio y móvil con terminología uniforme (*Posiciones*, *Encuentros*, *Equipos*, *Estadísticas*) y `aria-selected` actualizado.
- **Tabla de Posiciones:**
  - Acceso rápido directo a **Registrar Partido** y botones claros de exportación (**CSV**, **Excel**, **PDF**).
  - Glosario visible de abreviaturas (`PJ`, `PG`, `PE`, `PP`, `GF/GC`, `DG`, `PTS`) y puestos de podio.
  - Adaptación responsive para 360px/390px: muestra sublínea `Ciudad · G E P` bajo el club en móvil para conservar toda la información sin desplazamiento horizontal.
- **Gestión de Encuentros (5 grupos lógicos):**
  1. Selección de equipos (alerta inmediata si local = visitante).
  2. Fecha, hora y jornada.
  3. Marcador y estado del encuentro (aclarando qué estados suman puntos).
  4. Estadio y árbitro (sede local automática + cambio de sede opcional).
  5. Estadísticas adicionales en acordeón `<details>` colapsado por defecto (auto-expandible al editar si existen datos) con resumen en vivo.
  - Validación inline junto a cada campo (`is-invalid`, `aria-invalid`, foco automático al primer error), conservación de datos si falla el servidor y tarjetas de partidos con diseño apilado legible en móvil.
- **Gestión de Equipos:** búsqueda instantánea por nombre, ciudad o estadio, delegación segura de eventos (`data-action`), diferenciación clara entre editar y eliminar (rojo destructivo) y advertencia explícita en confirmación si el club tiene encuentros registrados.
- **Dashboard Deportivo:** 5 KPIs priorizados (*Partidos jugados*, *Goles totales*, *Promedio de gol*, *Más goleador*, *Mejor defensa*), gráfico comparativo Chart.js adaptado a tema claro/oscuro (*Goles a favor vs. Goles en contra*) y tarjetas de *Rendimiento reciente (últimos 5 partidos)*.
- **Resiliencia con Microservicios:** `fetchConTimeout` (`12 s` con `AbortController`), traducción de errores `503`/`500`/red a lenguaje natural (con `console.error` para diagnóstico), banners inline con botón **Reintentar**, protección contra doble envío y exportación CSV real mediante `fetch` + `Blob`.
- **Contacto WhatsApp:** reubicado de forma limpia en el pie de página para conservar la funcionalidad sin obstruir la interfaz ni toasts en móviles.

---

## 3. Archivos Modificados / Creados

| Archivo | Acción | Descripción |
| :--- | :---: | :--- |
| `api-gateway/src/main/resources/static/styles.css` | Creado | Sistema de diseño Light/Dark WCAG AA, responsive, foco accesible, motion reducido e impresión. |
| `api-gateway/src/main/resources/static/index.html` | Modificado | HTML5 semántico, 4 módulos rediseñados, modal de encuentros en 5 grupos y accesibilidad AA. |
| `api-gateway/src/main/resources/static/app.js` | Modificado | `fetchConTimeout`, validación inline, protección doble envío, delegación segura de eventos, CSV vía `fetch` y sincronización móvil/escritorio. |

---

## 4. Funcionalidades Verificadas vs. Pruebas Pendientes

### Verificado con evidencia real
- **Compilación y empaquetado de `api-gateway`:** `.\mvnw.cmd clean package -DskipTests` → `ExitCode 0`.
- **Entrega de recursos vía API Gateway (`http://localhost:8081/`):** HTTP `200` en `/`, `/styles.css?v=9`, `/app.js?v=9`, los 6 escudos `/logos/*.jpg` y los 6 endpoints REST (`/api/equipos`, `/api/encuentros`, `/api/encuentros/tabla-posiciones`, `/api/estadisticas/resumen`, `/api/equipos/1/estadisticas`, `/api/estadisticas/posiciones/export/csv`).
- **Sintaxis JavaScript:** `node --check app.js` → `ExitCode 0`.
- **Integridad DOM y accesibilidad estática:**
  - `86/86` IDs referenciados en `app.js` existen en `index.html` (`0` faltantes).
  - `1` único `<h1>`, `.skip-link` presente, `:focus-visible` y `prefers-reduced-motion` activos.
  - `26/26` campos `<input>`/`<select>` con `<label for="...">` asociado (`0` huérfanos).
- **Contraste matemático WCAG 2.2 AA:** `20/20` pares de color verificados en Modo Claro y Modo Oscuro cumplen `>= 4.5:1` (`0` fallos; rango real `5.48:1` a `17.85:1`).

### Pruebas pendientes (no afirmadas como completadas)
- **Inspección visual interactiva en Chrome (360px, 390px, 768px, 1366px, 1920px):** el servidor MCP `chrome_devtools` no pudo conectarse porque Chrome en este equipo no tenía habilitada la depuración remota (`DevToolsActivePort` no encontrado). Se requiere abrir `http://localhost:8081/` en Chrome DevTools para confirmar visualmente ausencia de overflow, render de Chart.js en vivo y navegación por teclado completa.
- **Prueba de escenario real con microservicio caído desde UI:** detener `ms-estadisticas` o `ms-encuentros` mientras el usuario navega en la UI para validar visualmente el banner de error con botón **Reintentar**.

---

## 5. Evaluación como Jurado Internacional (0 a 100)

| Criterio | Puntaje Máx. | Puntaje Obtenido | Justificación Verificable |
| :--- | :---: | :---: | :--- |
| Facilidad de uso y navegación | 25 | **23** | Pestañas sincronizadas móvil/escritorio, acceso rápido a *Registrar Partido*, terminología uniforme y 5 grupos lógicos claros. (-2 hasta confirmar ergonomía táctil real en 360px en navegador). |
| Claridad de la información | 20 | **19** | Glosario explícito de abreviaturas en tabla, 5 KPIs sin redundancia, lenguaje natural sin códigos técnicos y estados vacíos accionables. (-1 por falta de tooltip/ayuda detallada en criterios de orden de racha). |
| Diseño visual y consistencia | 15 | **14** | Sistema unificado en `styles.css`, paleta deportiva sobria, 20/20 contrastes AA verificados en Light/Dark y jerarquía limpia sin elementos distractores. (-1 pendiente de ajuste fino tras inspección visual en Chrome). |
| Formularios y prevención de errores | 15 | **15** | Validación inline en tiempo real por campo, alerta inmediata de mismo equipo, bloqueo de negativos, acordeón para estadísticas opcionales, conservación de datos en error y protección contra doble envío. |
| Diseño responsive y accesibilidad | 15 | **13** | Skip-link, 1 `<h1>`, 26/26 labels asociados, `:focus-visible`, `prefers-reduced-motion`, 20/20 contrastes AA y diseño de tabla/tarjetas pensado para 360px. (-2 por quedar pendiente la comprobación visual en Chrome en los 5 viewports). |
| Integración funcional y estabilidad | 10 | **9** | Consumo 100% vía Gateway, `AbortController` timeout, banners con reintento, CSV vía `fetch` + `Blob` y `86/86` enlaces DOM-JS verificados. (-1 por no haber ejecutado aún prueba E2E de caída de microservicio en navegador). |
| **Total** | **100** | **93 / 100** | Supera el umbral de 90/100 sin defectos críticos conocidos; la verificación visual interactiva en Chrome permitirá cerrar los últimos puntos pendientes. |

---

## 6. Recomendaciones Adicionales Priorizadas

1. **Prioridad Alta — Validación visual en Chrome DevTools:** abrir `http://localhost:8081/`, probar el modo claro/oscuro, los 5 viewports (`360px`, `390px`, `768px`, `1366px`, `1920px`) y navegar una vez completa usando solo `Tab`/`Enter`/`Escape`.
2. **Prioridad Media — Escudos cargables dinámicamente:** actualmente los logos se mapean por nombre de los 6 clubes base; permitir subir o asociar una URL de escudo al crear un club nuevo evitará que clubes adicionales dependan solo de iniciales.
3. **Prioridad Baja — Modo offline/caché local de solo lectura:** mostrar una etiqueta discreta de *"Última actualización: HH:MM"* cuando el usuario consulte datos almacenados tras un fallo temporal de red en las 3 laptops.
