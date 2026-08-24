param(
    [string]$SandboxPath = 'C:\Users\kauan.leite\Downloads\tranziran-frota-p56-dbtest',
    [switch]$CheckOnly,
    [switch]$Build,
    [switch]$Production
)

$ErrorActionPreference = 'Stop'

$projectRefPath = Join-Path $SandboxPath 'supabase\.temp\project-ref'
$configPath = Join-Path $SandboxPath 'supabase\config.toml'

if (Test-Path -LiteralPath $projectRefPath) {
    throw 'Abortado: o sandbox contém project-ref remoto.'
}

if (-not (Test-Path -LiteralPath $configPath)) {
    throw 'Abortado: config.toml do sandbox não encontrado.'
}

$config = Get-Content -LiteralPath $configPath -Raw
if ($config -notmatch 'project_id\s*=\s*"tranziran-frota-p56-dbtest"') {
    throw 'Abortado: project_id local inesperado.'
}

$previousErrorPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$statusLines = & npx --yes supabase status -o env --workdir $SandboxPath 2>&1
$statusExitCode = $LASTEXITCODE
$ErrorActionPreference = $previousErrorPreference

if ($statusExitCode -ne 0) {
    throw 'Abortado: a stack Supabase local não está saudável.'
}

function Read-LocalValue([string]$Name) {
    $line = $statusLines | Where-Object { $_ -match "^$Name=" } | Select-Object -First 1
    if (-not $line) {
        throw "Variável $Name ausente no status local."
    }

    return (($line -replace "^$Name=", '') -replace '^"|"$', '')
}

$localApiUrl = Read-LocalValue 'API_URL'
$localAnonKey = Read-LocalValue 'ANON_KEY'

$uri = [Uri]$localApiUrl
if ($uri.Host -notin @('127.0.0.1', 'localhost')) {
    throw 'Abortado: a URL do Supabase não é local.'
}

$env:NEXT_PUBLIC_SUPABASE_URL = $localApiUrl
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $localAnonKey
$env:NEXT_PUBLIC_APP_URL = 'http://localhost:3000'
$env:EMAIL_PROVIDER = 'sandbox'

Write-Output 'Supabase local confirmado. Nenhum vínculo remoto será usado.'
if ($CheckOnly) {
    Write-Output "API local: $localApiUrl"
    return
}

if ($Build) {
    & npm run build
    return
}

if ($Production) {
    & npm run start
    return
}

& npm run dev
