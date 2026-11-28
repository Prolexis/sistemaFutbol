# Contexto Completo del Proyecto: Sistema de Gestión de Liga de Fútbol (`sistemaFutbol`)

---

## 1. Visión General, Temática y Propósito (Contexto No Técnico)

### ¿Qué es el proyecto?
**Liga Fútbol — Panel Oficial de Gestión y Resultados (`sistemaFutbol`)** es una aplicación web integral diseñada para administrar campeonatos y torneos de fútbol de forma centralizada. Combina un backend empresarial en Java/Spring Boot con una interfaz web moderna (Single-Page Application) lista para usar sin instalaciones adicionales en el cliente.

### Temática y Ambientación
* **Dominio:** Gestión deportiva / Torneos de fútbol profesional.
* **Temática:** Ambientado en la **Primera División del Fútbol Peruano (Torneo 2026)**.
* **Datos de ejemplo incluidos:**
  * **Clubes:** *Universitario de Deportes* (Lima), *Alianza Lima* (Lima), *Sporting Cristal* (Lima), *FBC Melgar* (Arequipa), *Cienciano* (Cusco) y *Universidad César Vallejo* (Trujillo), cada uno con su ciudad, estadio oficial y escudo gráfico en `src/main/resources/static/logos/`.
  * **Árbitros preconfigurados en UI:** *Diego Haro*, *Kevin Ortega*, *Víctor Hugo Carrillo*, *Bruno Pérez* y *Michael Espinoza*.
  * **Estética:** Panel deportivo tipo transmisión oficial, con soporte de **Modo Claro** y **Modo Oscuro**, insignias de podio (Campeón, Subcampeón, Tercer puesto) e indicadores de forma/racha.

### ¿Qué problema resuelve y quiénes son los usuarios?
* **Problema que resuelve:** Elimina el cálculo manual de tablas de posiciones en hojas de cálculo, centraliza el historial de partidos con sus estadísticas de campo y disciplina, evita inconsistencias de datos (como goles negativos o equipos enfrentándose a sí mismos) y genera reportes listos para compartir.
* **Usuarios objetivo:** Organizadores de ligas/torneos, administradores de campeonatos, analistas deportivos y docentes/evaluadores académicos en cursos de Arquitectura de Software / Microservicios.

---

## 2. Módulos Funcionales del Sistema

El sistema se organiza en **4 módulos principales** accesibles desde la barra de navegación superior (tanto en escritorio como en móvil), además de servicios transversales:

### 1. Módulo de Tabla de Posiciones (`#tab-tabla`)
* Muestra la clasificación general del torneo calculada dinámicamente a partir de los encuentros disputados.
* **Columnas:** Posición (`#`), Club (con logo/avatar), Ciudad, `PJ`, `PG`, `PE`, `PP`, `GF`, `GC`, `DG` y `PTS`.
* **Podio visual:** Destaca los 3 primeros lugares (1° Oro / Campeón, 2° Plata / Subcampeón, 3° Bronce / Tercer Puesto).
* **Exportación multiformato:**
  * **CSV:** Descarga generada desde el servidor (`/api/estadisticas/posiciones/export/csv`) con codificación UTF-8 BOM.
  * **Excel (`.xls`):** Generado en el cliente desde `app.js`.
  * **PDF:** Generado en el cliente con `jsPDF` + `jspdf-autotable` en formato A4 horizontal, con fallback automático a impresión nativa del navegador (`window.print()` con estilos `@media print`) si la librería externa no está disponible.

### 2. Módulo de Encuentros y Fixture (`#tab-encuentros`)
* Administra el calendario oficial y los resultados de los partidos.
* **Operaciones:** Listar, filtrar, registrar nuevo partido, editar partido existente y eliminar partido (con modal de confirmación).
* **Filtros dinámicos:** Por club participante (`equipoId`) y por rango de fechas (`fechaInicio` y `fechaFin`).
* **Información gestionada por cada encuentro:**
  * **Programación:** Número de jornada/fecha, estado (`FINALIZADO`, `EN_JUEGO`, `PROGRAMADO`, `SUSPENDIDO`), fecha y hora de inicio.
  * **Marcador y clubes:** Club local, club visitante, goles de ambos.
  * **Estadísticas de campo y disciplina:** Posesión (%), tarjetas amarillas, tarjetas rojas y tiros al arco para local y visitante.
  * **Ubicación y arbitraje:** Estadio (asignado automáticamente según la sede del equipo local, con opción *"Cambiar por excepción"* para ingresar un estadio alterno manualmente) y árbitro principal.

### 3. Módulo de Directorio de Equipos / Clubes (`#tab-equipos`)
* Gestiona los clubes inscritos en la competición.
* **Operaciones:** Crear club, editar club, eliminar club y búsqueda en tiempo real por nombre o ciudad.
* **Campos por club:** Nombre oficial (único), ciudad sede y estadio principal.
* **Integridad:** Impide eliminar un club si ya posee encuentros registrados en la liga.

### 4. Módulo de Dashboard y Estadísticas (`#tab-dashboard`)
* Ofrece una vista analítica del rendimiento global del campeonato:
  * **Tarjetas KPI:** Goles totales (y cantidad de partidos), promedio de gol por partido, club más goleador (y sus goles a favor) y mejor defensa (menos goles en contra).
  * **Gráfico interactivo (Chart.js):** Gráfico de barras comparativo de *Goles a Favor por Club*, adaptado dinámicamente a Modo Claro y Modo Oscuro.
  * **Forma Reciente:** Tarjetas por equipo mostrando la racha de sus últimos 5 partidos mediante indicadores visuales (`G` Victoria en verde, `E` Empate en gris, `P` Derrota en rojo).

### 5. Capacidades Transversales de Interfaz y UX
* **Tema Claro / Oscuro:** Selector en cabecera persistido en `localStorage` (`liga-theme`).
* **Feedback no intrusivo:** Indicador de carga global (`#loadingIndicator`) y notificaciones tipo Toast (`#toastContainer`).
* **Canal de contacto:** Botón flotante de WhatsApp (`.wsp-fab`) en la esquina inferior derecha.

---

## 3. Stack Tecnológico Completo

### Backend
| Tecnología / Librería | Versión | Rol en el sistema |
| :--- | :--- | :--- |
| **Java (OpenJDK)** | 17 | Lenguaje de programación principal |
| **Spring Boot** | 3.3.4 | Framework base (`spring-boot-starter-parent`) |
| **Spring Web** | 3.3.4 | API REST y servidor Tomcat embebido (puerto `8081`) |
| **Spring Data JPA / Hibernate** | 3.3.4 / 6.5.3 | Mapeo objeto-relacional (ORM), repositorios y transacciones |
| **Jakarta Bean Validation** | 3.3.4 | Validación declarativa de DTOs (`@NotNull`, `@NotBlank`, `@Min`, `@Size`) |
| **Project Lombok** | Incluida | Reducción de boilerplate (`@Getter`, `@Setter`, `@Builder`, `@RequiredArgsConstructor`) |
| **MySQL Connector/J** | Runtime | Driver JDBC para MySQL 8+ y MariaDB (XAMPP / phpMyAdmin) |
| **H2 Database** | Runtime | Base de datos relacional en memoria para perfiles `dev` y `h2` |
| **Maven Wrapper** | - | Construcción y ejecución sin Maven global (`mvnw`, `mvnw.cmd`) |

### Frontend (SPA embebida sin Node.js)
| Tecnología / Librería | Carga | Rol en el sistema |
| :--- | :--- | :--- |
| **HTML5 + CSS3 (Variables CSS)** | Local | Estructura única (`index.html`) y tokens de diseño Light/Dark |
| **Vanilla JavaScript (ES6+)** | Local | Lógica de cliente (`app.js`), consumo `fetch` API y renderizado DOM |
| **Bootstrap 5.3.3 + Bootstrap Icons 1.11.3** | CDN | Sistema de pestañas, modales, toasts e iconografía |
| **Tailwind CSS** | CDN | Clases utilitarias, grillas responsivas y soporte dark mode |
| **Google Fonts (`Plus Jakarta Sans`, `Inter`)** | CDN | Tipografía principal y tabular para marcadores |
| **Chart.js** | CDN | Visualización de gráficos estadísticos |
| **jsPDF 2.5.2 + jsPDF-AutoTable 3.8.3** | CDN | Generación de reportes PDF en navegador |

---

## 4. Arquitectura y Estructura del Proyecto

El backend sigue una **Arquitectura en Capas (N-Tier)** estrictamente desacoplada:
`Cliente HTTP (SPA)` ➔ `Controller (@RestController)` ➔ `Service / ServiceImpl (@Service)` ➔ `Repository (JpaRepository)` ➔ `Base de Datos (MySQL/MariaDB/H2)`

```text
sistemaFutbol/
├── pom.xml                                      # Dependencias y build Maven (Spring Boot 3.3.4, Java 17)
├── mvnw / mvnw.cmd                              # Maven Wrapper (Windows / Linux / Mac)
├── script.sql                                   # Script DDL y DML inicial para MySQL / MariaDB
├── README.md                                    # Documentación general del proyecto
├── Guia de Arquitectura_Microservicios.md       # Guía rápida de instalación y ejecución
├── CONTEXTO_PROYECTO.md                         # Este documento de contexto integral
└── src/
    ├── main/
    │   ├── java/com/liga/futbol/
    │   │   ├── SistemaFutbolApplication.java    # Punto de entrada (@SpringBootApplication)
    │   │   ├── config/
    │   │   │   └── DataInitializer.java         # CommandLineRunner: siembra 6 equipos y 6 partidos si la BD está vacía
    │   │   ├── controller/
    │   │   │   ├── EquipoController.java        # Endpoints /api/equipos
    │   │   │   ├── EncuentroController.java     # Endpoints /api/encuentros
    │   │   │   └── StatsController.java         # Endpoints /api/estadisticas y /api/equipos/{id}/estadisticas
    │   │   ├── dto/
    │   │   │   ├── EquipoDTO.java
    │   │   │   ├── EncuentroRequestDTO.java
    │   │   │   ├── EncuentroResponseDTO.java
    │   │   │   ├── TablaPosicionDTO.java
    │   │   │   ├── EstadisticaEquipoDTO.java
    │   │   │   ├── ResumenTorneoDTO.java
    │   │   │   └── ErrorResponseDTO.java
    │   │   ├── entity/
    │   │   │   ├── Equipo.java                  # Entidad JPA -> tabla 'equipos'
    │   │   │   └── Encuentro.java               # Entidad JPA -> tabla 'encuentros'
    │   │   ├── exception/
    │   │   │   ├── GlobalExceptionHandler.java  # @RestControllerAdvice para errores JSON consistentes
    │   │   │   ├── RecursoNoEncontradoException.java
    │   │   │   ├── ReglaDeNegocioException.java
    │   │   │   ├── ResourceNotFoundException.java
    │   │   │   └── BusinessRuleException.java
    │   │   ├── repository/
    │   │   │   ├── EquipoRepository.java
    │   │   │   └── EncuentroRepository.java
    │   │   └── service/
    │   │       ├── EquipoService.java
    │   │       ├── EncuentroService.java
    │   │       ├── StatsService.java
    │   │       └── impl/
    │   │           ├── EquipoServiceImpl.java
    │   │           ├── EncuentroServiceImpl.java
    │   │           └── StatsServiceImpl.java
    │   └── resources/
    │       ├── application.properties           # Perfil por defecto: MySQL/MariaDB en puerto 8081
    │       ├── application-dev.properties       # Perfil dev: H2 en memoria (jdbc:h2:mem:ligafutbol)
    │       ├── application-h2.properties        # Perfil h2: H2 en memoria (jdbc:h2:mem:bd_encuentrosdeportivos)
    │       └── static/
    │           ├── index.html                   # SPA completa (4 tabs, 3 modales, estilos, scripts CDN)
    │           ├── app.js                       # Controlador frontend ES6+
    │           └── logos/                       # alianza_lima.jpg, cienciano.jpg, melgar.jpg, sporting_cristal.jpg, ucv.jpg, universitario.jpg
    └── test/                                    # Pruebas unitarias/integración
```

---

## 5. Modelo de Datos (`bd_encuentrosdeportivos`)

### Tabla `equipos`
| Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `AUTO_INCREMENT` | Identificador único |
| `nombre` | `VARCHAR(100)` | `NOT NULL`, `UNIQUE` | Nombre oficial del club |
| `ciudad` | `VARCHAR(100)` | `NOT NULL` | Ciudad de origen |
| `estadio` | `VARCHAR(150)` | Nullable | Estadio / sede principal |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | Fecha de creación (en `script.sql`) |

### Tabla `encuentros`
| Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `AUTO_INCREMENT` | Identificador del partido |
| `equipo_local_id` | `BIGINT` | `NOT NULL`, FK ➔ `equipos(id)` (`ON DELETE CASCADE` en SQL) | Club local |
| `equipo_visitante_id` | `BIGINT` | `NOT NULL`, FK ➔ `equipos(id)` (`ON DELETE CASCADE` en SQL) | Club visitante |
| `goles_local` | `INT` | `NOT NULL`, `>= 0` | Goles anotados por el local |
| `goles_visitante` | `INT` | `NOT NULL`, `>= 0` | Goles anotados por el visitante |
| `fecha` | `DATE` | `NOT NULL` | Fecha del encuentro (`yyyy-MM-dd`) |
| `hora` | `VARCHAR(10)` | Nullable (default `"15:30"` en servicio) | Hora de inicio |
| `jornada` | `INT` | Nullable (default `1` en servicio) | Número de jornada |
| `estadio` | `VARCHAR(150)` | Nullable | Sede del partido |
| `arbitro` | `VARCHAR(100)` | Nullable | Árbitro principal |
| `estado` | `VARCHAR(30)` | Nullable (default `"FINALIZADO"` en servicio) | `FINALIZADO`, `EN_JUEGO`, `PROGRAMADO`, `SUSPENDIDO` |
| `tarjetas_amarillas_local` | `INT` | Nullable (default `0`) | Amarillas del equipo local |
| `tarjetas_amarillas_visitante` | `INT` | Nullable (default `0`) | Amarillas del equipo visitante |
| `tarjetas_rojas_local` | `INT` | Nullable (default `0`) | Rojas del equipo local |
| `tarjetas_rojas_visitante` | `INT` | Nullable (default `0`) | Rojas del equipo visitante |
| `tiros_local` | `INT` | Nullable (default `0`) | Tiros al arco del local |
| `tiros_visitante` | `INT` | Nullable (default `0`) | Tiros al arco del visitante |
| `posesion_local` | `INT` | Nullable (default `50`) | Porcentaje de posesión local |
| `posesion_visitante` | `INT` | Nullable (default `50`) | Porcentaje de posesión visitante |

**Restricciones CHECK en `script.sql`:**
* `chk_equipos_distintos`: `equipo_local_id <> equipo_visitante_id`
* `chk_goles_local_positivos`: `goles_local >= 0`
* `chk_goles_visitante_positivos`: `goles_visitante >= 0`

---

## 6. Catálogo de API REST

### Equipos (`/api/equipos`) — `EquipoController`
* `POST /api/equipos` ➔ Crea un club (`201 Created`). Valida unicidad de nombre (case-insensitive).
* `GET /api/equipos` ➔ Lista todos los clubes ordenados alfabéticamente (`200 OK`).
* `GET /api/equipos/{id}` ➔ Obtiene un club por ID (`200 OK` / `404 Not Found`).
* `PUT /api/equipos/{id}` ➔ Actualiza nombre, ciudad y estadio (`200 OK`).
* `DELETE /api/equipos/{id}` ➔ Elimina un club (`204 No Content`). Lanza `400 Bad Request` si tiene encuentros registrados.
* `GET /api/equipos/buscar?nombre={texto}` ➔ Búsqueda parcial por nombre (si `nombre` está vacío, retorna todos).

### Encuentros (`/api/encuentros`) — `EncuentroController`
* `POST /api/encuentros` ➔ Registra un partido (`201 Created`).
* `GET /api/encuentros` ➔ Lista partidos ordenados por fecha e ID descendente. Soporta parámetros opcionales `?equipoId=&fechaInicio=&fechaFin=` (formato ISO `yyyy-MM-dd`).
* `GET /api/encuentros/{id}` ➔ Detalle de un partido (`200 OK`).
* `PUT /api/encuentros/{id}` ➔ Actualiza un partido (`200 OK`).
* `DELETE /api/encuentros/{id}` ➔ Elimina un partido (`204 No Content`).
* `GET /api/encuentros/recientes` ➔ Últimos 5 encuentros registrados (`findTop5ByOrderByIdDesc`).
* `GET /api/encuentros/tabla-posiciones` ➔ Calcula y retorna la clasificación ordenada (`List<TablaPosicionDTO>`).

### Estadísticas (`/api`) — `StatsController`
* `GET /api/equipos/{id}/estadisticas` ➔ Retorna `EstadisticaEquipoDTO` (`pj`, `pg`, `pe`, `pp`, `gf`, `gc`, `diferenciaGoles`, `puntos` y `racha` con los últimos 5 resultados `G`/`E`/`P`).
* `GET /api/estadisticas/resumen` ➔ Retorna `ResumenTorneoDTO` (`totalGoles`, `promedioGolesPorPartido`, `equipoMasGoleador`, `golesEquipoMasGoleador`, `equipoMejorDefensa`, `golesRecibidosMejorDefensa`, `totalPartidos`).
* `GET /api/estadisticas/posiciones/export/csv` ➔ Descarga `posiciones.csv` (`text/csv; charset=UTF-8` con BOM `\ufeff`).

### Manejo Global de Errores (`GlobalExceptionHandler`)
Las excepciones devuelven JSON con estructura `{"error": "<mensaje>", "status": <código>}`:
* `RecursoNoEncontradoException` ➔ `404 Not Found`
* `ReglaDeNegocioException` / `MethodArgumentNotValidException` / `IllegalArgumentException` ➔ `400 Bad Request`
* `Exception` genérica ➔ `500 Internal Server Error`

---

## 7. Reglas de Negocio Implementadas

1. **Cómputo de la Tabla de Posiciones (`EncuentroServiceImpl.obtenerTablaPosiciones`):**
   * Todos los equipos registrados aparecen en la tabla (inicializados en `0` aunque no hayan jugado).
   * Los partidos con estado `PROGRAMADO` o `SUSPENDIDO` **no** suman partidos jugados, goles ni puntos a la tabla.
   * **Puntuación:** Victoria = `3` pts, Empate = `1` pto, Derrota = `0` pts.
   * **Criterio de desempate (orden):**
     1. Mayor cantidad de Puntos (`puntos` desc).
     2. Mejor Diferencia de Goles (`diferenciaGoles = gf - gc` desc).
     3. Mayor cantidad de Goles a Favor (`golesAFavor` desc).
     4. Orden alfabético por `equipoNombre` (case-insensitive asc).
2. **Validación de Encuentros:**
   * `equipoLocalId` y `equipoVisitanteId` son obligatorios y deben ser distintos.
   * `golesLocal` y `golesVisitante` son obligatorios y `>= 0`.
   * `fecha` es obligatoria.
   * Si `hora`, `jornada`, `estadio`, `arbitro` o `estado` llegan nulos o vacíos, el servicio asigna valores por defecto (`"15:30"`, `1`, `"Estadio " + local.getNombre()`, `"Árbitro Oficial"`, `"FINALIZADO"`), y `0` / `50` para estadísticas numéricas opcionales.
3. **Validación de Equipos:**
   * No se permiten nombres duplicados (comparación `IgnoreCase`).
   * No se permite eliminar un equipo si existen encuentros donde participe como local o visitante (`encuentroRepository.existsByEquipoId(id)`).

---

## 8. Configuraciones Técnicas Clave y Particularidades

* **Puerto HTTP:** `8081` en el perfil por defecto (`server.port=8081` en `application.properties`).
* **Compatibilidad Hibernate 6 con MariaDB / phpMyAdmin (XAMPP):**
  En `src/main/resources/application.properties` está configurada la propiedad:
  ```properties
  spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect
  ```
  Esto resuelve el error `SQLSyntaxErrorException: Unknown column 'RESERVED' in 'WHERE'` que ocurre al iniciar Hibernate 6 contra MariaDB cuando intenta autodetectar el dialecto consultando `INFORMATION_SCHEMA.KEYWORDS`.
* **Cadena de conexión MySQL por defecto:**
  `jdbc:mysql://localhost:3306/bd_encuentrosdeportivos?useSSL=false&serverTimezone=UTC&createDatabaseIfNotExist=true&allowPublicKeyRetrieval=true&characterEncoding=UTF-8` (usuario `root`, contraseña vacía para XAMPP por defecto, `ddl-auto=update`).
* **Frontend sin build step:** Los archivos estáticos (`index.html`, `app.js`, `logos/`) se sirven directamente desde `classpath:/static/`.
* **Modal `#modalEncuentro`:** Utiliza `modal-xl modal-dialog-scrollable`, cuerpo con `flex-1 min-h-0 overflow-y-auto` y cabecera/pie con `flex-shrink-0` (`position: sticky; bottom: 0` en el footer) para garantizar que los botones *Cancelar* y *Guardar Partido* permanezcan visibles incluso al desplegar la excepción de estadio.
* **Sembrado automático (`DataInitializer`):** Si la tabla `equipos` está vacía al arrancar la aplicación, inserta automáticamente los 6 clubes peruanos y 6 encuentros iniciales de septiembre 2026.

---

## 9. Ejecución del Proyecto

* **Compilar:**
  ```cmd
  .\mvnw compile
  ```
* **Ejecutar en Windows (MySQL / XAMPP / phpMyAdmin):**
  ```cmd
  .\mvnw spring-boot:run
  ```
* **Ejecutar en Mac / Linux:**
  ```bash
  ./mvnw spring-boot:run
  ```
* **Ejecutar sin MySQL usando H2 en memoria:**
  ```cmd
  .\mvnw spring-boot:run -Dspring-boot.run.profiles=h2
  ```
* **Acceso web:** `http://localhost:8081`
