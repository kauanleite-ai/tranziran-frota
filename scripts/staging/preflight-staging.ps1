[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9]{8,40}$')]
    [string]$StagingProjectRef,

    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9]{8,40}$')]
    [string]$ProductionProjectRef,

    [string]$ExpectedBranch = 'staging',

    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9_.-]+$')]
    [string]$LocalDatabaseContainer,

    [switch]$ConfirmRemoteAction
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$failures = [System.Collections.Generic.List[string]]::new()

function Add-Failure {
    param([Parameter(Mandatory = $true)][string]$Message)
    $failures.Add($Message)
}

function Get-GitMatches {
    param([Parameter(Mandatory = $true)][string]$LiteralValue)

    $matches = @(& git grep -l -I -F -- $LiteralValue 2>$null)
    $exitCode = $LASTEXITCODE

    if ($exitCode -notin 0, 1) {
        throw 'Falha ao inspecionar referências versionadas com git grep.'
    }

    return $matches
}

function Get-GitRegexMatches {
    param([Parameter(Mandatory = $true)][string]$Pattern)

    $matches = @(& git grep -l -I -E -- $Pattern 2>$null)
    $exitCode = $LASTEXITCODE

    if ($exitCode -notin 0, 1) {
        throw 'Falha ao inspecionar possíveis secrets versionados com git grep.'
    }

    return $matches
}

$repositoryRoot = [System.IO.Path]::GetFullPath(
    (Join-Path $PSScriptRoot '..\..')
)

Push-Location $repositoryRoot

try {
    $branch = (& git branch --show-current).Trim()
    if ($LASTEXITCODE -ne 0) {
        throw 'Não foi possível identificar a branch Git atual.'
    }

    if ($branch -ne $ExpectedBranch) {
        Add-Failure "Branch atual '$branch'; esperado '$ExpectedBranch'."
    }

    $workingTree = @(& git status --porcelain)
    if ($LASTEXITCODE -ne 0) {
        throw 'Não foi possível verificar o working tree.'
    }

    $allowedWorkingTreeEntries = @(
        '?? AUDITORIA_COMPLETA_TRANZIRAN_FROTA.md'
    )

    $unexpectedWorkingTreeEntries = @(
        $workingTree | Where-Object {
            $_ -notin $allowedWorkingTreeEntries
        }
    )

    if ($unexpectedWorkingTreeEntries.Count -gt 0) {
        Add-Failure 'O working tree precisa estar limpo.'
    }

    if ($StagingProjectRef -eq $ProductionProjectRef) {
        Add-Failure 'Os project refs de staging e produção não podem ser iguais.'
    }

    $supabaseUrlValue = $env:NEXT_PUBLIC_SUPABASE_URL
    $supabaseUrl = $null

    if (
        [string]::IsNullOrWhiteSpace($supabaseUrlValue) -or
        -not [Uri]::TryCreate(
            $supabaseUrlValue,
            [UriKind]::Absolute,
            [ref]$supabaseUrl
        )
    ) {
        Add-Failure 'NEXT_PUBLIC_SUPABASE_URL não contém uma URL absoluta válida.'
    } elseif (
        $supabaseUrl.Scheme -ne 'https' -or
        $supabaseUrl.Host -ne "$StagingProjectRef.supabase.co"
    ) {
        Add-Failure 'NEXT_PUBLIC_SUPABASE_URL não corresponde ao project ref de staging.'
    }

    $appUrlValue = $env:NEXT_PUBLIC_APP_URL
    $appUrl = $null
    $knownProductionHost = 'tranziran-frota' + '.vercel.app'

    if (
        [string]::IsNullOrWhiteSpace($appUrlValue) -or
        -not [Uri]::TryCreate(
            $appUrlValue,
            [UriKind]::Absolute,
            [ref]$appUrl
        )
    ) {
        Add-Failure 'NEXT_PUBLIC_APP_URL não contém uma URL absoluta válida.'
    } elseif (
        $appUrl.Scheme -ne 'https' -or
        $appUrl.Host -eq $knownProductionHost
    ) {
        Add-Failure 'NEXT_PUBLIC_APP_URL deve usar HTTPS e não pode apontar para produção.'
    }

    if ($env:EMAIL_PROVIDER -ne 'sandbox') {
        Add-Failure 'EMAIL_PROVIDER deve ser exatamente sandbox em staging.'
    }

    $migrationsPath = Join-Path $repositoryRoot 'supabase\migrations'
    $migrationFiles = @(
        Get-ChildItem -LiteralPath $migrationsPath -File -Filter '*.sql' |
            Sort-Object Name
    )

    if ($migrationFiles.Count -ne 50) {
        Add-Failure "Foram encontradas $($migrationFiles.Count) migrations; esperado: 50."
    }

    foreach ($number in 1..50) {
        $prefix = '{0:D3}_' -f $number
        $matches = @(
            $migrationFiles | Where-Object { $_.Name.StartsWith($prefix) }
        )

        if ($matches.Count -ne 1) {
            Add-Failure "O prefixo $prefix deve aparecer exatamente uma vez."
        }
    }

    $criticalHashes = [ordered]@{
        '031_p55_checklist_continuo.sql' = '04C4B95B13640C8E2BBD1B115091E21DF39484905CD00651E7BE3C4C634C498B'
        '043_correcao_grants_aplicacao.sql' = 'FB1BAC58F7F726447E9EDBD14EBDBD710ACBE5AB8C8DD0105B820E6307E2557F'
        '044_correcao_min_uuid_status_operacional.sql' = '90E472F306519A417A697BBD32865C117F103F2A02D7F68AFD9058C6F534BF2D'
        '045_rollback_seguro_checklist.sql' = '2D3960AE69F0B38ECA8870C64510B9939362A172375E630E8F34939FA42A4181'
        '046_correcao_search_path_digest_custodia.sql' = 'CFBD1B37AF52E957142A6E40D151AAB7230FDD640522BFD12AB3D3B94B6DDCC9'
        '047_marco_km_checklist_continuo.sql' = 'D58F5EC9F9213147D6808CB6525335300389262E9539F051706FFB1959E79782'
        '048_checklist_offline_idempotencia.sql' = 'EE3B2A67B56EDC58D6658B3A8E44A24DD0FA4C64C060EB6C9955E67B4193BD53'
        '049_confirmacao_checklist_offline.sql' = 'A384582F117AD257A95E1772BD5C826D5855D459C364063205A46100B6CF0E94'
        '050_hardening_rpc_security_definer.sql' = '27E0BD4E4A8472D2BF7E4B06A45653C633793987C2724BD3DEDF2CAF7638DB16'
    }

    foreach ($entry in $criticalHashes.GetEnumerator()) {
        $migrationPath = Join-Path $migrationsPath $entry.Key

        if (-not (Test-Path -LiteralPath $migrationPath -PathType Leaf)) {
            Add-Failure "Migration crítica ausente: $($entry.Key)."
            continue
        }

        $actualHash = (
            Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256
        ).Hash

        if ($actualHash -ne $entry.Value) {
            Add-Failure "Hash divergente na migration $($entry.Key)."
        }
    }

    $projectRefPath = Join-Path $repositoryRoot 'supabase\.temp\project-ref'
    if (Test-Path -LiteralPath $projectRefPath -PathType Leaf) {
        $linkedProjectRef = (
            Get-Content -LiteralPath $projectRefPath -Raw
        ).Trim()

        if ($linkedProjectRef -ne $StagingProjectRef) {
            Add-Failure 'Existe project-ref local diferente do staging informado.'
        }
    }

    if (@(Get-GitMatches -LiteralValue $ProductionProjectRef).Count -gt 0) {
        Add-Failure 'O project ref de produção aparece em arquivo versionado.'
    }

    if (@(Get-GitMatches -LiteralValue $StagingProjectRef).Count -gt 0) {
        Add-Failure 'O project ref de staging aparece em arquivo versionado.'
    }

    if (@(Get-GitMatches -LiteralValue $knownProductionHost).Count -gt 0) {
        Add-Failure 'O host de produção aparece em arquivo versionado.'
    }

    $trackedFiles = @(& git ls-files)
    if ($LASTEXITCODE -ne 0) {
        throw 'Não foi possível listar os arquivos versionados.'
    }

    $trackedEnvironmentFiles = @(
        $trackedFiles | Where-Object {
            $normalized = $_ -replace '\\', '/'
            $leaf = Split-Path -Leaf $normalized
            $leaf -match '^\.env($|\.)' -and $leaf -notmatch '\.example$'
        }
    )

    if ($trackedEnvironmentFiles.Count -gt 0) {
        Add-Failure 'Existe arquivo de ambiente sensível versionado.'
    }

    $knownSecretPatterns = @(
        'sb_secret_[A-Za-z0-9_-]{20,}',
        'eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
    )

    foreach ($pattern in $knownSecretPatterns) {
        if (@(Get-GitRegexMatches -Pattern $pattern).Count -gt 0) {
            Add-Failure 'Foi encontrado um padrão de credencial sensível em arquivo versionado.'
            break
        }
    }

    $databaseAuditPath = Join-Path (
        Join-Path $repositoryRoot 'scripts\staging'
    ) 'audit-staging-readiness.sql'

    if (-not (Test-Path -LiteralPath $databaseAuditPath -PathType Leaf)) {
        Add-Failure 'Auditoria SQL de readiness não foi encontrada.'
    } else {
        $databaseAuditSql = Get-Content -LiteralPath $databaseAuditPath -Raw
        $databaseAuditOutput = @(
            $databaseAuditSql |
                & docker exec -i $LocalDatabaseContainer `
                    psql -X -U postgres -d postgres `
                    -v ON_ERROR_STOP=1 -P pager=off 2>&1
        )
        $databaseAuditExitCode = $LASTEXITCODE

        if ($databaseAuditExitCode -ne 0) {
            Add-Failure (
                'Auditoria SQL local de migrations/grants/RLS falhou: ' +
                ($databaseAuditOutput -join ' ')
            )
        }
    }

    if (-not $ConfirmRemoteAction) {
        Add-Failure 'Falta confirmação explícita: use -ConfirmRemoteAction somente após revisar os dados acima.'
    }

    if ($failures.Count -gt 0) {
        Write-Host 'PREFLIGHT STAGING: FAIL' -ForegroundColor Red
        foreach ($failure in $failures) {
            Write-Host "- $failure" -ForegroundColor Red
        }
        exit 1
    }

    Write-Host 'PREFLIGHT STAGING: PASS' -ForegroundColor Green
    Write-Host '- branch, working tree, URLs, refs, e-mail, secrets e migrations 001-050 validados'
    Write-Host '- catálogo local validado: zero SECURITY DEFINER para anon/PUBLIC e allowlist authenticated íntegra'
    Write-Host '- nenhuma ação remota foi executada'
} finally {
    Pop-Location
}
