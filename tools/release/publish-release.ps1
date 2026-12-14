<#
.SYNOPSIS
End-to-end automated Git push + GitHub Release APK workflow for AAK Stream.
.DESCRIPTION
Executes the complete verified release pipeline:
1. Validates repo root, branch (`aak-premium-redesign`), `aak` remote URL, and clean secret checks.
2. Fetches `aak` remote, confirms branch is not behind, validates GitHub auth (`AytullahAAK/AAK-Stream`).
3. Resolves monotonic versionName/versionCode and verifies no duplicate tag/release/versionCode exists.
4. Runs `npx tsc --noEmit` and core verification Jest suites.
5. Pre-checks release keystore, alias, and pinned SHA-256 certificate (`8a151665...`).
6. In -DryRun mode: stops safely with full readiness summary without mutating files, Git, or GitHub.
7. Otherwise: applies version bump, builds + verifies Release APK + SHA-256, commits approved changes,
   creates annotated tag `v<version>`, pushes commit + tag ONLY to `aak` (never `origin`), creates a draft
   GitHub Release, uploads `.apk` + `.apk.sha256`, publishes, and verifies live accessibility.
#>
[CmdletBinding()]
param(
    [ValidateSet('none', 'patch', 'minor', 'major')][string]$Bump = 'patch',
    [string]$Version = '',
    [int]$VersionCode = 0,
    [string]$CommitMessage = '',
    [string]$ReleaseNotes = '',
    [string]$NotesFile = '',
    [switch]$Prerelease,
    [switch]$Mandatory,
    [string]$MinVersion = '',
    [int]$MinVersionCode = 0,
    [switch]$SkipTests,
    [switch]$SkipCommit,
    [switch]$DryRun,
    [switch]$NonInteractive
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'release-lib.ps1')

$repoRoot = Get-RepoRoot -StartPath (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $repoRoot
try {
    Write-Host '=============================================' -ForegroundColor Cyan
    Write-Host '  AAK Stream Automated Release Orchestrator  ' -ForegroundColor Cyan
    Write-Host '=============================================' -ForegroundColor Cyan

    # 1. Git safety audit
    $gitSafety = Test-GitRepositorySafety -RepoRoot $repoRoot
    Write-Host "Repo Root          : $($gitSafety.RepoRoot)"
    Write-Host "Branch             : $($gitSafety.Branch)"
    Write-Host "Target Remote      : $($gitSafety.RemoteName) -> $($gitSafety.RemoteUrl)"
    Write-Host "Upstream Remote    : $($gitSafety.UpstreamUrl) (protected: never pushed)"
    Write-Host "Working Tree Items : $($gitSafety.DirtyCount)"

    # 2. Fetch `aak` branch & ensure local branch is not behind remote (avoid --tags so upstream Vega tags aren't clobbered; check remote tags via ls-remote)
    Write-Host "Fetching branch $($script:AAK_DEFAULT_BRANCH) from $($script:AAK_DEFAULT_REMOTE) remote..." -ForegroundColor Gray
    & git fetch $script:AAK_DEFAULT_REMOTE $script:AAK_DEFAULT_BRANCH --prune
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to fetch '$($script:AAK_DEFAULT_BRANCH)' from remote '$($script:AAK_DEFAULT_REMOTE)'."
    }

    $countsRaw = (& git rev-list --left-right --count "HEAD...$($script:AAK_DEFAULT_REMOTE)/$($script:AAK_DEFAULT_BRANCH)").Trim()
    if ($LASTEXITCODE -ne 0 -or $countsRaw -notmatch '^(\d+)\s+(\d+)$') {
        throw "Could not compare HEAD with $($script:AAK_DEFAULT_REMOTE)/$($script:AAK_DEFAULT_BRANCH)."
    }
    $aheadCount = [int]$Matches[1]
    $behindCount = [int]$Matches[2]
    Write-Host "Remote Sync        : ahead=$aheadCount, behind=$behindCount"
    if ($behindCount -gt 0) {
        throw "Local branch is behind $($script:AAK_DEFAULT_REMOTE)/$($script:AAK_DEFAULT_BRANCH) by $behindCount commit(s). Reconcile before releasing."
    }

    # 3. GitHub Authentication & Existing Releases audit
    $ghAuth = Get-GitHubAuthContext
    if (-not $ghAuth.Authenticated) {
        throw $ghAuth.Error
    }
    Write-Host "GitHub Auth        : OK via $($ghAuth.AuthSource) (admin=$($ghAuth.Admin), push=$($ghAuth.Push))" -ForegroundColor Green

    $existing = Get-ExistingReleasesSummary -GitHubAuth $ghAuth
    Write-Host "Latest Published   : $($existing.LatestReleaseTag) (max versionCode=$($existing.MaxVersionCode))"

    # 4. Version resolution & uniqueness enforcement
    $currentMeta = Get-AppVersionMetadata -RepoRoot $repoRoot
    if (-not $currentMeta.InSync) {
        throw ("Version metadata out of sync: app.config.js=$($currentMeta.VersionName)/$($currentMeta.VersionCode), " +
            "package.json=$($currentMeta.PackageJsonVersion), build.gradle=$($currentMeta.GradleVersionName)/$($currentMeta.GradleVersionCode).")
    }

    $target = Resolve-NextVersionTarget `
        -CurrentMeta $currentMeta `
        -Bump $Bump `
        -TargetVersion $Version `
        -TargetVersionCode $VersionCode

    $localTagExists = -not [string]::IsNullOrWhiteSpace((& git tag -l $target.TagName))
    $remoteTagExists = -not [string]::IsNullOrWhiteSpace((& git ls-remote --tags $script:AAK_DEFAULT_REMOTE "refs/tags/$($target.TagName)"))
    $releaseTagExists = $existing.Tags -contains $target.TagName

    Write-Host "Current Version    : $($currentMeta.VersionName) (versionCode $($currentMeta.VersionCode))"
    Write-Host "Target Release     : $($target.TagName) (versionCode $($target.VersionCode), bumpNeeded=$($target.Changed))"

    if ($localTagExists -or $remoteTagExists -or $releaseTagExists) {
        throw ("Tag '$($target.TagName)' already exists (local=$localTagExists, remoteAak=$remoteTagExists, githubRelease=$releaseTagExists). " +
            "Use -Bump patch|minor|major or pass a newer -Version / -VersionCode.")
    }
    if ($target.VersionCode -le $existing.MaxVersionCode) {
        throw "Target versionCode ($($target.VersionCode)) must exceed already-published max versionCode ($($existing.MaxVersionCode))."
    }

    # 5. TypeScript & Jest Verification Gate
    if (-not $SkipTests) {
        Write-Host 'Running TypeScript verification (npx tsc --noEmit)...' -ForegroundColor Gray
        & npx tsc --noEmit
        if ($LASTEXITCODE -ne 0) {
            throw 'TypeScript check failed.'
        }
        Write-Host 'TypeScript Check   : PASSED' -ForegroundColor Green

        $coreSuites = @(
            '__tests__/brandingCleanup.test.ts',
            '__tests__/releaseWorkflow.test.ts',
            '__tests__/appUpdateService.test.ts',
            '__tests__/appUpdateExperience.test.tsx',
            '__tests__/apkVerification.test.ts',
            '__tests__/mandatoryUpdateEnforcement.test.ts',
            '__tests__/mandatoryUpdateScreen.test.tsx',
            '__tests__/accountStore.test.ts',
            '__tests__/deviceActivation.test.ts',
            '__tests__/backup.test.ts',
            '__tests__/downloadLocation.test.ts',
            '__tests__/mobileManifestStorage.test.ts',
            '__tests__/vegaCastPairing.test.ts'
        )
        Write-Host "Running $($coreSuites.Count) release verification Jest suites..." -ForegroundColor Gray
        & npx jest @coreSuites --no-cache
        if ($LASTEXITCODE -ne 0) {
            throw 'Core release Jest suites failed.'
        }
        Write-Host 'Core Jest Suites   : PASSED' -ForegroundColor Green
    }

    # 6. Pre-flight signing check
    $signing = Resolve-ReleaseSigningConfig `
        -AllowInteractivePrompt:(-not $NonInteractive) `
        -RequirePasswords:(-not $DryRun)
    Write-Host "Keystore File      : $($signing.StoreFile) ($($signing.Source))"
    if ($signing.HasPasswords) {
        $certSha = Test-KeystoreCertificate `
            -StoreFile $signing.StoreFile `
            -KeyAlias $signing.KeyAlias `
            -StorePassword $signing.StorePassword
        Write-Host "Signing Key Check  : PASSED ($certSha)" -ForegroundColor Green
    } else {
        Write-Host 'Signing Key Check  : Keystore file present (passwords not loaded in dry-run)' -ForegroundColor Yellow
    }

    # 7. Prepare changelog preview
    $customBody = $ReleaseNotes
    if (-not [string]::IsNullOrWhiteSpace($NotesFile)) {
        if (-not (Test-Path -LiteralPath $NotesFile -PathType Leaf)) {
            throw "Release notes file not found: $NotesFile"
        }
        $customBody = (Get-Content -Path $NotesFile -Raw -Encoding UTF8).Trim()
    }
    $remoteTagCommit = ''
    if ($existing.LatestReleaseTag) {
        $refLines = @(& git ls-remote --tags $script:AAK_DEFAULT_REMOTE "refs/tags/$($existing.LatestReleaseTag)" "refs/tags/$($existing.LatestReleaseTag)^{}" 2>$null)
        foreach ($rline in $refLines) {
            if ($rline -match '^([0-9a-f]{40})\s+refs/tags/.+\^\{\}$') {
                $remoteTagCommit = $Matches[1]
                break
            }
        }
        if (-not $remoteTagCommit) {
            foreach ($rline in $refLines) {
                if ($rline -match '^([0-9a-f]{40})\s+refs/tags/') {
                    $remoteTagCommit = $Matches[1]
                    break
                }
            }
        }
    }
    $headShaNow = (& git rev-parse HEAD).Trim()
    $gitCommits = @()
    if ($remoteTagCommit -and ($remoteTagCommit -ne $headShaNow)) {
        $gitCommits = @(& git log "$remoteTagCommit..HEAD" --no-merges --pretty=format:'%s' 2>$null | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -First 30)
    } elseif ($remoteTagCommit -eq $headShaNow -and $gitSafety.DirtyCount -gt 0) {
        $gitCommits = @("Pending working tree changes ($($gitSafety.DirtyCount) modified/new paths) to be committed for $($target.TagName)")
    } elseif (-not $remoteTagCommit) {
        $gitCommits = @(& git log -n 10 --no-merges --pretty=format:'%s' 2>$null | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    }

    if ($DryRun) {
        $previewNotes = New-AakReleaseNotes `
            -VersionName $target.VersionName `
            -VersionCode $target.VersionCode `
            -ApkName "aak-stream-v$($target.VersionName).apk" `
            -ApkSha256 '<computed-after-release-build>' `
            -CustomNotes $customBody `
            -Commits $gitCommits `
            -Mandatory:$Mandatory `
            -MinVersion $MinVersion `
            -MinVersionCode $MinVersionCode

        Write-Host ''
        Write-Host '=== DRY-RUN SUMMARY (No files, Git commits, tags, or releases were modified) ===' -ForegroundColor Green
        Write-Host "  Would bump/keep  : $($target.VersionName) (versionCode $($target.VersionCode)) [tag $($target.TagName)]"
        Write-Host "  Would build APK  : android\app\build\outputs\apk\release\aak-stream-v$($target.VersionName).apk"
        Write-Host "  Would push to    : $($script:AAK_DEFAULT_REMOTE)/$($script:AAK_DEFAULT_BRANCH) + tag $($target.TagName)"
        Write-Host "  GitHub Target    : https://github.com/$($ghAuth.Owner)/$($ghAuth.Repo)/releases/tag/$($target.TagName)"
        Write-Host "  Prerelease       : $([bool]$Prerelease)"
        Write-Host "  Mandatory Policy : $(if ($Mandatory -or $MinVersion -or $MinVersionCode -gt 0) { 'Explicitly configured' } else { 'Optional (default)' })"
        Write-Host ''
        Write-Host '--- Release Notes Preview ---' -ForegroundColor DarkGray
        Write-Host $previewNotes
        return
    }

    # 8-9. Apply version bump + build signed APK (roll back version files if build fails before commit)
    $versionSnapshots = @{}
    if ($target.Changed) {
        foreach ($p in @($currentMeta.AppConfigPath, $currentMeta.PackageJsonPath, $currentMeta.BuildGradlePath, $currentMeta.UpdateServicePath)) {
            if (Test-Path -LiteralPath $p) {
                $versionSnapshots[$p] = Get-Content -Path $p -Raw -Encoding UTF8
            }
        }
        Write-Host "Updating version metadata to $($target.VersionName) ($($target.VersionCode))..." -ForegroundColor Cyan
        Set-AppVersionMetadata -RepoRoot $repoRoot -VersionName $target.VersionName -VersionCode $target.VersionCode
    }

    try {
        $buildScript = Join-Path $PSScriptRoot 'build-release.ps1'
        & $buildScript -SkipChecks -NonInteractive:$NonInteractive
        if ($LASTEXITCODE -ne 0) {
            throw 'build-release.ps1 failed.'
        }

        $apkPath = Join-Path $repoRoot "android\app\build\outputs\apk\release\aak-stream-v$($target.VersionName).apk"
        $verifiedApk = Test-ReleaseApk `
            -ApkPath $apkPath `
            -ExpectedPackageId $script:AAK_EXPECTED_PACKAGE_ID `
            -ExpectedVersionName $target.VersionName `
            -ExpectedVersionCode $target.VersionCode
    } catch {
        foreach ($kv in $versionSnapshots.GetEnumerator()) {
            Write-Utf8NoBomFile -Path $kv.Key -Content $kv.Value
        }
        throw
    }

    # Re-run secret scan before committing
    $null = Test-GitRepositorySafety -RepoRoot $repoRoot

    # 10. Commit & tag & push to `aak` ONLY
    $finalStatus = @(& git status --porcelain=v1)
    if (-not $SkipCommit -and $finalStatus.Count -gt 0) {
        $msg = if (-not [string]::IsNullOrWhiteSpace($CommitMessage)) {
            $CommitMessage.Trim()
        } else {
            "Release $($target.TagName) (versionCode $($target.VersionCode))"
        }
        Write-Host "Staging and committing project changes: $msg" -ForegroundColor Gray
        & git add -A
        if ($LASTEXITCODE -ne 0) { throw 'git add failed.' }

        # Double-check staged paths against secret patterns before commit
        $staged = @(& git diff --cached --name-only)
        foreach ($s in $staged) {
            if ($s -match '(^|[\\/])\.env($|\.)|\.(jks|keystore|pem|p12|key|apk|aab)$|(^|[\\/])\.keys([\\/]|$)|eas\.json$|google-services\.json$') {
                & git reset HEAD -- $s | Out-Null
                throw "Aborted commit: blocked sensitive/binary file staged: $s"
            }
        }

        & git commit -m $msg
        if ($LASTEXITCODE -ne 0) { throw 'git commit failed.' }
    } elseif ($finalStatus.Count -gt 0 -and $SkipCommit) {
        throw 'Working tree has uncommitted changes while -SkipCommit was specified. Commit or stash changes first.'
    }

    $releaseCommitSha = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Failed to resolve release commit SHA.' }

    # Re-collect commits using actual remote baseline SHA if available
    $gitCommitsPost = @()
    if ($remoteTagCommit -and ($remoteTagCommit -ne $releaseCommitSha)) {
        $gitCommitsPost = @(& git log "$remoteTagCommit..$releaseCommitSha" --no-merges --pretty=format:'%s' 2>$null | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -First 30)
    } elseif (-not $remoteTagCommit) {
        $gitCommitsPost = @(& git log -n 10 "$releaseCommitSha" --no-merges --pretty=format:'%s' 2>$null | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    }

    Write-Host "Creating annotated tag $($target.TagName) at $releaseCommitSha..." -ForegroundColor Gray
    & git tag -a $target.TagName $releaseCommitSha -m "AAK Stream $($target.TagName) (versionCode $($target.VersionCode))"
    if ($LASTEXITCODE -ne 0) { throw "Failed to create tag $($target.TagName)." }

    Write-Host "Pushing branch $($script:AAK_DEFAULT_BRANCH) and tag $($target.TagName) to '$($script:AAK_DEFAULT_REMOTE)'..." -ForegroundColor Cyan
    & git push $script:AAK_DEFAULT_REMOTE $script:AAK_DEFAULT_BRANCH
    if ($LASTEXITCODE -ne 0) { throw "git push $($script:AAK_DEFAULT_REMOTE) $($script:AAK_DEFAULT_BRANCH) failed." }

    & git push $script:AAK_DEFAULT_REMOTE $target.TagName
    if ($LASTEXITCODE -ne 0) { throw "git push $($script:AAK_DEFAULT_REMOTE) $($target.TagName) failed." }

    # 11. Create Draft Release -> Upload Assets -> Publish Release
    $notesBody = New-AakReleaseNotes `
        -VersionName $target.VersionName `
        -VersionCode $target.VersionCode `
        -ApkName $verifiedApk.ApkName `
        -ApkSha256 $verifiedApk.Sha256 `
        -CustomNotes $customBody `
        -Commits $gitCommitsPost `
        -Mandatory:$Mandatory `
        -MinVersion $MinVersion `
        -MinVersionCode $MinVersionCode

    $createPayload = @{
        tag_name         = $target.TagName
        target_commitish = $releaseCommitSha
        name             = "AAK Stream $($target.TagName)"
        body             = $notesBody
        draft            = $true
        prerelease       = [bool]$Prerelease
    } | ConvertTo-Json -Depth 4

    Write-Host "Creating draft GitHub Release $($target.TagName) on $($ghAuth.Owner)/$($ghAuth.Repo)..." -ForegroundColor Gray
    $draftRelease = Invoke-RestMethod `
        -Uri "https://api.github.com/repos/$($ghAuth.Owner)/$($ghAuth.Repo)/releases" `
        -Headers $ghAuth.Headers `
        -Method Post `
        -ContentType 'application/json; charset=utf-8' `
        -Body ([Text.Encoding]::UTF8.GetBytes($createPayload))

    $uploadBase = ($draftRelease.upload_url -replace '\{\?name,label\}$', '')

    Write-Host "Uploading $($verifiedApk.ApkName) ($($verifiedApk.SizeBytes) bytes)..." -ForegroundColor Gray
    $uploadHeadersApk = @{}
    foreach ($k in $ghAuth.Headers.Keys) { $uploadHeadersApk[$k] = $ghAuth.Headers[$k] }
    $uploadHeadersApk['Content-Type'] = 'application/vnd.android.package-archive'
    $null = Invoke-RestMethod `
        -Uri "${uploadBase}?name=$([Uri]::EscapeDataString($verifiedApk.ApkName))" `
        -Headers $uploadHeadersApk `
        -Method Post `
        -InFile $verifiedApk.ApkPath

    Write-Host "Uploading $($verifiedApk.ApkName).sha256..." -ForegroundColor Gray
    $uploadHeadersSha = @{}
    foreach ($k in $ghAuth.Headers.Keys) { $uploadHeadersSha[$k] = $ghAuth.Headers[$k] }
    $uploadHeadersSha['Content-Type'] = 'text/plain; charset=utf-8'
    $null = Invoke-RestMethod `
        -Uri "${uploadBase}?name=$([Uri]::EscapeDataString("$($verifiedApk.ApkName).sha256"))" `
        -Headers $uploadHeadersSha `
        -Method Post `
        -InFile $verifiedApk.ShaFilePath

    Write-Host 'Publishing GitHub Release...' -ForegroundColor Cyan
    $publishPayload = @{ draft = $false } | ConvertTo-Json
    $null = Invoke-RestMethod `
        -Uri "https://api.github.com/repos/$($ghAuth.Owner)/$($ghAuth.Repo)/releases/$($draftRelease.id)" `
        -Headers $ghAuth.Headers `
        -Method Patch `
        -ContentType 'application/json; charset=utf-8' `
        -Body $publishPayload

    # 12. Verify published release & assets
    $published = Invoke-RestMethod `
        -Uri "https://api.github.com/repos/$($ghAuth.Owner)/$($ghAuth.Repo)/releases/tags/$($target.TagName)" `
        -Headers $ghAuth.Headers `
        -Method Get

    if ($published.draft) {
        throw 'Verification failed: published release is still marked draft!'
    }
    $apkAsset = $published.assets | Where-Object { $_.name -eq $verifiedApk.ApkName } | Select-Object -First 1
    $shaAsset = $published.assets | Where-Object { $_.name -eq "$($verifiedApk.ApkName).sha256" } | Select-Object -First 1
    if (-not $apkAsset -or $apkAsset.size -ne $verifiedApk.SizeBytes) {
        throw "Verification failed: APK asset missing or size mismatch on GitHub Release."
    }
    if (-not $shaAsset) {
        throw 'Verification failed: .sha256 checksum asset missing on GitHub Release.'
    }

    Write-Host ''
    Write-Host '=== GitHub Release Published & Verified ===' -ForegroundColor Green
    Write-Host "  Release URL      : $($published.html_url)"
    Write-Host "  APK Asset URL    : $($apkAsset.browser_download_url)"
    Write-Host "  SHA-256 Asset    : $($shaAsset.browser_download_url)"
    Write-Host "  Version          : $($verifiedApk.VersionName) (versionCode $($verifiedApk.VersionCode))"
    Write-Host "  APK SHA-256      : $($verifiedApk.Sha256)"
    Write-Host "  Signer SHA-256   : $($verifiedApk.SignerSha256)"
    Write-Host "  Commit SHA       : $releaseCommitSha"
    Write-Host "  Git Status:"
    & git status -s
} finally {
    Pop-Location
}
