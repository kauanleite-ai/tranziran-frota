param([switch]$Compilar)

$ErrorActionPreference = 'Stop'
$demoRaiz = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$demoVinculo = Join-Path (Split-Path $demoRaiz -Parent) '.env.upgrade-fluxo/bind-local.ps1'
if (!(Test-Path -LiteralPath $demoVinculo)) {
    throw 'O vínculo com o Supabase descartável da demonstração não foi encontrado.'
}

Set-Location -LiteralPath $demoRaiz
. $demoVinculo

if ($env:NEXT_PUBLIC_SUPABASE_URL -ne 'http://127.0.0.1:56321' -or $env:EMAIL_PROVIDER -ne 'sandbox') {
    throw 'Supabase de demonstração ou modo sandbox não confirmado.'
}

$env:NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:4329'
if ($Compilar -or !(Test-Path -LiteralPath '.next/BUILD_ID')) {
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

npm run start -- --hostname 127.0.0.1 --port 4329
exit $LASTEXITCODE
