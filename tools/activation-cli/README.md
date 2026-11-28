# AAK Stream Offline Activation CLI (Owner Only)

Generates ECDSA P-256 device-bound Activation Codes for **AAK Stream** offline installations.

> **Security rule**: Never place your private key (`aak-activation-private.pem`) inside `src/`, `android/`, Metro assets, or git commits. Only the public key (SPKI Base64) belongs inside the Android app.

## 1. Initialize Keypair (One-Time Setup)

```bash
node tools/activation-cli/index.mjs init-keys
```

This creates:
- `.keys/aak-activation-private.pem` (git-ignored — keep safely backed up offline)
- `.keys/aak-activation-public.pem` (git-ignored)

Copy the printed **Public key SPKI Base64** into `PUBLIC_KEY_SPKI_BASE64` inside `native-src/android/com/vega/DeviceActivationModule.kt` (and `android/app/src/main/java/com/aak/stream/DeviceActivationModule.kt`).

## 2. Generate Device-Bound Activation Code

When a user sends you their **Device Request Code** (`AAKR-XXXX-...`):

```bash
node tools/activation-cli/index.mjs sign AAKR-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
```

It prints an Activation Code (`AAKA-...`) cryptographically bound to that device's `ANDROID_ID` + hardware fingerprint. The same code works across app reinstalls on that exact device and fails on any other device.

## 3. Verify Locally (Optional)

```bash
node tools/activation-cli/index.mjs verify AAKR-... AAKA-...
```
