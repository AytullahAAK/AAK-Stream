# AAK Stream — Project & Automated Release Instructions (`GEMINI.md`)

This repository is the **AAK Stream** Android mobile & TV application (`com.aak.stream`).

---

## 1. Repository & Identity Guardrails

- **Project Path:** `F:\Website Project\vega-app`
- **Official Repository:** `https://github.com/AytullahAAK/AAK-Stream`
- **Authorized Push Remote:** `aak` -> `https://github.com/AytullahAAK/AAK-Stream.git`
- **Primary Branch:** `aak-premium-redesign`
- **Upstream Remote (`origin`):** `https://github.com/vega-org/vega-app.git` — **READ-ONLY REFERENCE. NEVER push commits, tags, or releases to `origin`.**
- **Package ID:** `com.aak.stream`
- **Pinned Signing Certificate SHA-256:** `8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c`
- **Keystore File:** `C:\Users\User\.android\aak-stream-release.jks`
- **Key Alias:** `aak-stream-upload`

### Hard Safety Rules
- **NEVER** run `expo prebuild --clean` (the `/android` project is locally customized and gitignored; native Kotlin changes must stay synced between `native-src/android/com/vega/*.kt` and `android/app/src/main/java/com/aak/stream/*.kt`).
- **NEVER** force-push (`git push --force` or `--force-with-lease`).
- **NEVER** commit or print keystores, passwords, API tokens, `.env*`, `.keys/`, `eas.json`, `google-services.json`, private keys, or generated `.apk`/`.aab` files.
- **NEVER** ask the user to paste passwords or tokens into chat.
- **NEVER** reuse a published `versionCode`, overwrite an existing Git tag/GitHub Release, or publish releases automatically during normal development.
- **NEVER** invent mandatory update policy flags (`Mandatory: true`, `Min Version:`, `<!-- aak-policy: ... -->`) unless explicitly requested for that release (releases default to **optional**).

---

## 2. Reusable Release Tools (`tools/release/`)

- **`tools\release\build-release.ps1`** — Validates version sync across `app.config.js`, `package.json`, and `android/app/build.gradle`; verifies signing keystore + alias + pinned cert SHA-256 via `keytool` before Gradle; runs `npx tsc --noEmit`; builds `:app:assembleRelease`; verifies the APK via `apksigner` and `aapt2` (`com.aak.stream`, `versionName`, `versionCode`, non-debuggable, pinned cert); and emits `aak-stream-v<version>.apk.sha256`.
  - Flags: `-DryRun`, `-VerifyOnly`, `-SkipChecks`, `-NonInteractive`, `-ApkPath <path>`.
- **`tools\release\publish-release.ps1`** — Full end-to-end release orchestrator (`Git safety -> fetch aak -> GitHub auth -> unique tag & monotonic versionCode -> tsc & Jest -> signing check -> version bump -> signed build + verification -> commit -> tag -> push to aak -> draft release -> upload APK + .sha256 -> publish -> verify live`).
  - Flags: `-Bump patch|minor|major|none` (default `patch`), `-Version <x.y.z>`, `-VersionCode <n>`, `-CommitMessage <msg>`, `-ReleaseNotes <text>`, `-NotesFile <path>`, `-Prerelease`, `-Mandatory`, `-MinVersion <x.y.z>`, `-MinVersionCode <n>`, `-SkipTests`, `-SkipCommit`, `-DryRun`, `-NonInteractive`.
- **`tools\release\setup-signing-credentials.ps1`** — Interactive local-only helper that validates signing passwords via `keytool` and stores them encrypted per-user with Windows DPAPI under `%LOCALAPPDATA%\AAK-Stream\release-signing.dpapi.json` (zero plaintext files, never inside repo).

### Authentication & Signing Resolution
- **GitHub API / Release Upload Auth:** Uses `gh` CLI if installed and authenticated, or automatically reads the existing Windows Git Credential Manager credential (`git credential fill` for `https://github.com`) and verifies `push`/`admin` permissions on `AytullahAAK/AAK-Stream`. If unauthenticated, ask the user once to run `gh auth login -h github.com -w` or re-authenticate Git Credential Manager in a local terminal.
- **Release Signing Credentials:** Resolved automatically from:
  1. Process environment variables (`MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD`), OR
  2. Windows user-scoped DPAPI store (`%LOCALAPPDATA%\AAK-Stream\release-signing.dpapi.json`), OR
  3. Masked interactive `Read-Host -AsSecureString` prompt (when running interactively; blocked in `-NonInteractive` mode).
  If missing during an automated run, stop cleanly and tell the user to run `.\tools\release\setup-signing-credentials.ps1` once in their terminal or set the signing environment variables before retrying.

---

## 3. Version Management Contract

Do **not** bump versions during normal development. Bump versions only when preparing a release, keeping all four locations synchronized:
1. `package.json` (`version`)
2. `app.config.js` (`version`, nightly template string, and `android.versionCode`)
3. `src/lib/services/appUpdateService.ts` (`getInstalledAppVersion` fallback literal)
4. `android/app/build.gradle` (`versionCode` and `versionName` — local native config, updated directly without `expo prebuild --clean`)

Release notes must stay compatible with Objective 1's updater (`src/lib/services/appUpdateReleases.ts` and `appUpdatePolicy.ts`):
- Tag naming: `v<versionName>` (e.g., `v5.5.1`).
- Asset naming: `aak-stream-v<versionName>.apk` and `aak-stream-v<versionName>.apk.sha256`.
- Include plain `Version Code: <int>` (no backticks around digits) and `SHA-256: <64-hex>` so `extractVersionCodeFromBody` and `extractSha256FromText` match reliably.
- Omit `Mandatory: true` / `Min Version` / `<!-- aak-policy: ... -->` unless the release is explicitly meant to enforce a mandatory update.

---

## 4. Autonomous Procedure for `"Upload and release the APK"`

When the user explicitly says **"Upload and release the APK"** (or an equivalent clear release authorization):

1. Inspect `git status -s`, current branch (`aak-premium-redesign`), `aak` remote (`https://github.com/AytullahAAK/AAK-Stream.git`), and uncommitted diffs to ensure changes are safe and intentional.
2. Run dry-run pre-flight first:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File tools\release\publish-release.ps1 -DryRun -NonInteractive
   ```
3. Verify signing credentials and GitHub authentication are ready. If `-DryRun` or credential check reports missing signing passwords or missing GitHub auth, stop and give the user the exact local one-step setup command without asking for secrets in chat.
4. Execute the real release with appropriate `-Bump` (`patch`, `minor`, `major`, or `-Version`/`-VersionCode`) and optional `-ReleaseNotes` / `-CommitMessage`:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File tools\release\publish-release.ps1 -Bump patch -NonInteractive
   ```
5. Report all verified outputs from the run:
   - GitHub Release URL
   - Published APK Asset Download URL & `.sha256` Asset URL
   - `versionName` and `versionCode`
   - APK `SHA-256` checksum and verified signing certificate `SHA-256`
   - Release commit SHA, tag pushed to `aak`, test/build summary, and final `git status`
