# AAK Activation Manager

Standalone offline Android companion application (`com.aak.activation.manager`) for the owner of **AAK Stream**.

## Security Guarantees

- **Zero network access**: No `INTERNET` permission, no network stack, no analytics or telemetry.
- **No embedded secrets**: The ECDSA P-256 signing private key is never bundled in source code, assets, or APK. Only the public SPKI key matching AAK Stream is embedded to validate imported keys and self-verify generated activation codes.
- **Hardware-backed encrypted key vault**: Once imported, the PKCS#8 private key is sealed with an `AndroidKeyStore` **AES-256-GCM** key (`allowBackup="false"`, excluded from cloud backup & device transfer).
- **Mandatory owner verification**: `BiometricPrompt` (Biometric + System Device Credential) is required before accessing the key vault, importing/replacing/wiping the key, or generating any activation code. Missing device lock blocks sensitive actions rather than bypassing them.
- **Screenshot protection**: Vault screens enforce `FLAG_SECURE`.

## Build & Test

From `tools/aak-activation-manager`:

```powershell
# Run JUnit protocol & crypto tests
.\gradlew.bat testDebugUnitTest

# Build debug-installable standalone APK (com.aak.activation.manager)
.\gradlew.bat assembleDebug
```

Built APK output path:
`tools/aak-activation-manager/app/build/outputs/apk/debug/app-debug.apk`

## One-Time Setup on Owner Phone

1. Enable a Screen Lock (Biometric / PIN / Pattern) on your Android device.
2. Install `app-debug.apk` cleanly alongside **AAK Stream** (`com.aak.stream` / `com.aakstream.app`):
   ```powershell
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   ```
3. Open **AAK Activation Manager** -> tap **Import Key** -> authenticate -> pick or paste your PKCS#8 `aak-activation-private.pem` -> **Verify & Save to Vault**.
4. Immediately delete any temporary `.pem` copy from your phone's `Downloads` folder.
