# Guía de Implementación y Despliegue Distribuido en 3 Computadoras (Windows)

Esta guía permite desplegar el **Sistema de Gestión de Liga de Fútbol (Arquitectura de Microservicios)** usando **3 computadoras Windows en una misma red local (LAN / Wi-Fi / Hotspot móvil)** sin modificar código fuente ni exponer contraseñas en el repositorio.

---

## 1. Topología de Red y Asignación de Roles

Asigne o anote la IPv4 LAN real de cada equipo ejecutando `ipconfig` (buscar **Adaptador de LAN inalámbrica Wi-Fi** o **Ethernet**, NO adaptadores `vEthernet (WSL)` ni `VirtualBox`).

> En los comandos de esta guía se usan IPs de ejemplo. **Reemplace cada IP por la IP real de sus 3 equipos:**
> - **`IP_PC1`** = `192.168.1.10` *(Infraestructura + BD)*
> - **`IP_PC2`** = `192.168.1.11` *(Negocio 1)*
> - **`IP_PC3`** = `192.168.1.12` *(Negocio 2 + Balanceo)*

| Equipo | IP Ejemplo | Servicios que Ejecuta | Puertos TCP Entrantes |
| :--- | :---: | :--- | :---: |
| **PC 1** | `192.168.1.10` | MySQL, `eureka-server`, `api-gateway` | `3306`, `8761`, `8080` |
| **PC 2** | `192.168.1.11` | `ms-equipos`, `ms-encuentros` (Instancia 1) | `8082`, `8083` |
| **PC 3** | `192.168.1.12` | `ms-encuentros` (Instancia 2), `ms-estadisticas` | `8085`, `8084` |

---

## 2. Requisitos Previos en las 3 Computadoras

1. **Java JDK 17+** instalado y en `PATH`:
   ```cmd
   java -version
   ```
2. **Repositorio clonado en la rama de microservicios (`rama_Germain`)** en las 3 PCs:
   ```cmd
   git clone https://github.com/Prolexis/sistemaFutbol.git
   cd sistemaFutbol
   git checkout rama_Germain
   ```
3. **Red común sin aislamiento de clientes:** Si el Wi-Fi de la universidad bloquea comunicación entre laptops (*AP Isolation*), usar un **hotspot móvil** o un router/switch local.
4. **PC 1 únicamente:** MySQL 8.0+ o MariaDB (XAMPP) activo en el puerto `3306` y puerto `8080` libre *(si Docker/XAMPP ocupa `8080`, usar `SERVER_PORT=8081`)*.

---

## 3. Variables de Entorno Soportadas

| Variable | Servicios que la usan | Valor por defecto | Uso en despliegue de 3 PCs |
| :--- | :--- | :---: | :--- |
| `EUREKA_HOSTNAME` | `eureka-server` | `localhost` | `IP_PC1` |
| `EUREKA_HOST` | `api-gateway`, `ms-equipos`, `ms-encuentros`, `ms-estadisticas` | `localhost` | `IP_PC1` |
| `EUREKA_PORT` | Todos los clientes | `8761` | `8761` |
| `INSTANCE_IP` | `api-gateway`, `ms-equipos`, `ms-encuentros`, `ms-estadisticas` | IP autodetectada | **IP LAN real de la PC donde corre el servicio** (evita que Eureka registre IPs virtuales de WSL/Docker) |
| `SERVER_PORT` | Todos | `8761`/`8080`/`8082`/`8083`/`8084` | `8085` para la 2da instancia de `ms-encuentros` en PC 3 |
| `MYSQL_HOST` | `ms-equipos`, `ms-encuentros` | `localhost` | `IP_PC1` |
| `MYSQL_PORT` | `ms-equipos`, `ms-encuentros` | `3306` | `3306` |
| `MYSQL_USER` | `ms-equipos`, `ms-encuentros` | `root` | Usuario MySQL remoto (ej. `liga_user`) |
| `MYSQL_PASSWORD` | `ms-equipos`, `ms-encuentros` | *(vacío)* | Contraseña configurada en PC 1 (solo en memoria/terminal, nunca en Git) |

---

## 4. Configuración de MySQL Remoto (Solo en PC 1)

### 4.1 Crear las bases de datos y datos iniciales
Ejecute ambos scripts en MySQL Workbench, phpMyAdmin o consola MySQL:
```cmd
mysql -u root -p --default-character-set=utf8mb4 < ms-equipos\script_equipos.sql
mysql -u root -p --default-character-set=utf8mb4 < ms-encuentros\script_encuentros.sql
```

### 4.2 Habilitar usuario para conexiones desde PC 2 y PC 3
En MySQL Workbench o CLI en **PC 1**, ejecute (reemplazando `<CLAVE_SEGURA>` por una clave acordada por el equipo):

```sql
CREATE USER IF NOT EXISTS 'liga_user'@'%' IDENTIFIED BY '<CLAVE_SEGURA>';
GRANT ALL PRIVILEGES ON bd_equipos.* TO 'liga_user'@'%';
GRANT ALL PRIVILEGES ON bd_encuentros.* TO 'liga_user'@'%';
FLUSH PRIVILEGES;

-- Verificar permisos y bases creadas
SHOW DATABASES LIKE 'bd_%';
SELECT User, Host FROM mysql.user WHERE User = 'liga_user';
```

### 4.3 Permitir escucha en todas las interfaces (`my.ini`)
En **PC 1**, verifique en `my.ini` (MySQL Server: `C:\ProgramData\MySQL\MySQL Server 8.0\my.ini` o XAMPP: `C:\xampp\mysql\bin\my.ini`) bajo `[mysqld]`:
```ini
bind-address=0.0.0.0
```
Si modificó `my.ini`, reinicie el servicio MySQL.

---

## 5. Configuración del Firewall de Windows

Ejecute PowerShell **como Administrador** en cada computadora según los puertos que expone:

### En PC 1 (MySQL, Eureka, API Gateway)
```powershell
New-NetFirewallRule -DisplayName "LigaFutbol-PC1-MySQL-3306" -Direction Inbound -Protocol TCP -LocalPort 3306 -Action Allow
New-NetFirewallRule -DisplayName "LigaFutbol-PC1-Eureka-8761" -Direction Inbound -Protocol TCP -LocalPort 8761 -Action Allow
New-NetFirewallRule -DisplayName "LigaFutbol-PC1-Gateway-8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow
```

### En PC 2 (`ms-equipos`, `ms-encuentros` #1)
```powershell
New-NetFirewallRule -DisplayName "LigaFutbol-PC2-Equipos-8082" -Direction Inbound -Protocol TCP -LocalPort 8082 -Action Allow
New-NetFirewallRule -DisplayName "LigaFutbol-PC2-Encuentros-8083" -Direction Inbound -Protocol TCP -LocalPort 8083 -Action Allow
```

### En PC 3 (`ms-encuentros` #2, `ms-estadisticas`)
```powershell
New-NetFirewallRule -DisplayName "LigaFutbol-PC3-Encuentros-8085" -Direction Inbound -Protocol TCP -LocalPort 8085 -Action Allow
New-NetFirewallRule -DisplayName "LigaFutbol-PC3-Estadisticas-8084" -Direction Inbound -Protocol TCP -LocalPort 8084 -Action Allow
```

---

## 6. Compilación Previa en Cada Computadora

Compile únicamente los proyectos que ejecutará cada equipo (requiere acceso a internet la primera vez para descargar dependencias Maven):

- **En PC 1:**
  ```cmd
  cd eureka-server && .\mvnw.cmd clean package -DskipTests && cd ..
  cd api-gateway   && .\mvnw.cmd clean package -DskipTests && cd ..
  ```
- **En PC 2:**
  ```cmd
  cd ms-equipos    && .\mvnw.cmd clean package -DskipTests && cd ..
  cd ms-encuentros && .\mvnw.cmd clean package -DskipTests && cd ..
  ```
- **En PC 3:**
  ```cmd
  cd ms-encuentros   && .\mvnw.cmd clean package -DskipTests && cd ..
  cd ms-estadisticas && .\mvnw.cmd clean package -DskipTests && cd ..
  ```

---

## 7. Orden Correcto de Arranque (CMD de Windows)

> **Importante:** En `cmd.exe`, **NO coloque comillas** ni espacios alrededor del signo `=` al usar `set`.  
> Espere a ver `Started ...Application` en cada servicio antes de pasar al siguiente paso.

### Paso 1 — PC 1: Iniciar Eureka Server (`8761`)
```cmd
cd eureka-server
set EUREKA_HOSTNAME=192.168.1.10
java -jar target\eureka-server-0.0.1-SNAPSHOT.jar
```
Verifique abriendo `http://192.168.1.10:8761` en el navegador.

### Paso 2 — PC 2: Iniciar `ms-equipos` (`8082`)
```cmd
cd ms-equipos
set EUREKA_HOST=192.168.1.10
set INSTANCE_IP=192.168.1.11
set MYSQL_HOST=192.168.1.10
set MYSQL_USER=liga_user
set MYSQL_PASSWORD=<CLAVE_SEGURA>
java -jar target\ms-equipos-0.0.1-SNAPSHOT.jar
```

### Paso 3 — PC 2 (otra terminal): Iniciar `ms-encuentros` Instancia 1 (`8083`)
```cmd
cd ms-encuentros
set SERVER_PORT=8083
set EUREKA_HOST=192.168.1.10
set INSTANCE_IP=192.168.1.11
set MYSQL_HOST=192.168.1.10
set MYSQL_USER=liga_user
set MYSQL_PASSWORD=<CLAVE_SEGURA>
java -jar target\ms-encuentros-0.0.1-SNAPSHOT.jar
```

### Paso 4 — PC 3: Iniciar `ms-encuentros` Instancia 2 (`8085`)
```cmd
cd ms-encuentros
set SERVER_PORT=8085
set EUREKA_HOST=192.168.1.10
set INSTANCE_IP=192.168.1.12
set MYSQL_HOST=192.168.1.10
set MYSQL_USER=liga_user
set MYSQL_PASSWORD=<CLAVE_SEGURA>
java -jar target\ms-encuentros-0.0.1-SNAPSHOT.jar
```

### Paso 5 — PC 3 (otra terminal): Iniciar `ms-estadisticas` (`8084`)
```cmd
cd ms-estadisticas
set SERVER_PORT=8084
set EUREKA_HOST=192.168.1.10
set INSTANCE_IP=192.168.1.12
java -jar target\ms-estadisticas-0.0.1-SNAPSHOT.jar
```

### Paso 6 — PC 1 (otra terminal): Iniciar `api-gateway` (`8080`)
```cmd
cd api-gateway
set SERVER_PORT=8080
set EUREKA_HOST=192.168.1.10
set INSTANCE_IP=192.168.1.10
java -jar target\api-gateway-0.0.1-SNAPSHOT.jar
```

*(Si prefiere usar PowerShell en lugar de CMD, reemplace cada `set VAR=valor` por `$env:VAR="valor"`).*

---

## 8. Verificación de Conectividad Entre las 3 PCs

Ejecute en **PowerShell** antes o durante las pruebas:

### Desde PC 2 y PC 3 hacia PC 1
```powershell
Test-NetConnection -ComputerName 192.168.1.10 -Port 3306
Test-NetConnection -ComputerName 192.168.1.10 -Port 8761
Test-NetConnection -ComputerName 192.168.1.10 -Port 8080
```
Todos deben responder `TcpTestSucceeded : True`.

### Desde PC 1 hacia PC 2 y PC 3
```powershell
Test-NetConnection -ComputerName 192.168.1.11 -Port 8082
Test-NetConnection -ComputerName 192.168.1.11 -Port 8083
Test-NetConnection -ComputerName 192.168.1.12 -Port 8085
Test-NetConnection -ComputerName 192.168.1.12 -Port 8084
```

### Verificación en Eureka Dashboard
Abra `http://192.168.1.10:8761` y compruebe en **Instances currently registered with Eureka**:
- `API-GATEWAY`: `UP (1)` → `API-GATEWAY:192.168.1.10:8080`
- `MS-EQUIPOS`: `UP (1)` → `MS-EQUIPOS:192.168.1.11:8082`
- `MS-ENCUENTROS`: `UP (2)` → `MS-ENCUENTROS:192.168.1.11:8083` y `MS-ENCUENTROS:192.168.1.12:8085`
- `MS-ESTADISTICAS`: `UP (1)` → `MS-ESTADISTICAS:192.168.1.12:8084`

---

## 9. Pruebas desde Postman y Navegador

1. Importe en Postman:
   - Colección: `postman/SistemaFutbol_Microservicios.postman_collection.json`
   - Entorno: `postman/SistemaFutbol_Entorno.postman_environment.json`
2. En el entorno de Postman actualice:
   - `gateway_url` = `http://192.168.1.10:8080`
   - `eureka_url` = `http://192.168.1.10:8761`
3. Ejecute en orden las carpetas de la colección:
   - **1. Eureka & Salud**
   - **2. CRUD Equipos (vía Gateway)**
   - **3. Encuentros & Comunicación Inter-Microservicio**
   - **4. Estadísticas & Exportación CSV**
   - **5. LoadBalancer & Failover** (enviar `GET /api/encuentros/recientes` repetidamente revisando `X-Instance-Port` y `X-Instance-Id`, luego detener PC 3 `8085` con `Ctrl + C`, esperar ~6 segundos y confirmar respuestas continuas desde PC 2 `8083`).
4. Abra el frontend web desde cualquier computadora de la red:
   - `http://192.168.1.10:8080`
