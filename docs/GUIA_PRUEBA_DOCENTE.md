# Guía de Ejecución y Pruebas para Evaluación Docente — Sistema de Gestión de Liga de Fútbol

**Rama:** `rama_Germain`  
**Arquitectura:** Microservicios con Spring Boot 4 / Spring Cloud (Eureka Server, API Gateway WebMVC + LoadBalancer, `ms-equipos`, `ms-encuentros` x2, `ms-estadisticas`, MySQL 8+ y Frontend SPA v12 integrado).

---

## 1. Arquitectura y Puertos

| Servicio | Puerto | Función | Base de Datos |
| :--- | :---: | :--- | :---: |
| **Eureka Server** | `8761` | Registro y descubrimiento de servicios | — |
| **API Gateway + Frontend** | `8080` | Punto de entrada único (`/` web y `/api/**` rutas balanceadas) | — |
| **MS-EQUIPOS** | `8082` | CRUD y búsqueda de clubes | `bd_equipos` |
| **MS-ENCUENTROS (Instancia 1)** | `8083` | CRUD, filtros y validaciones de partidos | `bd_encuentros` |
| **MS-ENCUENTROS (Instancia 2)** | `8085` | Segunda instancia para balanceo de carga (`lb://`) | `bd_encuentros` |
| **MS-ESTADISTICAS** | `8084` | Tabla de posiciones, KPIs, resumen y exportación CSV | Consume vía Eureka |

---

## 2. Requisitos Previos (Solo la primera vez)

1. **Java JDK 17+** y **MySQL** activos en el puerto `3306`.
2. Cargar las bases de datos (`bd_equipos` y `bd_encuentros`) en UTF-8 si aún no existen:
   ```cmd
   mysql -u root -p --default-character-set=utf8mb4 < ms-equipos\sql\script_equipos.sql
   mysql -u root -p --default-character-set=utf8mb4 < ms-encuentros\sql\script_encuentros.sql
   ```
3. Compilar y verificar pruebas unitarias de todos los módulos:
   ```powershell
   .\mvnw.cmd clean package
   ```

---

## 3. Cómo Levantar Todo el Sistema en 1 PC (con soporte para acceso desde otras laptops)

> **Importante:** Al iniciar en una sola máquina, se fija `INSTANCE_IP=127.0.0.1` para la comunicación interna entre microservicios. Así, aunque cambie el Wi-Fi, el API Gateway nunca perderá conexión con los microservicios.

Abrir **6 terminales PowerShell** en la carpeta raíz del proyecto y ejecutar en orden (reemplazar `<TU_CLAVE_MYSQL>` por la contraseña real de MySQL):

**Terminal 1 — Eureka Server (`8761`):**
```powershell
java -jar eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar
```

**Terminal 2 — MS-EQUIPOS (`8082`):**
```powershell
$env:INSTANCE_IP = '127.0.0.1'
$env:MYSQL_PASSWORD = '<TU_CLAVE_MYSQL>'
java -jar ms-equipos\target\ms-equipos-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1
```

**Terminal 3 — MS-ENCUENTROS Instancia 1 (`8083`):**
```powershell
$env:INSTANCE_IP = '127.0.0.1'
$env:MYSQL_PASSWORD = '<TU_CLAVE_MYSQL>'
java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1
```

**Terminal 4 — MS-ENCUENTROS Instancia 2 (`8085`, para balanceo):**
```powershell
$env:INSTANCE_IP = '127.0.0.1'
$env:MYSQL_PASSWORD = '<TU_CLAVE_MYSQL>'
$env:SERVER_PORT = '8085'
java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1
```

**Terminal 5 — MS-ESTADISTICAS (`8084`):**
```powershell
$env:INSTANCE_IP = '127.0.0.1'
java -jar ms-estadisticas\target\ms-estadisticas-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1
```

**Terminal 6 — API Gateway + Frontend (`8080`):**
```powershell
$env:INSTANCE_IP = '127.0.0.1'
java -jar api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1
```

*(Si se desea desplegar los microservicios repartidos en **3 PCs físicas distintas**, seguir [GUIA_DESPLIEGUE_3_PCS.md](GUIA_DESPLIEGUE_3_PCS.md)).*

---

## 4. Acceso en Navegador (PC Principal y Compañeros en la Misma Red)

### En la PC principal:
- **Sistema Web (API Gateway):** http://localhost:8080/
- **Panel de Eureka:** http://localhost:8761/

### Para que el docente o compañeros entren desde otras laptops (mismo Wi-Fi):
1. Abrir **PowerShell como Administrador** en la PC principal (1 sola vez) y habilitar los puertos en el Firewall:
   ```powershell
   New-NetFirewallRule -DisplayName "SistemaFutbol 8080-8761" -Direction Inbound -Protocol TCP -LocalPort 8080,8761 -Action Allow
   ```
2. Consultar la IP Wi-Fi con `ipconfig` (ejemplo: `10.188.127.88`) y compartir:
   - **Sistema Web:** `http://<IP-PC1>:8080/`
   - **Panel Eureka:** `http://<IP-PC1>:8761/`

---

## 5. Checklist de Pruebas para la Evaluación

### A. Verificación de Arquitectura y Registro
1. Abrir **Eureka (`8761`)** y confirmar que figuran `UP`:
   - `API-GATEWAY` (1)
   - `MS-EQUIPOS` (1)
   - `MS-ENCUENTROS` (2 instancias: `8083` y `8085`)
   - `MS-ESTADISTICAS` (1)
2. Probar rutas directas de la pasarela en el navegador:
   - `/api/equipos`
   - `/api/encuentros`
   - `/api/encuentros/tabla-posiciones`
   - `/api/estadisticas/resumen`

### B. Prueba de Balanceo de Carga (`MS-ENCUENTROS`)
1. Consultar varias veces `http://localhost:8080/api/encuentros` (desde Postman, DevTools `F12 → Network` o PowerShell):
   ```powershell
   1..4 | ForEach-Object { (Invoke-WebRequest http://localhost:8080/api/encuentros -UseBasicParsing).Headers['X-Instance-Port'] }
   ```
2. Verificar que la cabecera **`X-Instance-Port`** alterna entre **`8083`** y **`8085`**.

### C. Pruebas de Tolerancia a Fallos (Resiliencia)
1. **Caída de 1 instancia de `MS-ENCUENTROS`:** cerrar la Terminal 4 (`8085`). La pestaña **Encuentros** sigue operando normalmente con la instancia `8083`.
2. **Caída temporal de `Eureka Server`:** detener la Terminal 1 (`8761`) con `Ctrl + C`. La aplicación web (`8080`) y los microservicios ya descubiertos continúan respondiendo gracias a la caché local del cliente Eureka. Al volver a iniciar `eureka-server`, se re-registran en ~5–15 segundos.
3. **Caída de `MS-ESTADISTICAS`:** detener la Terminal 5 (`8084`) y recargar **Tabla de Posiciones** o **Estadísticas**; el sistema muestra un aviso claro sin tecnicismos con el botón **Reintentar** (HTTP `503`).

### D. Pruebas Funcionales y UX/UI en el Frontend (`http://localhost:8080/`)
1. **Tabla de Posiciones:** revisar podio (1.º, 2.º, 3.º), glosario (`PJ`–`PTS`), menú **Exportar** (`CSV`, `Excel`, `PDF`) y clic sobre un club para abrir su ficha lateral.
2. **Encuentros y Registrar Partido:** probar filtros por estado/club/fechas y **Limpiar filtros**. Abrir **Registrar partido** y comprobar las 3 secciones (*Datos principales*, *Resultado*, *Información complementaria* desplegable), bloqueo de rival duplicado, bloqueo de goles negativos y guardado real.
3. **Directorio de Equipos:** probar buscador, cambio de vista **Cuadrícula / Lista**, creación, edición y confirmación al eliminar.
4. **Estadísticas y Temas:** comprobar los 5 KPIs (*Equipo más goleador*, *Mejor defensa*), gráfico horizontal (**Goles / Puntos**) y alternancia **Modo Claro / Modo Oscuro**.

---

## 6. Pruebas Automatizadas (Maven)

Para ejecutar las pruebas unitarias e integración aisladas (H2 en memoria, sin requerir MySQL ni Eureka activos):
```powershell
.\mvnw.cmd test
```
