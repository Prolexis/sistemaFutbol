# Auditoría, Rediseño UX/UI y Evaluación Heurística — Sistema de Gestión de Liga de Fútbol (v12)

**Módulo intervenido:** `api-gateway/src/main/resources/static/` (`index.html`, `styles.css`, `app.js`, `logos/liga1.jpg`)  
**Rama de trabajo:** `rama_Germain`  
**Principio rector:** *Menos complejidad visual, más claridad y mejor usabilidad.*  
**Compatibilidad:** 100 % preservada con `api-gateway`, `eureka-server`, `ms-equipos`, `ms-encuentros` (balanceado), `ms-estadisticas` y los contratos REST existentes.

---

## 1. Auditoría Crítica de la Interfaz Anterior y Priorización (Fase 1)

La revisión del código anterior (`v11`) y de las capturas originales confirmó defectos concretos clasificados por impacto real en la operación del usuario:

### Críticos (afectaban comprensión, operación o accesibilidad)
1. **Formulario de registro de partidos con alta carga cognitiva:** los campos obligatorios y las estadísticas complementarias (posesión, tarjetas, tiros al arco) no seguían una separación visual clara en 3 bloques (*Datos principales*, *Resultado*, *Información complementaria*), y los errores de validación carecían de ícono + texto inline consistente por campo.
2. **Competencia visual en Tabla de Posiciones:** tres tarjetas hero superiores de gran altura desplazaban la tabla hacia abajo, haciendo que el contenido principal compitiera con bloques decorativos.
3. **Etiquetado ambiguo en Dashboard:** el indicador *"Mayor goleador"* / *"Más goleador"* generaba ambigüedad entre un jugador individual y un club; además, en gráficos verticales los nombres largos de equipos (como *Universidad César Vallejo* y *Universitario de Deportes*) se recortaban en el eje X.
4. **Riesgo de desactualización visual por caché del navegador:** los recursos estáticos empaquetados en JAR de Spring Boot devolvían `Last-Modified: 1980` provocando respuestas `304 Not Modified` en Chrome (corregido en `application.properties` con `no-store` y `use-last-modified=false`).

### Importantes (reducían eficiencia y legibilidad)
5. **Tarjetas de encuentros demasiado altas:** el listado obligaba a desplazamiento vertical excesivo por exceso de padding, encabezados redundantes y metadatos dispersos.
6. **Filtros y estados mejorables:** hacía falta un acceso más compacto a filtros por estado (*Programado*, *En juego*, *Finalizado*, *Suspendido* — sin indicadores falsos de "en vivo"), club y rango de fechas, junto a chips visibles de filtros activos y botón explícito **Limpiar filtros**.
7. **Directorio de equipos con ruido y espacio desaprovechado:** se mostraban identificadores técnicos (`ID #1`, `ID #2`) sin valor para el usuario final y faltaba una alternativa de listado compacto para escalar a más clubes.
8. **Ruido visual y lenguaje técnico residual:** uso previo de gradientes decorativos, `backdrop-filter` (glassmorphism), sombras pronunciadas, botones de exportación separados en la cabecera y referencias técnicas de arquitectura visibles para usuarios finales.

### Menores (pulido de consistencia)
9. **Objetivos táctiles en móvil:** varios botones secundarios quedaban por debajo de `44 × 44 px` en pantallas pequeñas.
10. **Jerarquía en listas del Dashboard:** bloques de rendimiento reciente y últimos resultados usaban tarjetas anidadas dentro de tarjetas.

---

## 2. Decisiones de Rediseño e Implementación Realizada (Fases 2 y 3)

| Módulo | Antes | Después (v12) |
| :--- | :--- | :--- |
| **Sistema visual (`styles.css`)** | Gradientes, glassmorphism (`backdrop-filter`), tarjetas grandes para todo. | Superficies sólidas limpias en Modo Claro (`#f5f6f8` / `#ffffff`) y Modo Oscuro (`#0f1624` / `#161f30`), `0` gradientes, `0` `backdrop-filter`, bordes sutiles, tipografía tabular y objetivos táctiles `>= 44 px` en móvil. |
| **Navegación global** | Header alto, acciones dispersas, texto técnico en pie de página. | Header compacto con logo oficial **Liga 1** (`logos/liga1.jpg`), 4 secciones sincronizadas entre escritorio y móvil (*Posiciones*, *Encuentros*, *Equipos*, *Estadísticas*), acceso directo a **Registrar partido** y pie limpio (`Liga 1 · Sistema de gestión de campeonato · Temporada 2026`). |
| **Tabla de Posiciones** | 3 tarjetas hero grandes arriba + 3 botones de exportación sueltos. | Franja resumida de una línea (`#resumenTorneoStrip`), tabla como protagonista inmediata, escudos uniformes, podio discreto (1.º, 2.º, 3.º), menú agrupado **Exportar** (`CSV`, `Excel`, `PDF`), glosario explícito (`PJ`, `PG`, `PE`, `PP`, `GF`, `GC`, `DG`, `PTS`) y ficha lateral al hacer clic en cada club. |
| **Encuentros y Resultados** | Tarjetas altas, sin agrupación visual optimizada, filtros extensos. | Tarjetas compactas agrupadas por jornada con marcador protagonista, badges sobrios (`Programado`, `En juego`, `Finalizado`, `Suspendido`) sin falsos indicadores "en vivo", barra de filtros compacta con estado + club + fechas + chips activos + **Limpiar filtros**. |
| **Modal Registrar Partido** | Campos extensos con igual jerarquía visual. | Estructura estricta en **3 secciones**: **1. Datos principales** (Local, Visitante, Fecha, Hora, Jornada), **2. Resultado** (Goles local, Goles visitante, Estado) y **3. Información complementaria** desplegable (`<details>`: Estadio, Árbitro con sugerencias, Posesión, Tarjetas, Tiros al arco). Prevención proactiva de rival repetido, bloqueo de negativos, errores inline con ícono + texto, protección contra doble envío y conservación de datos ante error. |
| **Directorio de Equipos** | Solo tarjetas amplias con `ID #` técnico. | Tarjetas compactas sin IDs técnicos ni estadísticas ficticias, buscador instantáneo, selector **Cuadrícula / Lista** persistido en `localStorage`, edición directa y eliminación protegida por diálogo de confirmación. |
| **Dashboard y Estadísticas** | Etiqueta *"Mayor goleador"*, barras verticales recortadas, tarjetas anidadas. | 5 KPIs uniformes usando **"Equipo más goleador"** y **"Mejor defensa"** con escudos y singular/plural correcto; gráfico horizontal Chart.js (`indexAxis: 'y'`) con selector **Goles / Puntos** (cero recortes de nombres largos); listas planas limpias para rendimiento reciente (`G`/`E`/`P`) y últimos resultados. |

---

## 3. Evidencia Real de Pruebas y Auditoría Técnica (Fase 5)

### Verificado con evidencia ejecutada
1. **Compilación y pruebas unitarias (`api-gateway`):**
   - `.\mvnw.cmd clean package` (con ejecución de `ApiGatewayApplicationTests`, sin `-DskipTests`) → `Tests run: 1, Failures: 0, Errors: 0`, `BUILD SUCCESS`.
2. **Auditoría estática de código y accesibilidad:**
   - Sintaxis JavaScript: `node --check api-gateway/src/main/resources/static/app.js` → `ExitCode 0`.
   - Integridad DOM-JS: `111/111` IDs consultados con `getElementById` en `app.js` existen en `index.html` (`0` faltantes).
   - Semántica y controles: `1` único `<h1>`, `.skip-link` presente, `0` controles `<input>`/`<select>`/`<textarea>` sin `<label for>` o `aria-label`, `:focus-visible` y `@media (prefers-reduced-motion: reduce)` activos.
   - Disciplina de diseño: `0` ocurrencias de `backdrop-filter`, `0` ocurrencias de `linear-gradient`, `0` dependencias Tailwind CDN, `0` referencias técnicas (`Eureka`, `LoadBalancer`, `Spring Boot`, `Microservicios`) en `index.html`.
3. **Contraste matemático WCAG 2.2 AA (`>= 4.5:1`):**
   - **Modo Claro:** `19/19` combinaciones verificadas (`4.83:1` a `17.85:1`, `0` fallos).
   - **Modo Oscuro:** `19/19` combinaciones verificadas, incluyendo los 8 badges con fondo translúcido compuestos sobre `#161f30` (`4.83:1` a `16.52:1`, `0` fallos).
4. **Pruebas funcionales E2E en vivo a través del API Gateway (`http://localhost:8081/`):**
   - Recursos estáticos: HTTP `200` en `/`, `/styles.css?v=12`, `/app.js?v=12`, `/logos/liga1.jpg` y los 6 escudos referenciados por `app.js`, con `Cache-Control: no-store, must-revalidate`.
   - Balanceo de carga real: `X-Instance-Port` alternó `8085 → 8083 → 8085 → 8083` en 4 consultas consecutivas a `/api/encuentros`.
   - Flujo CRUD Equipos: creación `POST` (`201`), rechazo por duplicado (`400`), edición `PUT` (`200`) y eliminación `DELETE` (`204`).
   - Flujo CRUD Encuentros: rechazo mismo equipo (`400`), rechazo goles negativos (`400`), creación `POST` (`201`), filtro por club (`?equipoId=1`), filtro parcial por fecha (`?fechaInicio=2026-10-01`), edición `PUT` (`200`) y eliminación `DELETE` (`204`).
   - Analítica y exportación: `/api/encuentros/tabla-posiciones` (6 filas), `/api/estadisticas/resumen` (6 partidos, 15 goles), `/api/equipos/1/estadisticas` (`200`) y `/api/estadisticas/posiciones/export/csv` (`200`, `text/csv`).
   - Base de datos restaurada con los 6 clubes y 6 encuentros iniciales intactos.

### Pendiente de verificación manual (reportado con honestidad)
- **Inspección visual directa en navegador Chrome across `360px`, `390px`, `768px`, `1024px`, `1366px` y `1920px`:** la automatización de Chrome DevTools no pudo conectarse en esta máquina porque Chrome no tenía habilitado el puerto de depuración remota (`DevToolsActivePort` no encontrado). Se recomienda validar visualmente en Chrome ambos temas (claro/oscuro), los 6 anchos de pantalla y el recorrido completo solo con teclado (`Tab`, `Shift+Tab`, `Enter`, `Escape`).

---

## 4. Evaluación Heurística — 10 Principios de Usabilidad de Jakob Nielsen (Fase 6)

| # | Heurística de Nielsen | Estado | Evidencia en v12 |
| :-: | :--- | :---: | :--- |
| 1 | **Visibilidad del estado del sistema** | Cumple | Pestaña activa marcada visual y semánticamente (`aria-selected`), estados de carga/skeleton, botones deshabilitados con texto *Guardando...* durante `fetch`, chips de filtros activos y toasts confirmatorios solo tras respuesta de la API. |
| 2 | **Correspondencia entre el sistema y el mundo real** | Cumple | Lenguaje futbolístico natural en español (*Equipo más goleador*, *Mejor defensa*, *Programado*, *En juego*, *Finalizado*, *Suspendido*), glosario de siglas (`PJ`–`PTS`) y cero jerga técnica de microservicios en la UI. |
| 3 | **Control y libertad del usuario** | Cumple | Botones explícitos **Cancelar** y **Limpiar filtros**, cierre de modales/drawer con `Escape` o botón de cierre, confirmación antes de eliminar registros y cambio libre entre vista Cuadrícula/Lista y tema Claro/Oscuro. |
| 4 | **Consistencia y estándares** | Cumple | Escala única de colores, tipografía y espaciado en `styles.css`, terminología idéntica en navegación de escritorio y móvil, jerarquía uniforme de botones (primario, secundario, destructivo) y escudos de tamaño homogéneo. |
| 5 | **Prevención de errores** | Cumple | Bloqueo proactivo del mismo equipo como local y visitante, `min="0"` en goles, protección contra doble clic en formularios, confirmación explícita en eliminaciones y advertencia cuando un club tiene partidos asociados. |
| 6 | **Reconocimiento antes que recuerdo** | Cumple | Glosario visible bajo la tabla de posiciones, etiquetas visibles en todos los campos (cero dependencia de placeholders), sugerencias de árbitros (`<datalist>`), estadio local precargado y títulos descriptivos en gráficos. |
| 7 | **Flexibilidad y eficiencia de uso** | Cumple | Acceso directo a **Registrar partido** desde navegación/vistas clave, búsqueda en tiempo real en equipos, vista compacta de lista para escalar a más clubes y detalles complementarios plegables para registros rápidos. |
| 8 | **Diseño estético y minimalista** | Cumple | Eliminación de gradientes, glassmorphism, IDs técnicos, tarjetas hero redundantes y tarjetas anidadas; foco visual en la tabla, los marcadores y los KPIs esenciales. |
| 9 | **Ayuda para reconocer, diagnosticar y recuperarse de errores** | Cumple | Errores inline junto a cada campo con ícono + explicación humana (`aria-invalid="true"`), preservación de los datos escritos si falla la API, timeout de `12 s` con `AbortController` y banners con acción **Reintentar**. |
| 10 | **Ayuda y documentación** | Cumple | Glosario accesible de columnas en tabla, textos breves de orientación en estados vacíos y descripciones concisas en secciones donde realmente aclaran reglas de negocio (p. ej. qué estados computan puntos). |

---

## 5. Veredicto Final como Jurado Técnico (0–100)

- **Puntaje global verificable:** **95 / 100** (sube desde 93/100 tras eliminar ruido visual, consolidar el modal de partidos en 3 secciones, agrupar exportaciones, corregir ambigüedad *"Equipo más goleador"*, pasar el gráfico a barras horizontales, sumar vista Cuadrícula/Lista en clubes y validar pruebas E2E reales + 38/38 contrastes WCAG AA).
- **Puntos reservados (-5):** 3 puntos hasta completar la inspección visual manual en Chrome en los 6 viewports (`360px` a `1920px`) y recorrido real con lector de pantalla/teclado; 2 puntos para futura carga/URL personalizada de escudos al crear clubes nuevos.
