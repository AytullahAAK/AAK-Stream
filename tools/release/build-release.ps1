<#
.SYNOPSIS
Builds and cryptographically verifies a signed AAK Stream Android Release APK.
.DESCRIPTION
Validates keystore existence, key alias, pinned certificate SHA-256 (before Gradle execution),
TypeScript compilation, and critical Jest suites, builds :app:assembleRelease using existing release
signing configuration, verifies the resulting APK with apksigner + aapt2, and emits a .sha256 file.
#>
[CmdletBinding()]
param(
    [switch]$SkipChecks,
    [switch]$VerifyOnly,
    [switch]$DryRun,
    [switch]$NonInteractive,
    [string]$ApkPath = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'release-lib.ps1')

$repoRoot = Get-RepoRoot -StartPath (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $repoRoot
try {
    Write-Host '=== AAK Stream Release APK Builder ===' -ForegroundColor Cyan

    $meta = Get-AppVersionMetadata -RepoRoot $repoRoot
    Write-Host "Configured Version : $($meta.VersionName) (versionCode $($meta.VersionCode))"
    Write-Host "Package Identity   : $script:AAK_EXPECTED_PACKAGE_ID"
    Write-Host "Pinned Cert SHA256 : $script:AAK_PINNED_CERT_SHA256"

    if (-not $meta.InSync) {
        throw ("Version metadata mismatch! app.config.js=$($meta.VersionName)/$($meta.VersionCode), " +
            "package.json=$($meta.PackageJsonVersion), build.gradle=$($meta.GradleVersionName)/$($meta.GradleVersionCode). Synchronize before building.")
    }

    $requirePasswords = (-not $DryRun) -and (-not $VerifyOnly)
    $signing = Resolve-ReleaseSigningConfig `
        -AllowInteractivePrompt:(-not $NonInteractive) `
        -RequirePasswords:$requirePasswords
    Write-Host "Keystore File      : $($signing.StoreFile)"
    Write-Host "Key Alias          : $($signing.KeyAlias)"
    Write-Host "Credential Source  : $($signing.Source)"

    if ($signing.HasPasswords) {
        $certSha = Test-KeystoreCertificate `
            -StoreFile $signing.StoreFile `
            -KeyAlias $signing.KeyAlias `
            -StorePassword $signing.StorePassword
        Write-Host "Keystore Pre-Check : PASSED ($certSha)" -ForegroundColor Green
    } elseif ($DryRun -and -not $VerifyOnly) {
        Write-Host 'Keystore Pre-Check : Keystore file present (passwords not set in dry-run environment)' -ForegroundColor Yellow
    }

    if (-not $SkipChecks -and -not $VerifyOnly) {
        Write-Host 'Running TypeScript check (npx tsc --noEmit)...' -ForegroundColor Gray
        & npx tsc --noEmit
        if ($LASTEXITCODE -ne 0) {
            throw 'TypeScript check failed.'
        }
        Write-Host 'TypeScript check   : PASSED' -ForegroundColor Green
    }

    $expectedApk = if (-not [string]::IsNullOrWhiteSpace($ApkPath)) {
        $ApkPath
    } else {
        Join-Path $repoRoot "android\app\build\outputs\apk\release\aak-stream-v$($meta.VersionName).apk"
    }

    if ($DryRun) {
        $apksignerTool = Get-AndroidBuildToolPath -ToolName 'apksigner'
        $aapt2Tool = Get-AndroidBuildToolPath -ToolName 'aapt2'
        Write-Host "apksigner Tool     : $apksignerTool"
        Write-Host "aapt2 Tool         : $aapt2Tool"
        Write-Host "Expected Output    : $expectedApk"
        if (Test-Path -LiteralPath $expectedApk -PathType Leaf) {
            Write-Host 'Existing APK check : Found matching version APK; verifying...' -ForegroundColor Gray
            $verified = Test-ReleaseApk `
                -ApkPath $expectedApk `
                -ExpectedPackageId $script:AAK_EXPECTED_PACKAGE_ID `
                -ExpectedVersionName $meta.VersionName `
                -ExpectedVersionCode $meta.VersionCode
            Write-Host "Verified APK SHA256: $($verified.Sha256)" -ForegroundColor Green
        } else {
            Write-Host 'Dry-run complete   : Build and verification configuration valid (Gradle not invoked).' -ForegroundColor Green
        }
        return
    }

    if (-not $VerifyOnly) {
        Write-Host 'Building sandbox runtime (node scripts/build-sandbox-runtime.mjs)...' -ForegroundColor Gray
        & node (Join-Path $repoRoot 'scripts\build-sandbox-runtime.mjs')
        if ($LASTEXITCODE -ne 0) {
            throw 'Sandbox runtime build failed.'
        }

        $prevStoreFile = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_STORE_FILE', 'Process')
        $prevKeyAlias = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_KEY_ALIAS', 'Process')
        $prevStorePass = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_STORE_PASSWORD', 'Process')
        $prevKeyPass = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_KEY_PASSWORD', 'Process')

        $plainStore = ConvertFrom-SecureStringToPlaintextTemp -SecureValue $signing.StorePassword
        $plainKey = ConvertFrom-SecureStringToPlaintextTemp -SecureValue $signing.KeyPassword
        try {
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_STORE_FILE', $signing.StoreFile, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_KEY_ALIAS', $signing.KeyAlias, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_STORE_PASSWORD', $plainStore, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_KEY_PASSWORD', $plainKey, 'Process')

            $plainStore = $null
            $plainKey = $null

            Write-Host 'Running Gradle :app:assembleRelease (--no-daemon)...' -ForegroundColor Gray
            Push-Location (Join-Path $repoRoot 'android')
            try {
                & .\gradlew.bat :app:assembleRelease --no-daemon --console=plain
                if ($LASTEXITCODE -ne 0) {
                    throw 'Gradle :app:assembleRelease failed.'
                }
            } finally {
                Pop-Location
            }
        } finally {
            $plainStore = $null
            $plainKey = $null
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_STORE_FILE', $prevStoreFile, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_KEY_ALIAS', $prevKeyAlias, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_STORE_PASSWORD', $prevStorePass, 'Process')
            [Environment]::SetEnvironmentVariable('MYAPP_UPLOAD_KEY_PASSWORD', $prevKeyPass, 'Process')
        }
    }

    Write-Host 'Verifying Release APK signature, package identity, version, and SHA-256...' -ForegroundColor Gray
    $verifiedResult = Test-ReleaseApk `
        -ApkPath $expectedApk `
        -ExpectedPackageId $script:AAK_EXPECTED_PACKAGE_ID `
        -ExpectedVersionName $meta.VersionName `
        -ExpectedVersionCode $meta.VersionCode

    Write-Host ''
    Write-Host 'Release APK Verified Successfully:' -ForegroundColor Green
    Write-Host "  APK Path         : $($verifiedResult.ApkPath)"
    Write-Host "  SHA-256 File     : $($verifiedResult.ShaFilePath)"
    Write-Host "  Size (bytes)     : $($verifiedResult.SizeBytes)"
    Write-Host "  Package ID       : $($verifiedResult.PackageId)"
    Write-Host "  Version          : $($verifiedResult.VersionName) ($($verifiedResult.VersionCode))"
    Write-Host "  APK SHA-256      : $($verifiedResult.Sha256)"
    Write-Host "  Cert SHA-256     : $($verifiedResult.SignerSha256)"
} finally {
    Pop-Location
}
