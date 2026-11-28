# Informe de Auditoría Técnica y Validación Integral — `sistemaFutbol` (Microservicios)

**Rama evaluada:** `rama_Germain`  
**Arquitectura:** Spring Boot `4.2.0` + Spring Cloud `2026.0.0` (`5.1.0`) + Java `17` + MySQL `8.0+` / MariaDB  
**Proyectos auditados:** `eureka-server`, `api-gateway`, `ms-equipos`, `ms-encuentros`, `ms-estadisticas`

---

## 1. Informe de Auditoría Técnica (Fase 1)

### 1.1 Estado General: Implementado vs. Verificado vs. Pendiente

| Componente / Capacidad | Estado de Implementación | Estado de Verificación | Observaciones |
| :--- | :---: | :---: | :--- |
| `eureka-server` (`8761`) | Implementado | **Verificado en vivo** | Dashboard HTTP `200`, registro y expulsión (`eviction`) comprobados. |
| `api-gateway` (`8080` por defecto; validado en `8081` por conflicto local con Docker en `:8080`) | Implementado | **Verificado en vivo** | Enrutamiento `lb://`, prioridad de rutas, CORS y SPA estática verificados. |
| `ms-equipos` (`8082`, BD `bd_equipos`) | Implementado | **Verificado en vivo** | CRUD completo, unicidad de nombre y búsqueda por nombre verificados vía Gateway. |
| `ms-encuentros` (`8083` y `8085`, BD `bd_encuentros`) | Implementado | **Verificado en vivo** | CRUD, filtros (incluyendo fecha parcial), recientes, cabeceras `X-Instance-Port` / `X-Instance-Id` y validación contra `MS-EQUIPOS` verificados. |
| `ms-estadisticas` (`8084`, sin BD propia) | Implementado | **Verificado en vivo** | Tabla de posiciones FIFA, estadísticas por equipo (`PJ`/`racha`), resumen global y exportación CSV UTF-8 BOM verificados vía Gateway. |
| Balanceo Round-Robin (`MS-ENCUENTROS` `8083` ↔ `8085`) | Implementado | **Verificado en vivo** | 8 peticiones consecutivas alternando `8083` y `8085` exactamente 4/4. |
| Tolerancia a fallos al detener `8085` | Implementado | **Verificado en vivo** | Errores transitorios `500` durante ventana de expiración (~15–20 s); luego 100% `200` sobre `8083`. |
| Pruebas unitarias automatizadas (`mvnw test`) | Plantilla `@SpringBootTest` | **Pendiente de aislar** | Las clases `*ApplicationTests` cargan el contexto completo y dependen de MySQL/Eureka activos. |
| Despliegue físico en 3 computadoras en red LAN | Configurado (variables externas + `INSTANCE_IP`) | **Pendiente en red física** | Requiere ensayo físico con las 3 laptops conectadas a la misma red/hotspot. |

---

### 1.2 Hallazgos de la Auditoría sobre los 5 Proyectos

1. **Registro de IP en LAN con adaptadores virtuales (`api-gateway`, `ms-equipos`, `ms-encuentros`, `ms-estadisticas`) — *Corregido*:**
   - **Problema:** Los 4 clientes Eureka usaban únicamente `${spring.cloud.client.ip-address}` sin permitir sobrescribir la IP publicada. En Windows con Docker Desktop, WSL2, VirtualBox o VMware, Spring Cloud suele seleccionar una IP virtual (`172.x.x.x` o `192.168.56.x`) inalcanzable desde otras computadoras de la red LAN.
   - **Solución aplicada:** Se agregó `eureka.instance.ip-address=${INSTANCE_IP:${spring.cloud.client.ip-address}}` y se incorporó `INSTANCE_IP` en `eureka.instance.instance-id`.

2. **Asimetría de caché de LoadBalancer y tiempos de expiración Eureka (`ms-equipos`, `ms-encuentros`, `ms-estadisticas`, `api-gateway`) — *Corregido*:**
   - **Problema:** Solo `api-gateway` definía `registry-fetch-interval-seconds=5` y `spring.cloud.loadbalancer.cache.ttl=5s`. En `ms-estadisticas` y `ms-encuentros` se usaban los valores por defecto (30 s de refresco, 35 s de caché LoadBalancer y 90 s de expiración de lease en Eureka), provocando fallos prolongados cuando se cae una instancia.
   - **Solución aplicada:** Se unificaron `eureka.client.registry-fetch-interval-seconds=5`, `eureka.instance.lease-renewal-interval-in-seconds=5`, `eureka.instance.lease-expiration-duration-in-seconds=15` en los 4 clientes y `spring.cloud.loadbalancer.cache.ttl=5s` en `ms-encuentros` y `ms-estadisticas`.

3. **Timeouts indefinidos en llamadas `RestClient` entre microservicios (`ms-encuentros`, `ms-estadisticas`) — *Corregido*:**
   - **Problema:** `RestClientConfig` creaba `RestClient.builder()` sin tiempos límite de conexión ni lectura. Si una laptop en red LAN se desconecta abruptamente, las peticiones inter-microservicio podían quedar colgadas.
   - **Solución aplicada:** Se configuró `SimpleClientHttpRequestFactory` con `connectTimeout = 3s` y `readTimeout = 5s`.

4. **Código HTTP `400` ante indisponibilidad de microservicios dependientes (`ms-encuentros`, `ms-estadisticas`) — *Corregido*:**
   - **Problema:** Cuando `MS-EQUIPOS` o `MS-ENCUENTROS` no respondían (`RestClientException`), los clientes lanzaban `ReglaDeNegocioException` (HTTP `400 Bad Request`) en lugar de `503 Service Unavailable`.
   - **Solución aplicada:** Se introdujo `ServicioNoDisponibleException` mapeada a HTTP `503` en `GlobalExceptionHandler` manteniendo el formato JSON `{"error": "...", "status": 503}`.

5. **Filtro por fechas parcial en `ms-encuentros` (`EncuentroServiceImpl` / `EncuentroRepository`) — *Corregido*:**
   - **Problema:** `listarEncuentrosFiltrados` requería ambos parámetros (`fechaInicio != null && fechaFin != null`); si desde el frontend o Postman se enviaba solo `fechaInicio` o solo `fechaFin`, el filtro de fecha se ignoraba silenciosamente.
   - **Solución aplicada:** Se añadió la consulta JPQL `buscarFiltrados` en `EncuentroRepository` que soporta filtros parciales y valida que `fechaInicio <= fechaFin`.

6. **Detección de puerto del Gateway en el frontend (`api-gateway/src/main/resources/static/app.js`) — *Corregido*:**
   - **Problema:** `GATEWAY_BASE_URL` solo tomaba `window.location.origin` si `window.location.port === '8080'`. Si `api-gateway` se ejecuta en otro puerto (por ejemplo `8081` cuando Docker/XAMPP ocupa el `8080`), el frontend intentaba llamar a `http://localhost:8080`.
   - **Solución aplicada:** Ahora toma automáticamente `window.location.origin` para cualquier puerto HTTP del Gateway (excluyendo puertos de servidores estáticos locales como `5500`, `5501`, `3000`, `5173`), conservando el override `?gateway=`.

7. **Diferencia arquitectónica documentada respecto al monolito (`ms-equipos` `DELETE /api/equipos/{id}`):**
   - En el monolito original se impedía borrar un club con partidos registrados consultando directamente la tabla `encuentros`. Al separar `bd_equipos` y `bd_encuentros`, `ms-equipos` elimina sin acceso directo a `bd_encuentros`, y `ms-encuentros` usa un respaldo seguro (`"Equipo #<id>"`). Se mantiene intacto según el diseño definido en `GUIA_EQUIPO_MICROSERVICIOS.md`.

8. **Puerto configurable en `eureka-server` — *Corregido*:**
   - Se actualizó `server.port=${SERVER_PORT:8761}` para mantener consistencia con el resto de microservicios.

---

## 2. Resumen de Correcciones Aplicadas al Código

| Archivo Modificado / Creado | Cambio Realizado | Motivo |
| :--- | :--- | :--- |
| `eureka-server/src/main/resources/application.properties` | `server.port=${SERVER_PORT:8761}` | Permitir configuración externa por variable de entorno. |
| `api-gateway/src/main/resources/application.properties` | `INSTANCE_IP`, `lease-renewal=5`, `lease-expiration=15` | Evitar registro con IP virtual en LAN y acelerar detección de caídas. |
| `ms-equipos/src/main/resources/application.properties` | `INSTANCE_IP`, `registry-fetch=5`, `lease-renewal=5`, `lease-expiration=15` | Registro LAN determinista y refresco rápido. |
| `ms-encuentros/src/main/resources/application.properties` | `INSTANCE_IP`, `registry-fetch=5`, `lease-renewal=5`, `lease-expiration=15`, `loadbalancer.cache.ttl=5s` | Registro LAN determinista y failover ágil. |
| `ms-estadisticas/src/main/resources/application.properties` | `INSTANCE_IP`, `registry-fetch=5`, `lease-renewal=5`, `lease-expiration=15`, `loadbalancer.cache.ttl=5s` | Garantizar que `MS-ESTADISTICAS` también deje de enviar tráfico a nodos caídos en ~5 s. |
| `api-gateway/src/main/resources/static/app.js` | Detección dinámica de `window.location.origin` independiente del puerto | Compatibilidad inmediata si `api-gateway` corre en `:8080` o puerto alterno. |
| `ms-encuentros/.../config/RestClientConfig.java` | `SimpleClientHttpRequestFactory` (`connectTimeout=3s`, `readTimeout=5s`) | Evitar bloqueos en red LAN ante caídas de PC 2/PC 3. |
| `ms-estadisticas/.../config/RestClientConfig.java` | `SimpleClientHttpRequestFactory` (`connectTimeout=3s`, `readTimeout=5s`) | Evitar bloqueos en agregaciones cuando un servicio remoto no responde. |
| `ms-encuentros/.../exception/ServicioNoDisponibleException.java` + `GlobalExceptionHandler.java` + `EquipoClient.java` | Excepción dedicada mapeada a HTTP `503` | Semántica REST correcta ante fallos de comunicación con `MS-EQUIPOS`. |
| `ms-estadisticas/.../exception/ServicioNoDisponibleException.java` + `GlobalExceptionHandler.java` + `EquipoClient.java` + `EncuentroClient.java` | Excepción dedicada mapeada a HTTP `503` | Semántica REST correcta ante fallos de comunicación con `MS-EQUIPOS` o `MS-ENCUENTROS`. |
| `ms-encuentros/.../repository/EncuentroRepository.java` + `EncuentroServiceImpl.java` | Consulta JPQL `buscarFiltrados` + validación `fechaInicio <= fechaFin` | Corregir filtros parciales por fecha única (`fechaInicio` o `fechaFin`). |

### Verificación de compilación tras correcciones
Los 5 proyectos fueron recompilados y empaquetados con `.\mvnw.cmd -q clean package -DskipTests`:

| Proyecto | Comando | Código de Salida | Resultado |
| :--- | :--- | :---: | :--- |
| `eureka-server` | `.\mvnw.cmd clean package -DskipTests` | `0` | `BUILD SUCCESS` |
| `ms-equipos` | `.\mvnw.cmd clean package -DskipTests` | `0` | `BUILD SUCCESS` |
| `ms-encuentros` | `.\mvnw.cmd clean package -DskipTests` | `0` | `BUILD SUCCESS` |
| `ms-estadisticas` | `.\mvnw.cmd clean package -DskipTests` | `0` | `BUILD SUCCESS` |
| `api-gateway` | `.\mvnw.cmd clean package -DskipTests` | `0` | `BUILD SUCCESS` |

---

## 3. Tabla de Resultados Reales Obtenidos (Fases 2 y 3)

> **Entorno de ejecución real:** Windows local con MySQL 8.0 (`bd_equipos` y `bd_encuentros` poblados desde `script_equipos.sql` y `script_encuentros.sql` en UTF-8). Dado que el puerto `8080` estaba ocupado por Docker Desktop (`com.docker.backend` / `wslrelay`), `api-gateway` se ejecutó en `8081` para esta validación sin detener Docker.

### 3.1 Pruebas Funcionales e Integración (Fase 2)

| # | Prueba | Método y Endpoint (vía Gateway) | HTTP Esperado | HTTP Obtenido | Resultado Real Observado | Estado |
| :-: | :--- | :--- | :-: | :-: | :--- | :---: |
| 1 | Disponibilidad Eureka UI | `GET http://localhost:8761/` | `200` | `200` | Panel web Eureka activo | **APROBADA** |
| 2 | Registro en Eureka | `GET http://localhost:8761/eureka/apps` | `200` | `200` | `API-GATEWAY (1)`, `MS-EQUIPOS (1: 8082)`, `MS-ENCUENTROS (2: 8083, 8085)`, `MS-ESTADISTICAS (1: 8084)` | **APROBADA** |
| 3 | Carga Frontend SPA | `GET /`, `/app.js`, `/logos/universitario.jpg` | `200` | `200` | Recursos estáticos servidos desde `api-gateway` | **APROBADA** |
| 4 | Listar equipos | `GET /api/equipos` | `200` | `200` | `6` equipos ordenados alfabéticamente | **APROBADA** |
| 5 | Crear equipo | `POST /api/equipos` | `201` | `201` | Creado `id=7` (`Sport Boys Validacion`) | **APROBADA** |
| 6 | Validar unicidad equipo | `POST /api/equipos` (duplicado) | `400` | `400` | `Ya existe un equipo registrado con el nombre: Sport Boys Validacion` | **APROBADA** |
| 7 | Consultar equipo por ID | `GET /api/equipos/7` | `200` | `200` | Retorna datos del equipo `7` | **APROBADA** |
| 8 | Buscar equipo por nombre | `GET /api/equipos/buscar?nombre=Validacion` | `200` | `200` | `1` coincidencia encontrada | **APROBADA** |
| 9 | Actualizar equipo | `PUT /api/equipos/7` | `200` | `200` | Actualizado a `Sport Boys Validacion Editado` | **APROBADA** |
| 10 | Eliminar equipo | `DELETE /api/equipos/7` + `GET /api/equipos/7` | `204` / `404` | `204` / `404` | Eliminado y confirmado inexistente | **APROBADA** |
| 11 | Comunicación `MS-ENCUENTROS` → `MS-EQUIPOS` (equipo inexistente) | `POST /api/encuentros` (`equipoLocalId=9999`) | `404` | `404` | `El equipo con ID 9999 no existe en MS-EQUIPOS.` | **APROBADA** |
| 12 | Regla negocio local = visitante | `POST /api/encuentros` (`1` vs `1`) | `400` | `400` | `Un equipo no puede enfrentarse a sí mismo.` | **APROBADA** |
| 13 | Registrar encuentro válido | `POST /api/encuentros` (`5` vs `1`, `2-0`) | `201` | `201` | Creado `id=7` con nombres resueltos (`Cienciano` vs `Universitario de Deportes`), atendido por `8083` | **APROBADA** |
| 14 | Consultar encuentro por ID | `GET /api/encuentros/7` | `200` | `200` | Atendido por instancia `8085` | **APROBADA** |
| 15 | Filtro parcial por fecha (corrección) | `GET /api/encuentros?fechaInicio=2026-10-01` | `200` | `200` | `1` encuentro retornado | **APROBADA** |
| 16 | Filtro rango invertido (corrección) | `GET /api/encuentros?fechaInicio=2026-10-20&fechaFin=2026-09-01` | `400` | `400` | Rechazado por regla de negocio | **APROBADA** |
| 17 | Actualizar y eliminar encuentro | `PUT /api/encuentros/7` y `DELETE /api/encuentros/7` | `200` / `204` | `200` / `204` | Marcador actualizado a `2-1` y luego eliminado para mantener BD limpia | **APROBADA** |
| 18 | Tabla de posiciones | `GET /api/encuentros/tabla-posiciones` | `200` | `200` | `6` filas, líder `#1 Sporting Cristal` (`4` pts, `DG +3`) | **APROBADA** |
| 19 | Estadísticas por equipo | `GET /api/equipos/1/estadisticas` | `200` | `200` | `Universitario de Deportes`: `PJ=2, PG=1, PE=0, PP=1, GF=2, GC=2, PTS=3, racha=["G","P"]` | **APROBADA** |
| 20 | Resumen general torneo | `GET /api/estadisticas/resumen` | `200` | `200` | `totalPartidos=6, totalGoles=15, promedio=2.5, goleador=Alianza Lima (5), mejorDefensa=Cienciano (1)` | **APROBADA** |
| 21 | Exportación CSV | `GET /api/estadisticas/posiciones/export/csv` | `200` | `200` | `Content-Type: text/csv;charset=UTF-8`, `Content-Disposition: attachment; filename="posiciones.csv"`, `7` líneas (cabecera + 6 clubes) | **APROBADA** |

### 3.2 Pruebas de Spring Cloud LoadBalancer y Tolerancia a Fallos (Fase 3)

#### Escenario A — Dos instancias activas (`8083` y `8085`) en `GET /api/encuentros/recientes`

| Petición | HTTP | `X-Instance-Port` | `X-Instance-Id` |
| :-: | :-: | :-: | :--- |
| 1 | `200` | `8083` | `MS-ENCUENTROS:<IP_HOST>:8083` |
| 2 | `200` | `8085` | `MS-ENCUENTROS:<IP_HOST>:8085` |
| 3 | `200` | `8083` | `MS-ENCUENTROS:<IP_HOST>:8083` |
| 4 | `200` | `8085` | `MS-ENCUENTROS:<IP_HOST>:8085` |
| 5 | `200` | `8083` | `MS-ENCUENTROS:<IP_HOST>:8083` |
| 6 | `200` | `8085` | `MS-ENCUENTROS:<IP_HOST>:8085` |
| 7 | `200` | `8083` | `MS-ENCUENTROS:<IP_HOST>:8083` |
| 8 | `200` | `8085` | `MS-ENCUENTROS:<IP_HOST>:8085` |

#### Escenario B — Detención abrupta de instancia `8085` (Failover)

- **En `T = 0 s` (inmediatamente tras terminar abruptamente el proceso `8085`):**
  - Eureka aún conservaba las 2 instancias (`8083, 8085`) a la espera del vencimiento del lease (`15 s`).
  - Petición 1 → `HTTP 200` (`8083`)
  - Petición 2 → `HTTP 500` *(error transitorio esperado: el Gateway intentó conectar a `8085` antes de vencer el lease y la caché de 5 s; no hay filtro Retry automático configurado en Gateway WebMVC).*
  - Petición 3 → `HTTP 200` (`8083`)
  - Petición 4 → `HTTP 500` *(misma ventana transitoria).*
- **En `T = 22 s` (tras expiración del lease de 15 s y refresco de caché de 5 s):**
  - Eureka actualizó `MS-ENCUENTROS` a **1 instancia (`8083`)**.
  - 6 peticiones consecutivas a `GET /api/encuentros/recientes`: **6/6 `HTTP 200`** todas atendidas por `X-Instance-Port=8083`.
  - Llamadas indirectas vía `MS-ESTADISTICAS` (`GET /api/encuentros/tabla-posiciones` y `GET /api/estadisticas/resumen`): **2/2 `HTTP 200`**.

> **Nota para la sustentación:** Si la instancia `8085` se detiene ordenadamente con `Ctrl + C` (apagado limpio de Spring Boot), el cliente ejecuta *deregister* inmediato en Eureka (`DELETE /eureka/apps/...`), reduciendo la ventana de convergencia a solo ~5 segundos (el TTL de la caché del LoadBalancer).

---

## 4. Lista de Evidencias a Capturar para la Sustentación

1. **Consolas / Terminales en las 3 PCs:**
   - PC 1: MySQL activo (`SHOW DATABASES;` mostrando `bd_equipos` y `bd_encuentros`), `eureka-server` (`8761`) y `api-gateway` (`8080`).
   - PC 2: `ms-equipos` (`8082`) y `ms-encuentros` instancia 1 (`8083`) mostrando `INSTANCE_IP` de PC 2.
   - PC 3: `ms-encuentros` instancia 2 (`8085`) y `ms-estadisticas` (`8084`) mostrando `INSTANCE_IP` de PC 3.
2. **Dashboard de Eureka (`http://<IP_PC1>:8761`):**
   - Captura 1: Los 4 servicios `UP`, destacando `MS-ENCUENTROS` con **2 instancias** (IP de PC 2 en `8083` e IP de PC 3 en `8085`).
   - Captura 2: Tras apagar la instancia de PC 3 (`8085`), `MS-ENCUENTROS` actualizado a **1 instancia** (`8083`).
3. **Postman (Colección `postman/SistemaFutbol_Microservicios.postman_collection.json`):**
   - Captura de `POST /api/equipos` (`201 Created`) y `GET /api/equipos` (`200 OK`).
   - Captura de `POST /api/encuentros` con `equipoLocalId: 9999` devolviendo `404 Not Found` (prueba comunicación `MS-ENCUENTROS` → `MS-EQUIPOS`).
   - Captura de `POST /api/encuentros` válido (`201 Created`) devolviendo los nombres de equipos enriquecidos.
   - Capturas comparativas de la pestaña **Headers** en `GET /api/encuentros/recientes` mostrando alternancia real de `X-Instance-Port: 8083` y `X-Instance-Port: 8085` (y `X-Instance-Id` con las IPs distintas de PC 2 y PC 3).
   - Captura de `GET /api/encuentros/recientes` respondiendo `200 OK` solo por `8083` tras apagar `8085`.
   - Captura de `GET /api/encuentros/tabla-posiciones`, `GET /api/estadisticas/resumen` y descarga de `posiciones.csv`.
4. **Interfaz Web SPA (`http://<IP_PC1>:8080`):**
   - Captura de la Tabla de Posiciones, Registro de Partido desde modal, Dashboard con gráfico/rachas y descarga de CSV desde una laptop cliente en la misma red LAN.
5. **Conectividad de red:**
   - Captura de `ipconfig` en las 3 PCs y `Test-NetConnection` exitoso desde PC 2/PC 3 hacia PC 1 (`3306` y `8761`).

---

## 5. Relación de Errores Detectados y Tareas Pendientes

### Errores y limitaciones detectadas (registro transparente)
1. **Ventana transitoria de HTTP `500` al matar abruptamente una instancia de `MS-ENCUENTROS`:** Al no contar con `Retry` automático en `api-gateway`, las peticiones que el Round-Robin envía a la instancia caída antes de que expire el lease (`15 s`) y la caché (`5 s`) devuelven `500`. Detener con `Ctrl + C` reduce esta ventana a `<= 5 s`.
2. **Conflicto potencial del puerto `8080` en máquinas con Docker / XAMPP / IIS:** En la PC de validación, Docker Desktop ocupaba `:8080`. En PC 1 de sustentación debe liberarse el `:8080` o iniciar `api-gateway` con `SERVER_PORT=8081` (ya soportado automáticamente por `app.js`).
3. **Pruebas `mvnw test` acopladas a infraestructura:** Las clases `*ApplicationTests.java` generadas por Spring Initializr intentan levantar JPA/MySQL y Eureka al ejecutar `mvnw test` sin perfil aislado; por ello la compilación actual se ejecuta con `-DskipTests`.
4. **Integridad referencial lógica al eliminar equipos:** `DELETE /api/equipos/{id}` permite borrar clubes aunque existan partidos en `bd_encuentros` (respaldo `"Equipo #<id>"` en `ms-encuentros`).

### Tareas pendientes antes de la demostración final y de fusionar a `main`
- [ ] Ejecutar el ensayo real en las **3 computadoras físicas** conectadas a la misma red Wi-Fi / hotspot móvil siguiendo [`docs/GUIA_DESPLIEGUE_3_PCS.md`](GUIA_DESPLIEGUE_3_PCS.md).
- [ ] Verificar en PC 1 que el puerto `8080` esté libre (o acordar `8081`) y crear el usuario MySQL remoto con permisos únicamente sobre `bd_equipos` y `bd_encuentros`.
- [ ] Ejecutar la colección de Postman contra `http://<IP_PC1>:8080` y capturar todas las evidencias de la sección 4.
- [ ] Revisar y validar en equipo el Pull Request de `rama_Germain` antes de integrar cambios a `main`.
