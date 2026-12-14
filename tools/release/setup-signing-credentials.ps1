<#
.SYNOPSIS
Securely caches AAK Stream release signing credentials using Windows user-scoped DPAPI encryption.
.DESCRIPTION
Run once interactively in a local PowerShell terminal. Prompts with masked input, validates the password
against C:\Users\User\.android\aak-stream-release.jks (alias aak-stream-upload) and pinned SHA-256
certificate fingerprint via keytool, and stores DPAPI-encrypted bytes under %LOCALAPPDATA%\AAK-Stream\.
Never writes plaintext passwords to disk or inside the project repository.
#>
[CmdletBinding()]
param(
    [string]$StoreFile = 'C:\Users\User\.android\aak-stream-release.jks',
    [string]$KeyAlias = 'aak-stream-upload',
    [switch]$Clear
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'release-lib.ps1')

$credPath = Get-DpapiCredentialPath
if ($Clear) {
    if (Test-Path -LiteralPath $credPath) {
        Remove-Item -LiteralPath $credPath -Force
        Write-Host "Removed cached DPAPI signing credentials at $credPath" -ForegroundColor Yellow
    } else {
        Write-Host "No cached DPAPI signing credentials found at $credPath"
    }
    exit 0
}

if (-not [Environment]::UserInteractive) {
    throw "setup-signing-credentials.ps1 requires an interactive terminal for masked password input."
}
if (-not (Test-Path -LiteralPath $StoreFile -PathType Leaf)) {
    throw "Keystore not found at '$StoreFile'."
}

Write-Host "AAK Stream Release Signing Credential Setup" -ForegroundColor Cyan
Write-Host "  Keystore : $StoreFile"
Write-Host "  Alias    : $KeyAlias"
Write-Host "  Expected : $script:AAK_PINNED_CERT_SHA256"
Write-Host ''

$storePass = Read-Host -Prompt 'Enter Keystore Password (input masked)' -AsSecureString
$same = Read-Host -Prompt 'Is the Key Password identical to the Keystore Password? [Y/n]'
if ([string]::IsNullOrWhiteSpace($same) -or $same -match '^[Yy]') {
    $keyPass = $storePass
} else {
    $keyPass = Read-Host -Prompt 'Enter Key Password (input masked)' -AsSecureString
}

Write-Host 'Verifying keystore password, alias, and certificate fingerprint...' -ForegroundColor Gray
$verifiedSha = Test-KeystoreCertificate -StoreFile $StoreFile -KeyAlias $KeyAlias -StorePassword $storePass
$savedPath = Save-DpapiSigningCredentials -StoreFile $StoreFile -KeyAlias $KeyAlias -StorePassword $storePass -KeyPassword $keyPass

Write-Host "Verified certificate SHA-256: $verifiedSha" -ForegroundColor Green
Write-Host "Saved Windows DPAPI encrypted credentials to: $savedPath" -ForegroundColor Green
