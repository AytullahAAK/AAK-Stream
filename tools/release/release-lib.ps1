# Shared PowerShell 5.1 library for AAK Stream release verification, building, and publishing.
# Safe by default: never prints secrets, never writes plaintext credentials, never pushes to upstream `origin`.

Set-StrictMode -Version Latest

$script:AAK_DEFAULT_REPO_OWNER = 'AytullahAAK'
$script:AAK_DEFAULT_REPO_NAME = 'AAK-Stream'
$script:AAK_DEFAULT_REMOTE = 'aak'
$script:AAK_DEFAULT_REMOTE_URL = 'https://github.com/AytullahAAK/AAK-Stream.git'
$script:AAK_UPSTREAM_REMOTE = 'origin'
$script:AAK_DEFAULT_BRANCH = 'aak-premium-redesign'
$script:AAK_EXPECTED_PACKAGE_ID = 'com.aak.stream'
$script:AAK_DEFAULT_KEYSTORE = 'C:\Users\User\.android\aak-stream-release.jks'
$script:AAK_DEFAULT_KEY_ALIAS = 'aak-stream-upload'
$script:AAK_PINNED_CERT_SHA256 = '8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c'

function Get-RepoRoot {
    param([string]$StartPath = (Get-Location).Path)
    Push-Location $StartPath
    try {
        $top = (& git rev-parse --show-toplevel 2>$null)
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($top)) {
            throw "Not inside a Git repository: $StartPath"
        }
        return (Resolve-Path $top.Trim()).Path
    } finally {
        Pop-Location
    }
}

function Get-DpapiCredentialPath {
    $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { Join-Path $env:USERPROFILE 'AppData\Local' }
    return Join-Path $baseDir 'AAK-Stream\release-signing.dpapi.json'
}

function ConvertFrom-SecureStringToPlaintextTemp {
    param([Parameter(Mandatory)][Security.SecureString]$SecureValue)
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureValue)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
        if ($bstr -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }
    }
}

function Write-Utf8NoBomFile {
    param(
        [Parameter(Mandatory)][string]$Path,
        [Parameter(Mandatory)][string]$Content
    )
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Save-DpapiSigningCredentials {
    param(
        [Parameter(Mandatory)][string]$StoreFile,
        [Parameter(Mandatory)][string]$KeyAlias,
        [Parameter(Mandatory)][Security.SecureString]$StorePassword,
        [Parameter(Mandatory)][Security.SecureString]$KeyPassword
    )
    Add-Type -AssemblyName System.Security | Out-Null
    $credPath = Get-DpapiCredentialPath
    $credDir = Split-Path -Parent $credPath
    if (-not (Test-Path $credDir)) {
        New-Item -ItemType Directory -Path $credDir -Force | Out-Null
    }

    $storeEnc = ConvertFrom-SecureString -SecureString $StorePassword
    $keyEnc = ConvertFrom-SecureString -SecureString $KeyPassword
    $payload = [ordered]@{
        version      = 1
        storeFile    = $StoreFile
        keyAlias     = $KeyAlias
        storePassEnc = $storeEnc
        keyPassEnc   = $keyEnc
        updatedAt    = (Get-Date).ToString('o')
    }
    $jsonPayload = $payload | ConvertTo-Json -Depth 4
    Write-Utf8NoBomFile -Path $credPath -Content $jsonPayload
    return $credPath
}

function Read-DpapiSigningCredentials {
    $credPath = Get-DpapiCredentialPath
    if (-not (Test-Path $credPath)) {
        return $null
    }
    $raw = Get-Content -Path $credPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $raw -or -not $raw.storePassEnc -or -not $raw.keyPassEnc) {
        return $null
    }
    try {
        $storeSec = ConvertTo-SecureString -String $raw.storePassEnc
        $keySec = ConvertTo-SecureString -String $raw.keyPassEnc
        return @{
            StoreFile     = [string]$raw.storeFile
            KeyAlias      = [string]$raw.keyAlias
            StorePassword = $storeSec
            KeyPassword   = $keySec
            Source        = "DPAPI ($credPath)"
        }
    } catch {
        return $null
    }
}

function Get-JavaToolPath {
    param([Parameter(Mandatory)][string]$ToolName)
    $exe = Get-Command $ToolName -ErrorAction SilentlyContinue
    if ($exe) { return $exe.Source }
    if ($env:JAVA_HOME) {
        $candidate = Join-Path $env:JAVA_HOME "bin\$ToolName.exe"
        if (Test-Path $candidate) { return $candidate }
        $candidatePlain = Join-Path $env:JAVA_HOME "bin\$ToolName"
        if (Test-Path $candidatePlain) { return $candidatePlain }
    }
    throw "Required JDK tool '$ToolName' not found on PATH or JAVA_HOME."
}

function Get-AndroidBuildToolPath {
    param([Parameter(Mandatory)][string]$ToolName)
    $cmd = Get-Command $ToolName -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $sdkRoot = $env:ANDROID_HOME
    if ([string]::IsNullOrWhiteSpace($sdkRoot)) { $sdkRoot = $env:ANDROID_SDK_ROOT }
    if ([string]::IsNullOrWhiteSpace($sdkRoot)) {
        $defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
        if (Test-Path $defaultSdk) { $sdkRoot = $defaultSdk }
    }
    if ([string]::IsNullOrWhiteSpace($sdkRoot) -or -not (Test-Path $sdkRoot)) {
        throw "ANDROID_HOME / Android SDK not found while locating '$ToolName'."
    }
    $btDir = Join-Path $sdkRoot 'build-tools'
    if (-not (Test-Path $btDir)) {
        throw "Android build-tools directory missing at $btDir"
    }
    $versions = Get-ChildItem -Path $btDir -Directory | Sort-Object {
        $parts = $_.Name -replace '[^0-9.]', '' -split '\.'
        [version](($parts + '0', '0', '0')[0..2] -join '.')
    } -Descending
    foreach ($verDir in $versions) {
        foreach ($ext in @('', '.bat', '.exe')) {
            $candidate = Join-Path $verDir.FullName ($ToolName + $ext)
            if (Test-Path $candidate) { return $candidate }
        }
    }
    throw "Android build tool '$ToolName' not found under $btDir"
}

function Resolve-ReleaseSigningConfig {
    param(
        [string]$StoreFile = $script:AAK_DEFAULT_KEYSTORE,
        [string]$KeyAlias = $script:AAK_DEFAULT_KEY_ALIAS,
        [switch]$AllowInteractivePrompt,
        [switch]$RequirePasswords
    )

    $envStoreFile = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_STORE_FILE')
    $envKeyAlias = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_KEY_ALIAS')
    $envStorePass = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_STORE_PASSWORD')
    $envKeyPass = [Environment]::GetEnvironmentVariable('MYAPP_UPLOAD_KEY_PASSWORD')

    $resolvedStore = if (-not [string]::IsNullOrWhiteSpace($envStoreFile)) { $envStoreFile.Trim() } else { $StoreFile }
    $resolvedAlias = if (-not [string]::IsNullOrWhiteSpace($envKeyAlias)) { $envKeyAlias.Trim() } else { $KeyAlias }

    if (-not (Test-Path -LiteralPath $resolvedStore -PathType Leaf)) {
        throw "Release keystore file not found at '$resolvedStore'. Refusing to proceed."
    }

    $source = 'Environment variables'
    $storeSec = $null
    $keySec = $null

    if (-not [string]::IsNullOrEmpty($envStorePass) -and -not [string]::IsNullOrEmpty($envKeyPass)) {
        $storeSec = ConvertTo-SecureString -String $envStorePass -AsPlainText -Force
        $keySec = ConvertTo-SecureString -String $envKeyPass -AsPlainText -Force
    } else {
        $dpapi = Read-DpapiSigningCredentials
        if ($dpapi -and ($dpapi.StoreFile -eq $resolvedStore) -and ($dpapi.KeyAlias -eq $resolvedAlias)) {
            $storeSec = $dpapi.StorePassword
            $keySec = $dpapi.KeyPassword
            $source = $dpapi.Source
        } elseif ($RequirePasswords) {
            if ($AllowInteractivePrompt -and [Environment]::UserInteractive) {
                Write-Host "Enter signing passwords for alias '$resolvedAlias' ($resolvedStore):" -ForegroundColor Cyan
                $storeSec = Read-Host -Prompt '  Keystore password (MYAPP_UPLOAD_STORE_PASSWORD)' -AsSecureString
                $same = Read-Host -Prompt '  Is key password identical to keystore password? [Y/n]'
                if ([string]::IsNullOrWhiteSpace($same) -or $same -match '^[Yy]') {
                    $keySec = $storeSec
                } else {
                    $keySec = Read-Host -Prompt '  Key password (MYAPP_UPLOAD_KEY_PASSWORD)' -AsSecureString
                }
                $source = 'Interactive masked prompt'
            } else {
                $credPath = Get-DpapiCredentialPath
                throw ("Missing release signing passwords (MYAPP_UPLOAD_STORE_PASSWORD / MYAPP_UPLOAD_KEY_PASSWORD). " +
                    "Set those environment variables in your shell OR run '.\tools\release\setup-signing-credentials.ps1' once to cache them securely via Windows DPAPI ($credPath).")
            }
        } else {
            $source = 'Skipped (verification/dry-run without passwords)'
        }
    }

    return @{
        StoreFile     = $resolvedStore
        KeyAlias      = $resolvedAlias
        StorePassword = $storeSec
        KeyPassword   = $keySec
        HasPasswords  = ($null -ne $storeSec -and $null -ne $keySec)
        Source        = $source
    }
}

function Test-KeystoreCertificate {
    param(
        [Parameter(Mandatory)][string]$StoreFile,
        [Parameter(Mandatory)][string]$KeyAlias,
        [Parameter(Mandatory)][Security.SecureString]$StorePassword,
        [string]$ExpectedSha256 = $script:AAK_PINNED_CERT_SHA256
    )

    $keytool = Get-JavaToolPath -ToolName 'keytool'
    $plainPass = ConvertFrom-SecureStringToPlaintextTemp -SecureValue $StorePassword
    $prevPassEnv = [Environment]::GetEnvironmentVariable('AAK_KEYTOOL_PASS', 'Process')
    [Environment]::SetEnvironmentVariable('AAK_KEYTOOL_PASS', $plainPass, 'Process')
    try {
        # Passing password via env: avoids exposing it in OS process command-line arguments.
        $output = & $keytool -list -v -keystore $StoreFile -alias $KeyAlias -storepass:env AAK_KEYTOOL_PASS 2>&1
        $exitCode = $LASTEXITCODE
    } finally {
        [Environment]::SetEnvironmentVariable('AAK_KEYTOOL_PASS', $prevPassEnv, 'Process')
        $plainPass = $null
    }

    $text = ($output | Out-String)
    if ($exitCode -ne 0) {
        if ($text -match 'password was incorrect|Keystore was tampered') {
            throw "Keystore password verification failed for '$StoreFile'."
        }
        if ($text -match 'Alias <.*> does not exist') {
            throw "Key alias '$KeyAlias' does not exist in keystore '$StoreFile'."
        }
        throw "keytool failed verifying '$StoreFile' ($KeyAlias)."
    }

    $shaMatch = [regex]::Match($text, 'SHA256:\s*([A-Fa-f0-9:]+)')
    if (-not $shaMatch.Success) {
        throw "Could not extract SHA-256 certificate fingerprint from keytool output."
    }
    $actualSha = ($shaMatch.Groups[1].Value -replace '[:\s-]', '').ToLowerInvariant()
    if ($actualSha -ne $ExpectedSha256.ToLowerInvariant()) {
        throw "Keystore certificate SHA-256 mismatch! Expected $ExpectedSha256, got $actualSha."
    }
    return $actualSha
}

function Get-AppVersionMetadata {
    param([Parameter(Mandatory)][string]$RepoRoot)

    $appConfigPath = Join-Path $RepoRoot 'app.config.js'
    $pkgPath = Join-Path $RepoRoot 'package.json'
    $gradlePath = Join-Path $RepoRoot 'android\app\build.gradle'
    $updateServicePath = Join-Path $RepoRoot 'src\lib\services\appUpdateService.ts'

    $appConfigRaw = Get-Content -Path $appConfigPath -Raw -Encoding UTF8
    $pkgJson = Get-Content -Path $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $gradleRaw = Get-Content -Path $gradlePath -Raw -Encoding UTF8

    $cfgVerMatch = [regex]::Match($appConfigRaw, '(?m)\?\s*`[0-9]+\.[0-9]+\.[0-9]+-nightly\.\$\{process\.env\.VEGA_NIGHTLY_DATE\}`\s*[\r\n\s]*:\s*\x27([^\x27]+)\x27')
    $cfgCodeMatch = [regex]::Match($appConfigRaw, "(?m)^\s*versionCode\s*:\s*(\d+)\s*,")
    $gradleVerMatch = [regex]::Match($gradleRaw, '(?m)^\s*versionName\s+"([^"]+)"')
    $gradleCodeMatch = [regex]::Match($gradleRaw, '(?m)^\s*versionCode\s+(\d+)\b')

    if (-not $cfgVerMatch.Success -or -not $cfgCodeMatch.Success) {
        throw "Could not parse version / versionCode from app.config.js"
    }
    if (-not $gradleVerMatch.Success -or -not $gradleCodeMatch.Success) {
        throw "Could not parse versionName / versionCode from android/app/build.gradle"
    }

    $cfgVersion = $cfgVerMatch.Groups[1].Value.Trim()
    $cfgCode = [int]$cfgCodeMatch.Groups[1].Value
    $pkgVersion = [string]$pkgJson.version
    $gradleVersion = $gradleVerMatch.Groups[1].Value.Trim()
    $gradleCode = [int]$gradleCodeMatch.Groups[1].Value

    $inSync = ($cfgVersion -eq $pkgVersion) -and ($cfgVersion -eq $gradleVersion) -and ($cfgCode -eq $gradleCode)

    return [ordered]@{
        VersionName        = $cfgVersion
        VersionCode        = $cfgCode
        PackageJsonVersion = $pkgVersion
        GradleVersionName  = $gradleVersion
        GradleVersionCode  = $gradleCode
        InSync             = $inSync
        AppConfigPath      = $appConfigPath
        PackageJsonPath    = $pkgPath
        BuildGradlePath    = $gradlePath
        UpdateServicePath  = $updateServicePath
    }
}

function Compare-SemverStrings {
    param([string]$Left, [string]$Right)
    $lClean = ($Left -replace '^v', '') -split '[-+]', 2
    $rClean = ($Right -replace '^v', '') -split '[-+]', 2
    $lParts = $lClean[0].Split('.') | ForEach-Object { [int]$_ }
    $rParts = $rClean[0].Split('.') | ForEach-Object { [int]$_ }
    for ($i = 0; $i -lt 3; $i++) {
        $diff = $lParts[$i] - $rParts[$i]
        if ($diff -ne 0) { return $diff }
    }
    return 0
}

function Resolve-NextVersionTarget {
    param(
        [hashtable]$CurrentMeta,
        [ValidateSet('none', 'patch', 'minor', 'major')][string]$Bump = 'none',
        [string]$TargetVersion = '',
        [int]$TargetVersionCode = 0
    )

    $baseName = $CurrentMeta.VersionName
    if ($baseName -notmatch '^(\d+)\.(\d+)\.(\d+)$') {
        throw "Current versionName '$baseName' is not strict X.Y.Z semver; specify -TargetVersion explicitly."
    }
    $maj = [int]$Matches[1]
    $min = [int]$Matches[2]
    $pat = [int]$Matches[3]

    if (-not [string]::IsNullOrWhiteSpace($TargetVersion)) {
        $nextName = ($TargetVersion.Trim() -replace '^v', '')
        if ($nextName -notmatch '^\d+\.\d+\.\d+$') {
            throw "TargetVersion '$TargetVersion' must follow X.Y.Z format."
        }
    } else {
        switch ($Bump) {
            'major' { $nextName = "$($maj + 1).0.0" }
            'minor' { $nextName = "$maj.$($min + 1).0" }
            'patch' { $nextName = "$maj.$min.$($pat + 1)" }
            'none'  { $nextName = $baseName }
        }
    }

    if ($TargetVersionCode -gt 0) {
        $nextCode = $TargetVersionCode
    } elseif ($Bump -ne 'none' -or ($nextName -ne $baseName)) {
        $nextCode = $CurrentMeta.VersionCode + 1
    } else {
        $nextCode = $CurrentMeta.VersionCode
    }

    if ($nextCode -lt $CurrentMeta.VersionCode) {
        throw "versionCode cannot decrease ($nextCode < $($CurrentMeta.VersionCode))."
    }

    return [ordered]@{
        VersionName = $nextName
        VersionCode = $nextCode
        TagName     = "v$nextName"
        Changed     = ($nextName -ne $CurrentMeta.VersionName) -or ($nextCode -ne $CurrentMeta.VersionCode) -or (-not $CurrentMeta.InSync)
    }
}

function Set-AppVersionMetadata {
    param(
        [Parameter(Mandatory)][string]$RepoRoot,
        [Parameter(Mandatory)][string]$VersionName,
        [Parameter(Mandatory)][int]$VersionCode
    )

    $meta = Get-AppVersionMetadata -RepoRoot $RepoRoot

    # 1. package.json
    $pkgRaw = Get-Content -Path $meta.PackageJsonPath -Raw -Encoding UTF8
    $pkgUpdated = [regex]::Replace($pkgRaw, '("version"\s*:\s*")[^"]+(")', "`${1}$VersionName`${2}", 1)
    Write-Utf8NoBomFile -Path $meta.PackageJsonPath -Content $pkgUpdated

    # 2. app.config.js (version, nightly template, android.versionCode)
    $cfgRaw = Get-Content -Path $meta.AppConfigPath -Raw -Encoding UTF8
    $cfgUpdated = [regex]::Replace(
        $cfgRaw,
        '(\?\s*`)\d+\.\d+\.\d+(-nightly\.\$\{process\.env\.VEGA_NIGHTLY_DATE\}`\s*[\r\n\s]*:\s*\x27)[^\x27]+(\x27)',
        "`${1}$VersionName`${2}$VersionName`${3}",
        1
    )
    $cfgUpdated = [regex]::Replace($cfgUpdated, '(?m)^(\s*versionCode\s*:\s*)\d+(\s*,)', "`${1}$VersionCode`${2}", 1)
    Write-Utf8NoBomFile -Path $meta.AppConfigPath -Content $cfgUpdated

    # 3. src/lib/services/appUpdateService.ts fallback constant (keep synced if present)
    if (Test-Path $meta.UpdateServicePath) {
        $updRaw = Get-Content -Path $meta.UpdateServicePath -Raw -Encoding UTF8
        $updUpdated = [regex]::Replace(
            $updRaw,
            "(Constants\.expoConfig\?\.version\s*\|\|\s*[\r\n\s]*')[^']+(')",
            "`${1}$VersionName`${2}",
            1
        )
        if ($updUpdated -ne $updRaw) {
            Write-Utf8NoBomFile -Path $meta.UpdateServicePath -Content $updUpdated
        }
    }

    # 4. android/app/build.gradle (gitignored local native project; updated directly without expo prebuild --clean)
    $gradleRaw = Get-Content -Path $meta.BuildGradlePath -Raw -Encoding UTF8
    $gradleUpdated = [regex]::Replace($gradleRaw, '(?m)^(\s*versionCode\s+)\d+\b', "`${1}$VersionCode", 1)
    $gradleUpdated = [regex]::Replace($gradleUpdated, '(?m)^(\s*versionName\s+")[^"]+(")', "`${1}$VersionName`${2}", 1)
    Write-Utf8NoBomFile -Path $meta.BuildGradlePath -Content $gradleUpdated
}

function Test-GitRepositorySafety {
    param(
        [Parameter(Mandatory)][string]$RepoRoot,
        [string]$ExpectedRemote = $script:AAK_DEFAULT_REMOTE,
        [string]$ExpectedRemoteUrl = $script:AAK_DEFAULT_REMOTE_URL,
        [string]$ExpectedBranch = $script:AAK_DEFAULT_BRANCH
    )

    Push-Location $RepoRoot
    try {
        $branch = (& git rev-parse --abbrev-ref HEAD).Trim()
        if ($LASTEXITCODE -ne 0) { throw "Failed to determine current Git branch." }
        if ($branch -ne $ExpectedBranch) {
            throw "Unsafe branch '$branch'. Expected '$ExpectedBranch'."
        }

        $aakUrl = (& git remote get-url $ExpectedRemote 2>$null)
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($aakUrl)) {
            throw "Git remote '$ExpectedRemote' is not configured."
        }
        $aakUrl = $aakUrl.Trim()
        if ($aakUrl -ne $ExpectedRemoteUrl) {
            throw "Remote '$ExpectedRemote' URL mismatch: got '$aakUrl', expected '$ExpectedRemoteUrl'."
        }

        $originUrl = (& git remote get-url $script:AAK_UPSTREAM_REMOTE 2>$null)
        if ($originUrl) { $originUrl = $originUrl.Trim() }

        # Scan git status for sensitive files or stray APKs/AABs before any commit/staging.
        $statusLines = @(& git status --porcelain=v1)
        if ($LASTEXITCODE -ne 0) { throw "git status failed." }

        $forbiddenPatterns = @(
            '(^|[\\/])\.env($|\.)',
            '\.(jks|keystore|pem|p12|key)$',
            '(^|[\\/])\.keys([\\/]|$)',
            'eas\.json$',
            'google-services\.json$',
            'GoogleService-Info\.plist$',
            '\.(apk|aab)$',
            '(signing-creds|credentials\.json|token\.txt)$'
        )
        $blockedFiles = @()
        foreach ($line in $statusLines) {
            if ([string]::IsNullOrWhiteSpace($line)) { continue }
            $filePath = $line.Substring(3).Trim()
            if ($filePath -match ' -> ') {
                $filePath = ($filePath -split ' -> ')[-1]
            }
            foreach ($pat in $forbiddenPatterns) {
                if ($filePath -match $pat) {
                    $blockedFiles += $filePath
                    break
                }
            }
        }
        if ($blockedFiles.Count -gt 0) {
            throw "Blocked sensitive or binary build files present in git status: $($blockedFiles -join ', ')"
        }

        return [ordered]@{
            RepoRoot    = $RepoRoot
            Branch      = $branch
            RemoteName  = $ExpectedRemote
            RemoteUrl   = $aakUrl
            UpstreamUrl = $originUrl
            DirtyCount  = $statusLines.Count
            StatusLines = $statusLines
        }
    } finally {
        Pop-Location
    }
}

function Test-ReleaseApk {
    param(
        [Parameter(Mandatory)][string]$ApkPath,
        [Parameter(Mandatory)][string]$ExpectedPackageId,
        [Parameter(Mandatory)][string]$ExpectedVersionName,
        [Parameter(Mandatory)][int]$ExpectedVersionCode,
        [string]$ExpectedCertSha256 = $script:AAK_PINNED_CERT_SHA256
    )

    if (-not (Test-Path -LiteralPath $ApkPath -PathType Leaf)) {
        throw "Release APK not found at '$ApkPath'."
    }
    $fileInfo = Get-Item -LiteralPath $ApkPath
    if ($fileInfo.Length -lt 5MB) {
        throw "Release APK '$ApkPath' looks unexpectedly small ($($fileInfo.Length) bytes)."
    }

    $apksigner = Get-AndroidBuildToolPath -ToolName 'apksigner'
    $aapt2 = Get-AndroidBuildToolPath -ToolName 'aapt2'

    $sigOut = & $apksigner verify --verbose --print-certs $ApkPath 2>&1
    $sigExit = $LASTEXITCODE
    $sigText = ($sigOut | Out-String)
    if ($sigExit -ne 0) {
        throw "apksigner signature verification failed for '$ApkPath':`n$sigText"
    }

    $certMatches = [regex]::Matches($sigText, 'Signer #?\d*.*?certificate SHA-256 digest:\s*([a-f0-9]{64})|V[1234] Signer:\s*certificate SHA-256 digest:\s*([a-f0-9]{64})|certificate SHA-256 digest:\s*([a-f0-9]{64})', [Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($certMatches.Count -eq 0) {
        throw "Could not extract signing certificate SHA-256 from apksigner output."
    }
    $signerSha = ''
    foreach ($m in $certMatches) {
        for ($g = 1; $g -lt $m.Groups.Count; $g++) {
            if ($m.Groups[$g].Success -and $m.Groups[$g].Value) {
                $signerSha = $m.Groups[$g].Value.ToLowerInvariant()
                break
            }
        }
        if ($signerSha) { break }
    }
    if ($signerSha -ne $ExpectedCertSha256.ToLowerInvariant()) {
        throw "APK certificate SHA-256 mismatch! Expected $ExpectedCertSha256, got $signerSha."
    }

    $badgingOut = & $aapt2 dump badging $ApkPath 2>&1
    $badgingExit = $LASTEXITCODE
    $badgingText = ($badgingOut | Out-String)
    if ($badgingExit -ne 0) {
        throw "aapt2 dump badging failed for '$ApkPath'."
    }
    if ($badgingText -match '(?m)^application-debuggable') {
        throw "Refusing APK '$ApkPath': APK is marked application-debuggable."
    }

    $pkgMatch = [regex]::Match($badgingText, "package:\s+name='([^']+)'\s+versionCode='(\d+)'\s+versionName='([^']+)'")
    if (-not $pkgMatch.Success) {
        throw "Could not parse package/versionCode/versionName from aapt2 dump badging."
    }
    $actualPkg = $pkgMatch.Groups[1].Value
    $actualCode = [int]$pkgMatch.Groups[2].Value
    $actualName = $pkgMatch.Groups[3].Value

    if ($actualPkg -ne $ExpectedPackageId) {
        throw "Package ID mismatch! Expected '$ExpectedPackageId', got '$actualPkg'."
    }
    if ($actualCode -ne $ExpectedVersionCode) {
        throw "APK versionCode mismatch! Expected $ExpectedVersionCode, got $actualCode."
    }
    if ($actualName -ne $ExpectedVersionName) {
        throw "APK versionName mismatch! Expected '$ExpectedVersionName', got '$actualName'."
    }

    $sha256 = (Get-FileHash -LiteralPath $ApkPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $apkName = $fileInfo.Name
    $shaFile = "$ApkPath.sha256"
    Set-Content -Path $shaFile -Value "$sha256  $apkName" -Encoding ASCII

    return [ordered]@{
        ApkPath       = $fileInfo.FullName
        ApkName       = $apkName
        ShaFilePath   = $shaFile
        SizeBytes     = $fileInfo.Length
        Sha256        = $sha256
        SignerSha256  = $signerSha
        PackageId     = $actualPkg
        VersionName   = $actualName
        VersionCode   = $actualCode
        Debuggable    = $false
        Verified      = $true
    }
}

function Get-GitHubAuthContext {
    param(
        [string]$Owner = $script:AAK_DEFAULT_REPO_OWNER,
        [string]$Repo = $script:AAK_DEFAULT_REPO_NAME
    )

    # 1. Prefer gh CLI only if installed AND authenticated
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    $ghAuthenticated = $false
    if ($ghCmd) {
        & $ghCmd.Source auth status --hostname github.com 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $ghAuthenticated = $true
        }
    }

    # 2. Resolve HTTPS token from Windows Git Credential Manager (`git credential fill`) or GH_TOKEN/GITHUB_TOKEN
    $token = ''
    $authSource = ''
    foreach ($envName in @('GH_TOKEN', 'GITHUB_TOKEN')) {
        $candidate = [Environment]::GetEnvironmentVariable($envName)
        if (-not [string]::IsNullOrWhiteSpace($candidate)) {
            $token = $candidate.Trim()
            $authSource = "env:$envName"
            break
        }
    }

    $gcmUser = ''
    if ([string]::IsNullOrWhiteSpace($token)) {
        $credInput = "protocol=https`nhost=github.com`n"
        $credLines = @($credInput | & git credential fill 2>$null)
        if ($LASTEXITCODE -eq 0) {
            foreach ($line in $credLines) {
                if ($line -match '^username=(.+)$') { $gcmUser = $Matches[1].Trim() }
                if ($line -match '^password=(.+)$') { $token = $Matches[1].Trim() }
            }
            if (-not [string]::IsNullOrWhiteSpace($token)) {
                $authSource = "Git Credential Manager ($gcmUser)"
            }
        }
    }

    if ([string]::IsNullOrWhiteSpace($token) -and -not $ghAuthenticated) {
        return [ordered]@{
            Authenticated = $false
            HasGhCli      = ($null -ne $ghCmd)
            GhAuth        = $false
            AuthSource    = 'None'
            Error         = "GitHub credentials not available. Run 'gh auth login -h github.com -w' or authenticate Git Credential Manager for https://github.com."
        }
    }

    if (-not [string]::IsNullOrWhiteSpace($token)) {
        $headers = @{
            Authorization          = "Bearer $token"
            Accept                 = 'application/vnd.github+json'
            'X-GitHub-Api-Version' = '2022-11-28'
            'User-Agent'           = 'AAK-Stream-Release-Tool'
        }
        $repoResp = Invoke-RestMethod -Uri "https://api.github.com/repos/$Owner/$Repo" -Headers $headers -Method Get
        if (-not $repoResp.permissions.push) {
            throw "Authenticated GitHub account does not have push/release permission on $Owner/$Repo."
        }
        return [ordered]@{
            Authenticated = $true
            HasGhCli      = ($null -ne $ghCmd)
            GhAuth        = $ghAuthenticated
            AuthSource    = $authSource
            Username      = $gcmUser
            Token         = $token
            Headers       = $headers
            Owner         = $Owner
            Repo          = $Repo
            Admin         = [bool]$repoResp.permissions.admin
            Push          = [bool]$repoResp.permissions.push
        }
    }

    # gh CLI authenticated without explicit token env
    $ghToken = (& $ghCmd.Source auth token 2>$null).Trim()
    $headers = @{
        Authorization          = "Bearer $ghToken"
        Accept                 = 'application/vnd.github+json'
        'X-GitHub-Api-Version' = '2022-11-28'
        'User-Agent'           = 'AAK-Stream-Release-Tool'
    }
    $repoResp = Invoke-RestMethod -Uri "https://api.github.com/repos/$Owner/$Repo" -Headers $headers -Method Get
    return [ordered]@{
        Authenticated = $true
        HasGhCli      = $true
        GhAuth        = $true
        AuthSource    = 'gh CLI'
        Username      = ''
        Token         = $ghToken
        Headers       = $headers
        Owner         = $Owner
        Repo          = $Repo
        Admin         = [bool]$repoResp.permissions.admin
        Push          = [bool]$repoResp.permissions.push
    }
}

function Get-ExistingReleasesSummary {
    param([Parameter(Mandatory)][hashtable]$GitHubAuth)
    $uri = "https://api.github.com/repos/$($GitHubAuth.Owner)/$($GitHubAuth.Repo)/releases?per_page=30"
    $releases = @(Invoke-RestMethod -Uri $uri -Headers $GitHubAuth.Headers -Method Get)
    $codes = @()
    foreach ($rel in $releases) {
        if ($rel.body -match '(?i)(?:version\s*code|versionCode|build\s*code)\s*[:=#]\s*`?(\d{1,9})`?') {
            $codes += [int]$Matches[1]
        }
    }
    return [ordered]@{
        Releases         = $releases
        Tags             = @($releases | ForEach-Object { $_.tag_name })
        MaxVersionCode   = if ($codes.Count -gt 0) { ($codes | Measure-Object -Maximum).Maximum } else { 0 }
        LatestReleaseTag = if ($releases.Count -gt 0) { $releases[0].tag_name } else { '' }
    }
}

function New-AakReleaseNotes {
    param(
        [Parameter(Mandatory)][string]$VersionName,
        [Parameter(Mandatory)][int]$VersionCode,
        [Parameter(Mandatory)][string]$ApkName,
        [Parameter(Mandatory)][string]$ApkSha256,
        [string]$CustomNotes = '',
        [string[]]$Commits = @(),
        [switch]$Mandatory,
        [string]$MinVersion = '',
        [int]$MinVersionCode = 0
    )

    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.Add("# AAK Stream v$VersionName")
    $lines.Add('')

    if (-not [string]::IsNullOrWhiteSpace($CustomNotes)) {
        $lines.Add($CustomNotes.Trim())
        $lines.Add('')
    }

    if ($Commits.Count -gt 0) {
        $lines.Add('### Changes')
        foreach ($c in $Commits) {
            $lines.Add("- $c")
        }
        $lines.Add('')
    }

    $lines.Add('### Android Build Information')
    $lines.Add('- App: AAK Stream')
    $lines.Add("- Package: $($script:AAK_EXPECTED_PACKAGE_ID)")
    $lines.Add("- Version: $VersionName")
    $lines.Add("- Version Code: $VersionCode")
    $lines.Add("- APK Asset: $ApkName")
    $lines.Add("- SHA-256: $ApkSha256")
    $lines.Add('')

    # Emit mandatory update directives ONLY when explicitly requested.
    if ($Mandatory -or -not [string]::IsNullOrWhiteSpace($MinVersion) -or $MinVersionCode -gt 0) {
        $policyObj = [ordered]@{}
        if ($Mandatory) { $policyObj['mandatory'] = $true }
        if (-not [string]::IsNullOrWhiteSpace($MinVersion)) { $policyObj['minVersion'] = ($MinVersion -replace '^v', '') }
        if ($MinVersionCode -gt 0) { $policyObj['minVersionCode'] = $MinVersionCode }
        $policyJson = $policyObj | ConvertTo-Json -Compress
        $lines.Add("<!-- aak-policy: $policyJson -->")
        $lines.Add('')
    }

    $lines.Add('### Verification')
    $lines.Add("- Verify downloaded APK integrity against ``$ApkName.sha256``.")
    return ($lines -join "`n")
}
