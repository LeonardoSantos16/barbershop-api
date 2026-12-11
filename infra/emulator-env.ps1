# Aponta AWS CLI, SDK e Terraform para o emulador da AWS (ADR 0002).
# Uso: . ./infra/emulator-env.ps1

$port = if ($env:EMULATOR_PORT) { $env:EMULATOR_PORT } else { '9297' }
$dir = Join-Path $HOME ".aws/emulator/$port"

$env:AWS_ENDPOINT_URL = "https://127.0.0.1:$port"
$env:AWS_CA_BUNDLE = Join-Path $dir 'ca.pem'
$env:NODE_EXTRA_CA_CERTS = Join-Path $dir 'ca.pem'
$env:AWS_SHARED_CREDENTIALS_FILE = Join-Path $dir 'emulator_credentials'
$env:AWS_REGION = 'us-east-1'
$env:AWS_PROFILE = 'default'
Remove-Item Env:AWS_ACCESS_KEY_ID, Env:AWS_SECRET_ACCESS_KEY, Env:AWS_SESSION_TOKEN -ErrorAction SilentlyContinue

Write-Output "AWS -> emulador em $env:AWS_ENDPOINT_URL"
