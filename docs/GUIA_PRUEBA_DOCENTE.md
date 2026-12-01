# Guía Rápida de Evaluación Docente — Sistema de Gestión de Liga de Fútbol

**Rama:** `rama_Germain` · **Stack:** Java 17 · Spring Boot 4 · Spring Cloud (Eureka + Gateway + LoadBalancer) · MySQL · Frontend SPA v12

---

## 1. Arquitectura y Puertos

```mermaid
flowchart LR
    U["Navegador / Postman"] -->|":8080"| GW["API Gateway (:8080)"]
    GW <-->|"Descubrimiento"| EU["Eureka (:8761)"]
    GW --> EQ["MS-EQUIPOS (:8082)"]
    GW -->|"Round-Robin"| EN1["MS-ENCUENTROS #1 (:8083)"]
    GW -->|"Round-Robin"| EN2["MS-ENCUENTROS #2 (:8085)"]
    GW --> ES["MS-ESTADISTICAS (:8084)"]
    EQ --> DB1[("bd_equipos")]
    EN1 --> DB2[("bd_encuentros")]
    EN2 --> DB2
```

---

## 2. Arranque Rápido en 1 PC

> **Requisitos (1.ª vez):** MySQL (`3306`) con `ms-equipos\sql\script_equipos.sql` y `ms-encuentros\sql\script_encuentros.sql` cargados, y `.\mvnw.cmd clean package` ejecutado.  
> Se usa `INSTANCE_IP=127.0.0.1` para que un cambio de Wi-Fi no afecte la comunicación interna.

**Opción A — Script automático (abre las 6 ventanas etiquetadas y pide la clave MySQL):**
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\iniciar-sistema.ps1
```

**Opción B — Manual en 6 terminales PowerShell** en la raíz del proyecto (reemplazar `<CLAVE_MYSQL>`):

| Orden | Servicio | Comando | Confirmación |
| :---: | :--- | :--- | :--- |
| **1** | **Eureka** (`8761`) | `java -jar eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar` | `Tomcat started on port 8761` |
| **2** | **MS-EQUIPOS** (`8082`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; java -jar ms-equipos\target\ms-equipos-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **3** | **MS-ENCUENTROS #1** (`8083`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **4** | **MS-ENCUENTROS #2** (`8085`) | `$env:INSTANCE_IP='127.0.0.1'; $env:MYSQL_PASSWORD='<CLAVE_MYSQL>'; $env:SERVER_PORT='8085'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `Tomcat started on port 8085` |
| **5** | **MS-ESTADISTICAS** (`8084`) | `$env:INSTANCE_IP='127.0.0.1'; java -jar ms-estadisticas\target\ms-estadisticas-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `registration status: 204` |
| **6** | **API Gateway** (`8080`) | `$env:INSTANCE_IP='127.0.0.1'; java -jar api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1` | `Tomcat started on port 8080` |

*(Despliegue distribuido en 3 PCs: ver [GUIA_DESPLIEGUE_3_PCS.md](GUIA_DESPLIEGUE_3_PCS.md)).*

---

## 3. Acceso en Navegador (Local y Red Wi-Fi)

- **PC principal:** http://localhost:8080/ (Sistema Web) · http://localhost:8761/ (Eureka)
- **Desde otra laptop (mismo Wi-Fi):**
  1. Abrir puertos en PowerShell Administrador (1 sola vez):
     ```powershell
     New-NetFirewallRule -DisplayName "SistemaFutbol 8080-8761" -Direction Inbound -Protocol TCP -LocalPort 8080,8761 -Action Allow
     ```
  2. Entrar con la IPv4 de `ipconfig`: `http://<IP-PC1>:8080/` y `http://<IP-PC1>:8761/`

---

## 4. Qué Probar (5 Verificaciones Clave)

| Prueba | Acción | Resultado esperado |
| :--- | :--- | :--- |
| **1. Registro y Gateway** | Abrir `:8761` y probar `/api/equipos`, `/api/encuentros`, `/api/encuentros/tabla-posiciones` vía `:8080`. | 4 servicios `UP` (5 instancias) y respuestas JSON desde el puerto único `8080`. |
| **2. Balanceo de carga** | `1..4 \| % { (iwr http://localhost:8080/api/encuentros -UseBasicParsing).Headers['X-Instance-Port'] }` | Alterna entre **`8083`** y **`8085`**. |
| **3. Tolerancia a fallos** | Detener `MS-ENCUENTROS` (`8085`), `Eureka` (`8761`) o `MS-ESTADISTICAS` (`8084`). | `8083` asume encuentros; la web sigue operando si cae Eureka (caché); si cae `8084` muestra aviso humano con **Reintentar** (`503`). |
| **4. Flujo UX/UI (`:8080`)** | Probar **Posiciones** (exportación CSV/Excel/PDF), **Encuentros** (filtros + modal en 3 secciones + validaciones), **Equipos** (Cuadrícula/Lista) y **Estadísticas** (Claro/Oscuro). | Recálculo inmediato de tabla, bloqueos de rival duplicado/negativos y diseño responsive. |
| **5. Tests Maven** | `.\mvnw.cmd test` | `BUILD SUCCESS` con BD H2 en memoria (sin requerir MySQL/Eureka). |

---

## 5. Imprevistos Rápidos

- **Puerto `8080` ocupado:** usar `$env:SERVER_PORT = '8081'` en el API Gateway.
- **Wi-Fi bloquea conexión entre PCs:** compartir Wi-Fi desde un celular y conectar las laptops ahí.
