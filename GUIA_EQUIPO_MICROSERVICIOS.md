# Guía de Contexto y Trabajo en Equipo — Arquitectura de Microservicios (`sistemaFutbol`)

Este documento resume todo el diseño, la implementación, las pruebas realizadas y las instrucciones de ejecución para que cualquier integrante del grupo pueda entender el estado actual del proyecto, ejecutarlo en su laptop o en **3 PCs/laptops en red local (LAN)** y continuar trabajando sin fricción.

---

## 1. Resumen de la Migración (Unidad 1 ➔ Unidad 3)

El proyecto original de **Sistema de Gestión de Liga de Fútbol (Torneo 2026)** era un monolito Spring Boot 3.3.4 con una sola base de datos (`bd_encuentrosdeportivos`). Para la **Unidad 3 (Arquitectura basada en Microservicios)** se migró a un **sistema distribuido de 5 proyectos independientes** con:

- **Service Discovery:** Netflix Eureka Server (`eureka-server`)
- **Punto de Entrada Único:** Spring Cloud Gateway WebMVC (`api-gateway`)
- **Balanceo de Carga:** Spring Cloud LoadBalancer (`lb://NOMBRE-SERVICIO`)
- **Microservicios de Negocio Desacoplados:** `ms-equipos`, `ms-encuentros` y `ms-estadisticas`
- **Bases de Datos Separadas en MySQL / phpMyAdmin:** `bd_equipos` y `bd_encuentros` (sin acceso directo a tablas de otro microservicio)
- **Frontend SPA Integrado:** Sirviéndose directamente desde `api-gateway` (`http://<IP_GATEWAY>:8080`) conservando los 4 módulos originales (**Posiciones**, **Encuentros**, **Equipos** y **Estadísticas**), escudos, gráficos, modo oscuro y exportaciones (CSV, Excel, PDF/impresión).

---

## 2. Arquitectura General y Stack Tecnológico

### Stack Común (verificado en los 5 `pom.xml`)
- **Java:** 17
- **Spring Boot:** `4.2.0`
- **Spring Cloud:** `2026.0.0` (Spring Cloud Netflix / Gateway / LoadBalancer `5.1.0`)
- **Base de Datos:** MySQL 8+ / MariaDB (XAMPP / phpMyAdmin)
- **Código Java estándar:** Los 5 microservicios fueron implementados **sin Lombok** para evitar problemas de configuración de procesadores de anotaciones entre distintos IDEs del grupo.

### Mapa de Microservicios y Puertos

| Carpeta | `spring.application.name` | Puerto por defecto | Base de Datos | Rol |
| :--- | :--- | :---: | :--- | :--- |
| `eureka-server` | `eureka-server` | `8761` | Ninguna | Registro y descubrimiento de servicios |
| `api-gateway` | `API-GATEWAY` | `8080` | Ninguna | Único punto de entrada HTTP, enrutamiento `lb://`, CORS y frontend SPA |
| `ms-equipos` | `MS-EQUIPOS` | `8082` | `bd_equipos` | CRUD y búsqueda de clubes |
| `ms-encuentros` | `MS-ENCUENTROS` | `8083` *(2da instancia: `8085`)* | `bd_encuentros` | CRUD, filtros y recientes de partidos |
| `ms-estadisticas` | `MS-ESTADISTICAS` | `8084` | Ninguna | Tabla de posiciones, KPIs, rachas y exportación CSV |

### Flujo de Comunicación

```text
Navegador / Frontend SPA / Postman
                │
                ▼  http://<IP_GATEWAY>:8080
         [ API-GATEWAY ]  ◄──── consulta instancias ────►  [ EUREKA-SERVER :8761 ]
                │
                │  (Spring Cloud LoadBalancer: lb://NOMBRE-SERVICIO)
                ├──► lb://MS-EQUIPOS (:8082) ────────────► MySQL: bd_equipos
                ├──► lb://MS-ENCUENTROS (:8083 y :8085) ─► MySQL: bd_encuentros
                │         └── RestClient @LoadBalanced ──► http://MS-EQUIPOS/api/equipos
                └──► lb://MS-ESTADISTICAS (:8084)
                          ├── RestClient @LoadBalanced ──► http://MS-EQUIPOS/api/equipos
                          └── RestClient @LoadBalanced ──► http://MS-ENCUENTROS/api/encuentros
```

---

## 3. Detalle de Cada Proyecto Implementado

### 3.1 `eureka-server` (Puerto `8761`)
- Anotación `@EnableEurekaServer` en `EurekaServerApplication.java`.
- Configurado para no registrarse a sí mismo (`register-with-eureka=false`, `fetch-registry=false`).
- Modo autopreservación desactivado (`enable-self-preservation=false`) y caché de solo lectura desactivada (`use-read-only-response-cache=false`) para que el alta y baja de instancias se refleje en segundos durante pruebas y sustentación.
- Variable externa: `EUREKA_HOSTNAME` (por defecto `localhost`).

### 3.2 `ms-equipos` (Puerto `8082` | BD: `bd_equipos`)
- **Script SQL:** `ms-equipos/script_equipos.sql` (crea `bd_equipos`, tabla `equipos` con `id`, `nombre` UNIQUE, `ciudad`, `estadio`, `created_at` y los 6 clubes peruanos iniciales).
- **Endpoints:**
  - `POST /api/equipos` (`201 Created`)
  - `GET /api/equipos` (`200 OK`, ordenados alfabéticamente)
  - `GET /api/equipos/{id}` (`200 OK` / `404 Not Found`)
  - `PUT /api/equipos/{id}` (`200 OK`)
  - `DELETE /api/equipos/{id}` (`204 No Content`)
  - `GET /api/equipos/buscar?nombre={texto}` (`200 OK`)
- **Validaciones:** Nombre único (insensible a mayúsculas), campos obligatorios y longitudes exactas del sistema original.

### 3.3 `ms-encuentros` (Puerto `8083` / `8085` | BD: `bd_encuentros`)
- **Script SQL:** `ms-encuentros/script_encuentros.sql` (crea `bd_encuentros`, tabla `encuentros` sin FK física hacia `bd_equipos.equipos`, con `CHECK (equipo_local_id <> equipo_visitante_id)` y `goles >= 0`, más los 6 partidos iniciales).
- **Comunicación:** `EquipoClient` usa `RestClient.Builder` anotado con `@LoadBalanced` para validar la existencia de ambos clubes contra `http://MS-EQUIPOS/api/equipos/{id}` antes de registrar o actualizar un encuentro.
- **Endpoints:**
  - `POST /api/encuentros` (`201 Created`)
  - `GET /api/encuentros` (filtros opcionales: `equipoId`, `fechaInicio`, `fechaFin`)
  - `GET /api/encuentros/recientes` (últimos 5 partidos)
  - `GET /api/encuentros/{id}`
  - `PUT /api/encuentros/{id}`
  - `DELETE /api/encuentros/{id}`
- **Reglas de negocio:** Local ≠ Visitante, goles `>= 0`, fecha obligatoria, estados válidos (`PROGRAMADO`, `EN_JUEGO`, `FINALIZADO`, `SUSPENDIDO`) y valores por defecto originales (`hora="15:30"`, `jornada=1`, `estadio="Estadio " + nombreLocal`, `arbitro="Árbitro Oficial"`, `estado="FINALIZADO"`, tarjetas/tiros `0`, posesión `50`).
- **Trazabilidad de balanceo:** `InstanceHeaderFilter` agrega en cada respuesta HTTP las cabeceras **`X-Instance-Port`** y **`X-Instance-Id`** para comprobar visualmente en Postman qué instancia atendió cada solicitud.

### 3.4 `ms-estadisticas` (Puerto `8084` | Sin BD propia)
- Consume `http://MS-EQUIPOS/api/equipos` y `http://MS-ENCUENTROS/api/encuentros` mediante `RestClient` con `@LoadBalanced`.
- **Endpoints (conservan las URLs exactas del frontend):**
  - `GET /api/encuentros/tabla-posiciones`: Puntos (3/1/0), excluye `PROGRAMADO` y `SUSPENDIDO`, desempate FIFA (`PTS` ➔ `DG` ➔ `GF` ➔ orden alfabético).
  - `GET /api/equipos/{id}/estadisticas`: `PJ`, `PG`, `PE`, `PP`, `GF`, `GC`, `diferenciaGoles`, `puntos` y `racha` de los últimos 5 partidos (`G`/`E`/`P`).
  - `GET /api/estadisticas/resumen`: Total de goles, partidos, promedio, mayor goleador y mejor defensa.
  - `GET /api/estadisticas/posiciones/export/csv`: Descarga `posiciones.csv` en UTF-8 con BOM.

### 3.5 `api-gateway` (Puerto `8080` | Frontend integrado)
- Usa **Spring Cloud Gateway Server WebMVC** (`spring.cloud.gateway.server.webmvc.routes[...]`).
- **Prioridad de rutas configurada:**
  1. `/api/encuentros/tabla-posiciones` ➔ `lb://MS-ESTADISTICAS`
  2. `/api/equipos/*/estadisticas` ➔ `lb://MS-ESTADISTICAS`
  3. `/api/estadisticas/**` ➔ `lb://MS-ESTADISTICAS`
  4. `/api/equipos/**` ➔ `lb://MS-EQUIPOS`
  5. `/api/encuentros/**` ➔ `lb://MS-ENCUENTROS`
- **CORS:** `CorsConfig.java` habilita `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS` y expone `Content-Disposition`, `X-Instance-Port` y `X-Instance-Id`.
- **Frontend SPA:** Los archivos `index.html`, `app.js` y `logos/*` están en `api-gateway/src/main/resources/static/` y se sirven en `http://<IP_GATEWAY>:8080/`.
  - `app.js` resuelve dinámicamente `GATEWAY_BASE_URL` (usa `window.location.origin` cuando se abre desde `:8080`, o `http://localhost:8080` / `?gateway=http://<IP>:8080` si se abre desde otro puerto).

---

## 4. Cómo Preparar la Base de Datos (MySQL / phpMyAdmin)

1. Iniciar **MySQL** (desde XAMPP Control Panel o MySQL Server en puerto `3306`).
2. Importar/ejecutar en **phpMyAdmin** o **MySQL Workbench**:
   - `ms-equipos/script_equipos.sql` (crea `bd_equipos`)
   - `ms-encuentros/script_encuentros.sql` (crea `bd_encuentros`)
3. Ambos microservicios incluyen `spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect` para garantizar compatibilidad total tanto con **MySQL 8+** como con **MariaDB (XAMPP / phpMyAdmin)**.

---

## 5. Guía de Ejecución

### Escenario A: Ejecución Local en 1 PC (en CMD, 1 terminal por servicio)

Ejecutar en este orden (esperar a que cada servicio termine de iniciar antes de pasar al siguiente, especialmente entre las dos instancias de `ms-encuentros`):

1. **Terminal 1 — Eureka Server (`8761`):**
   ```cmd
   cd eureka-server
   .\mvnw.cmd spring-boot:run
   ```
2. **Terminal 2 — `ms-equipos` (`8082`):**
   ```cmd
   cd ms-equipos
   .\mvnw.cmd spring-boot:run
   ```
3. **Terminal 3 — `ms-encuentros` Instancia 1 (`8083`):**
   ```cmd
   cd ms-encuentros
   .\mvnw.cmd spring-boot:run
   ```
4. **Terminal 4 — `ms-encuentros` Instancia 2 (`8085`):**
   > **Importante en CMD:** escribir `set SERVER_PORT=8085` **sin comillas** (en PowerShell usar `$env:SERVER_PORT="8085"`).
   ```cmd
   cd ms-encuentros
   set SERVER_PORT=8085
   .\mvnw.cmd spring-boot:run
   ```
5. **Terminal 5 — `ms-estadisticas` (`8084`):**
   ```cmd
   cd ms-estadisticas
   .\mvnw.cmd spring-boot:run
   ```
6. **Terminal 6 — `api-gateway` (`8080`):**
   ```cmd
   cd api-gateway
   .\mvnw.cmd spring-boot:run
   ```

- **Panel Eureka:** `http://localhost:8761`
- **Aplicación Web (Frontend):** `http://localhost:8080`

---

### Escenario B: Despliegue Distribuido en 3 PCs / Laptops (Red LAN)

Todos los microservicios usan variables externas (`EUREKA_HOSTNAME`, `EUREKA_HOST`, `EUREKA_PORT`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `SERVER_PORT`), por lo que **no hace falta editar código ni `application.properties`** para repartirlos entre 3 equipos.

**Ejemplo de distribución en 3 laptops conectadas a la misma red Wi-Fi / LAN:**

- **Laptop 1 (IP ejemplo `192.168.1.10`) — Infraestructura + BD:**
  - Ejecuta **MySQL** (`3306`) con usuario habilitado para acceso remoto (`'root'@'%'` o un usuario dedicado con permisos sobre `bd_equipos` y `bd_encuentros`).
  - Ejecuta **`eureka-server`** (`8761`):
    ```cmd
    cd eureka-server
    set EUREKA_HOSTNAME=192.168.1.10
    .\mvnw.cmd spring-boot:run
    ```
  - Ejecuta **`api-gateway`** (`8080`):
    ```cmd
    cd api-gateway
    set EUREKA_HOST=192.168.1.10
    .\mvnw.cmd spring-boot:run
    ```

- **Laptop 2 (IP ejemplo `192.168.1.11`) — Negocio 1:**
  - Ejecuta **`ms-equipos`** (`8082`) y **`ms-encuentros` Instancia 1** (`8083`):
    ```cmd
    set EUREKA_HOST=192.168.1.10
    set MYSQL_HOST=192.168.1.10
    set MYSQL_USER=tu_usuario_mysql
    set MYSQL_PASSWORD=tu_password
    ```
    *(Luego ejecutar `.\mvnw.cmd spring-boot:run` en `ms-equipos` y en otra terminal en `ms-encuentros`.)*

- **Laptop 3 (IP ejemplo `192.168.1.12`) — Negocio 2 + Balanceo:**
  - Ejecuta **`ms-encuentros` Instancia 2** (`8085`) y **`ms-estadisticas`** (`8084`):
    ```cmd
    set EUREKA_HOST=192.168.1.10
    set MYSQL_HOST=192.168.1.10
    set MYSQL_USER=tu_usuario_mysql
    set MYSQL_PASSWORD=tu_password
    set SERVER_PORT=8085
    ```
    *(Para `ms-estadisticas`, solo necesita `set EUREKA_HOST=192.168.1.10` y `set SERVER_PORT=8084`.)*

- **Checklist de Red (Firewall de Windows):**
  Permitir reglas de entrada TCP en los puertos usados por cada laptop: `3306` (MySQL), `8761` (Eureka), `8080` (Gateway), `8082`, `8083`, `8084`, `8085`.
- **Acceso desde cualquier laptop o celular en la red:**
  - Frontend: `http://192.168.1.10:8080`
  - Eureka Dashboard: `http://192.168.1.10:8761`

---

## 6. Verificaciones Realizadas y Cómo Demostrarlo en Postman

### Pruebas ya validadas en vivo
- Compilación exitosa (`BUILD SUCCESS`) de los 5 proyectos Spring Boot `4.2.0` + Spring Cloud `2026.0.0`.
- Registro verificado en Eureka: `API-GATEWAY (1)`, `MS-EQUIPOS (1)`, `MS-ENCUENTROS (2)` y `MS-ESTADISTICAS (1)`.
- Balanceo **Round-Robin** verificado en vivo en 6 peticiones consecutivas a `GET http://localhost:8080/api/encuentros/recientes`, alternando limpiamente `X-Instance-Port=8083` ➔ `8085` ➔ `8083` ➔ `8085` ➔ `8083` ➔ `8085`.
- Flujo completo vía Gateway verificado: carga de `index.html`, `app.js` y `logos/*`, listado de equipos, registro real de partido (`POST /api/encuentros`), actualización automática de tabla de posiciones y dashboard, y descarga CSV.

### Colección rápida de pruebas en Postman (siempre hacia `:8080`)
1. `GET http://localhost:8080/api/equipos` ➔ Lista clubes (`MS-EQUIPOS`).
2. `GET http://localhost:8080/api/encuentros/recientes` ➔ Enviar varias veces y revisar en **Headers** cómo alterna `X-Instance-Port` entre `8083` y `8085` (`MS-ENCUENTROS`).
3. `POST http://localhost:8080/api/encuentros` ➔ Registra un partido (valida clubes vía `MS-EQUIPOS`):
   ```json
   {
     "equipoLocalId": 5,
     "equipoVisitanteId": 1,
     "golesLocal": 2,
     "golesVisitante": 0,
     "fecha": "2026-10-10",
     "hora": "16:00",
     "jornada": 3,
     "estadio": "Estadio Garcilaso de la Vega",
     "arbitro": "Diego Haro",
     "estado": "FINALIZADO"
   }
   ```
4. `GET http://localhost:8080/api/encuentros/tabla-posiciones` ➔ Tabla recalculada (`MS-ESTADISTICAS`).
5. `GET http://localhost:8080/api/equipos/1/estadisticas` ➔ Ficha y racha del equipo (`MS-ESTADISTICAS`).
6. `GET http://localhost:8080/api/estadisticas/resumen` ➔ KPIs del torneo (`MS-ESTADISTICAS`).
7. `GET http://localhost:8080/api/estadisticas/posiciones/export/csv` ➔ Exportación CSV (`MS-ESTADISTICAS`).

---

## 7. Notas Importantes y Pendientes para el Grupo

- **Diferencia arquitectónica respecto al monolito:** Al separar `bd_equipos` y `bd_encuentros`, `DELETE /api/equipos/{id}` en `ms-equipos` ya no consulta directamente la tabla `encuentros`. Si se elimina un club con partidos históricos, `ms-encuentros` maneja un respaldo seguro mostrando `"Equipo #<id>"`.
- **No tocar la carpeta `src/` de la raíz** si desean conservar intacta la referencia del monolito de la Unidad 1; todo el código nuevo vive dentro de `eureka-server/`, `api-gateway/`, `ms-equipos/`, `ms-encuentros/` y `ms-estadisticas/`.
- **`.gitignore` actualizado:** Ya ignora `**/target/`, `**/.mvn/wrapper/maven-wrapper.jar`, logs y archivos de IDE para todos los subproyectos.
- **Siguientes pasos recomendados antes de la sustentación:**
  1. Realizar un ensayo completo con las **3 laptops** conectadas a la misma red (o hotspot móvil si el Wi-Fi de la universidad bloquea tráfico entre clientes).
  2. Probar la **tolerancia a fallos**: con 2 instancias de `ms-encuentros` activas (`8083` y `8085`), apagar una con `Ctrl + C` y demostrar que el frontend y Postman siguen respondiendo sin caída a través del Gateway.
  3. Tomar capturas del dashboard de Eureka (`UP (2)`), cabeceras de Postman (`8083` / `8085`) y del registro de un partido en vivo desde la interfaz web.
