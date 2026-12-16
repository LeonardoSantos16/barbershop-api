# Sobe o emulador da AWS em um container (imagem aws-emulator, ver dockerfile).
# Uso: ./infra/emulator-up.ps1

$ErrorActionPreference = 'Stop'

$port = if ($env:EMULATOR_PORT) { $env:EMULATOR_PORT } else { '9297' }
$listenerRange = '9298-9317'
$container = 'aws-emulator'
$hostDir = Join-Path $HOME '.aws/emulator'

if (docker ps -q --filter "name=^$container$") {
    Write-Output "Emulador já está rodando ($container)"
    exit 0
}

New-Item -ItemType Directory -Force $hostDir | Out-Null

docker run -d --rm --name $container `
    -p "${port}:${port}" `
    -p "${listenerRange}:${listenerRange}" `
    -e "EMULATOR_LISTENER_PORT_RANGE=$listenerRange" `
    -e EMULATOR_TELEMETRY=off `
    -v "${hostDir}:/home/emulator/.aws/emulator" `
    aws-emulator -p $port | Out-Null
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$ca = Join-Path $hostDir "$port/ca.pem"
for ($i = 0; $i -lt 30; $i++) {
    if (Test-Path $ca) {
        curl.exe -sf --cacert $ca "https://127.0.0.1:$port/__admin/health" | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Output "Emulador no ar em https://127.0.0.1:$port"
            exit 0
        }
    }
    Start-Sleep -Seconds 1
}

Write-Error "Emulador não respondeu em 30s; veja: docker logs $container"
exit 1
