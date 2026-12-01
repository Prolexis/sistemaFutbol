param(
    [string]$MysqlPassword,
    [int]$GatewayPort = 8080
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

$jars = @(
    'eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar',
    'ms-equipos\target\ms-equipos-0.0.1-SNAPSHOT.jar',
    'ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar',
    'ms-estadisticas\target\ms-estadisticas-0.0.1-SNAPSHOT.jar',
    'api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar'
)

foreach ($jar in $jars) {
    $full = Join-Path $root $jar
    if (-not (Test-Path $full)) {
        Write-Error "Falta el compilado $jar. Ejecuta primero: .\mvnw.cmd clean package"
    }
}

if (-not $MysqlPassword) {
    $sec = Read-Host "Ingresa la clave de MySQL (root)" -AsSecureString
    $MysqlPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    )
}

function Start-ServiceWindow {
    param([string]$Title, [string]$Cmd)
    $fullCmd = "`$Host.UI.RawUI.WindowTitle = '$Title'; Set-Location '$root'; $Cmd"
    Start-Process powershell -ArgumentList '-NoExit', '-Command', $fullCmd | Out-Null
}

Write-Host "Iniciando Eureka Server (8761)..." -ForegroundColor Cyan
Start-ServiceWindow -Title '1. EUREKA (:8761)' -Cmd "java -jar eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar"
Start-Sleep -Seconds 6

Write-Host "Iniciando microservicios..." -ForegroundColor Cyan
Start-ServiceWindow -Title '2. MS-EQUIPOS (:8082)' -Cmd "`$env:INSTANCE_IP='127.0.0.1'; `$env:MYSQL_PASSWORD='$MysqlPassword'; java -jar ms-equipos\target\ms-equipos-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1"
Start-ServiceWindow -Title '3. MS-ENCUENTROS #1 (:8083)' -Cmd "`$env:INSTANCE_IP='127.0.0.1'; `$env:MYSQL_PASSWORD='$MysqlPassword'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1"
Start-ServiceWindow -Title '4. MS-ENCUENTROS #2 (:8085)' -Cmd "`$env:INSTANCE_IP='127.0.0.1'; `$env:MYSQL_PASSWORD='$MysqlPassword'; `$env:SERVER_PORT='8085'; java -jar ms-encuentros\target\ms-encuentros-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1"
Start-ServiceWindow -Title '5. MS-ESTADISTICAS (:8084)' -Cmd "`$env:INSTANCE_IP='127.0.0.1'; java -jar ms-estadisticas\target\ms-estadisticas-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1"

Start-Sleep -Seconds 4
Write-Host "Iniciando API Gateway ($GatewayPort)..." -ForegroundColor Cyan
Start-ServiceWindow -Title "6. API-GATEWAY (:$GatewayPort)" -Cmd "`$env:INSTANCE_IP='127.0.0.1'; `$env:SERVER_PORT='$GatewayPort'; java -jar api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar --eureka.instance.ip-address=127.0.0.1"

Write-Host "`nListo. En ~15 segundos abre:" -ForegroundColor Green
Write-Host "  - Sistema Web : http://localhost:$GatewayPort/"
Write-Host "  - Eureka      : http://localhost:8761/"
