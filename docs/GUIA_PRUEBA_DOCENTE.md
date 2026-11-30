# Guía de Ejecución y Evaluación Docente — Sistema de Gestión de Liga de Fútbol

**Rama:** `rama_Germain`  
**Stack:** Java 17 · Spring Boot 4 · Spring Cloud (Eureka Server + API Gateway WebMVC + LoadBalancer) · MySQL 8+ · Frontend SPA v12 (WCAG 2.2 AA)

---

## 1. Visión General de la Arquitectura

El sistema implementa una **arquitectura de microservicios desacoplada** con patrón **Database-per-Service**, **Service Discovery**, **API Gateway único** y **balanceo de carga en el cliente**:

```mermaid
flowchart LR
    U["Navegador / Postman\n(PC Docente o Red Local)"] -->|"HTTP :8080\nFrontend + /api/**"| GW["API Gateway\n(:8080)"]
    GW <-->|"Registro y Descubrimiento\n(lb://)"| EU["Eureka Server\n(:8761)"]
    GW -->|"lb://MS-EQUIPOS"| EQ["MS-EQUIPOS\n(:8082)"]
    GW -->|"lb://MS-ENCUENTROS\n(Round-Robin)"| EN1["MS-ENCUENTROS #1\n(:8083)"]
    GW -->|"lb://MS-ENCUENTROS\n(Round-Robin)"| EN2["MS-ENCUENTROS #2\n(:8085)"]
    GW -->|"lb://MS-ESTADISTICAS"| ES["MS-ESTADISTICAS\n(:8084)"]
    ES -.->|"Consume vía Eureka"| EQ
    ES -.->|"Consume vía Eureka"| EN1
    EQ --> DB1[("MySQL\nbd_equipos")]
    EN1 --> DB2[("MySQL\nbd_encuentros")]
    EN2 --> DB2
```

### Inventario de Servicios y Puertos

| Servicio | Puerto | Responsabilidad | Base de Datos |
| :--- | :---: | :--- | :---: |
| **Eureka Server** | `8761` | Registro dinámico y monitoreo de instancias activas | — |
| **API Gateway + Frontend** | `8080` | Punto de entrada único (`/` interfaz web y `/api/**` enrutamiento balanceado) | — |
| **MS-EQUIPOS** | `8082` | Gestión CRUD, validación de duplicados y búsqueda de clubes | `bd_equipos` |
| **MS-ENCUENTROS (Instancia 1)** | `8083` | Gestión CRUD, filtros por club/fecha/estado y reglas de partidos | `bd_encuentros` |
| **MS-ENCUENTROS (Instancia 2)** | `8085` | Réplica activa para demostrar balanceo de carga y alta disponibilidad | `bd_encuentros` |
| **MS-ESTADISTICAS** | `8084` | Cálculo de tabla de posiciones, KPIs, resumen del torneo y exportación CSV | Consume vía Eureka |

---

## 2. Preparación Previa (Solo la primera vez)

1. **Requisitos:** Java JDK 17+ y MySQL activo en el puerto `3306`.
2. **Cargar esquemas y datos iniciales en UTF-8:**
   ```cmd
   mysql -u root -p --default-character-set=utf8mb4 < ms-equipos\sql\script_equipos.sql
   mysql -u root -p --default-character-set=utf8mb4 < ms-encuentros\sql\script_encuentros.sql
   ```
3. **Compilar todos los módulos y ejecutar sus pruebas unitarias:**
   ```powershell
   .\mvnw.cmd clean package
   ```
   **Resultado esperado:** `BUILD SUCCESS` en los 6 proyectos.

---

## 3. Puesta en Marcha en 1 Computadora (Paso a Paso)

> **Por qué se usa `INSTANCE_IP=127.0.0.1`:** fija la comunicación interna entre microservicios por *loopback* para que un cambio de red Wi-Fi durante la exposición no interrumpa el enrutamiento del API Gateway, mientras que el acceso externo de navegadores sigue funcionando por la IP Wi-Fi de la máquina.

Abrir **6 terminales PowerShell** en la raíz del proyecto y ejecutar en el siguiente orden *(reemplazar `<CLAVE_MYSQL>` por la contraseña de MySQL)*:

| Orden | Servicio | Comando PowerShell | Señal de que arrancó bien |
| :---: | :--- | :--- | :--- |
| **1** | **Eureka Server** (`8761`) | `java -jar eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar` | `Started EurekaServerApplication` y `Tomcat started on port 8761` |
| **2** | **MS-EQUIPOS** (`8082`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; java -jar ms-equipos\target\ms-equipos-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **3** | **MS-ENCUENTROS #1** (`8083`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **4** | **MS-ENCUENTROS #2** (`8085`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; $env:SERVER_PORT='8085'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `Tomcat started on port 8085` y `registration status: 204` |
| **5** | **MS-ESTADISTICAS** (`8084`) | `$env:INSTANCE_IP='127.0.0.1'; java -jar ms-estadisticas\target\ms-estadisticas-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **6** | **API Gateway** (`8080`) | `$env:INSTANCE_IP='127.0.0.1'; java -jar api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `Tomcat started on port 8080` y `registration status: 204` |

*(Para desplegar los servicios distribuidos físicamente en **3 computadoras distintas**, ver [GUIA_DESPLIEGUE_3_PCS.md](GUIA_DESPLIEGUE_3_PCS.md)).*

---

## 4. Acceso para el Docente y Equipos en Red Local (Wi-Fi)

### En la PC principal
- **Aplicación Web (Frontend + Gateway):** http://localhost:8080/
- **Panel de Monitoreo Eureka:** http://localhost:8761/

### Desde la laptop del docente u otros compañeros (mismo Wi-Fi)
1. Abrir **PowerShell como Administrador** en la PC principal (solo la primera vez):
   ```powershell
   New-NetFirewallRule -DisplayName "SistemaFutbol 8080-8761" -Direction Inbound -Protocol TCP -LocalPort 8080,8761 -Action Allow
   ```
2. Obtener la IP Wi-Fi con `ipconfig` (campo *Dirección IPv4*) y abrir en Chrome o Edge:
   - **Sistema Web:** `http://<IP-PC1>:8080/`
   - **Panel Eureka:** `http://<IP-PC1>:8761/`

---

## 5. Rúbrica Práctica de Pruebas (Qué Probar y Qué Demuestra)

### Prueba 1 — Descubrimiento de Servicios y Enrutamiento por Gateway
- **Acción:** Abrir `http://localhost:8761/` y luego consultar en el navegador las rutas del Gateway:
  - `http://localhost:8080/api/equipos`
  - `http://localhost:8080/api/encuentros`
  - `http://localhost:8080/api/encuentros/tabla-posiciones`
  - `http://localhost:8080/api/estadisticas/resumen`
- **Resultado esperado:** En Eureka aparecen **4 servicios (`UP`)** y **5 instancias** (`MS-ENCUENTROS` con **2**). Las rutas `/api/...` devuelven JSON válido pasando por el puerto único `8080`.
- **Concepto demostrado:** *Service Discovery* + *Single Entry Point (API Gateway)*.

### Prueba 2 — Balanceo de Carga entre Instancias (`MS-ENCUENTROS`)
- **Acción:** Ejecutar en PowerShell 4 peticiones seguidas a través del Gateway:
  ```powershell
  1..4 | ForEach-Object { (Invoke-WebRequest http://localhost:8080/api/encuentros -UseBasicParsing).Headers['X-Instance-Port'] }
  ```
- **Resultado esperado:** La cabecera `X-Instance-Port` alterna entre **`8083`** y **`8085`** (p. ej. `8083`, `8085`, `8083`, `8085`).
- **Concepto demostrado:** *Client-Side Load Balancing* (`lb://MS-ENCUENTROS`).

### Prueba 3 — Tolerancia a Fallos (3 Escenarios Reales)
| Escenario | Cómo provocarlo | Comportamiento esperado | Concepto demostrado |
| :--- | :--- | :--- | :--- |
| **A. Caída de 1 réplica** | Cerrar Terminal 4 (`MS-ENCUENTROS` `8085`) | **Encuentros** sigue operando sin errores usando la instancia `8083`. | Alta disponibilidad / Redundancia |
| **B. Caída temporal de Eureka** | Detener Terminal 1 (`8761`) con `Ctrl + C` | La web (`8080`) y las APIs ya descubiertas **siguen respondiendo** mediante caché local; al reiniciar Eureka, se re-registran en ~5–15 s. | Tolerancia a caída del registro |
| **C. Caída de microservicio de analítica** | Detener Terminal 5 (`MS-ESTADISTICAS` `8084`) | El Gateway responde HTTP `503` controlado y la web muestra un aviso humano con botón **Reintentar** (sin pantallas rotas). | Degradación elegante (*Graceful Degradation*) |

### Prueba 4 — Usabilidad, Validación y Flujo Funcional (`http://localhost:8080/`)
1. **Tabla de Posiciones:** verificar podio (1.º, 2.º, 3.º), glosario (`PJ`–`PTS`), menú agrupado **Exportar** (`CSV` real desde backend, `Excel`, `PDF`) y clic sobre cualquier club para abrir su ficha lateral.
2. **Encuentros y Registrar Partido:** probar filtros (estado, club, rango de fechas) + **Limpiar filtros**. Abrir **Registrar partido** y validar:
   - Formulario en 3 bloques (*Datos principales*, *Resultado*, *Información complementaria* desplegable).
   - Bloqueo proactivo si Local = Visitante y rechazo de goles negativos.
   - Registro real, recálculo inmediato en Tabla de Posiciones y edición/eliminación posterior.
3. **Directorio de Equipos:** búsqueda instantánea, cambio **Cuadrícula / Lista**, alta, edición y confirmación protegida al eliminar.
4. **Estadísticas y Accesibilidad:** 5 KPIs (*Equipo más goleador*, *Mejor defensa*), gráfico horizontal (**Goles / Puntos**) y cambio entre **Modo Claro / Modo Oscuro**.

### Prueba 5 — Suite de Pruebas Automatizadas (Sin dependencias externas)
```powershell
.\mvnw.cmd test
```
**Resultado esperado:** Todos los módulos compilan y pasan sus pruebas con base H2 en memoria (`BUILD SUCCESS`).

---

## 6. Solución Rápida de Imprevistos Durante la Exposición

- **Puerto `8080` ocupado en la PC:** iniciar el API Gateway con `$env:SERVER_PORT = '8081'` y acceder por `:8081`.
- **El Wi-Fi de la universidad bloquea conexión entre laptops (*AP Isolation*):** activar **Zona Wi-Fi / Compartir Internet** desde un celular, conectar las laptops a esa red y usar la nueva IP de `ipconfig`.
- **Error `Access denied for user 'root'`:** verificar que `$env:MYSQL_PASSWORD` coincida con la clave local de MySQL antes de lanzar `ms-equipos` y `ms-encuentros`.
