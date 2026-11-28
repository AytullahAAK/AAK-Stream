import {NativeModules, Platform} from 'react-native';

export const EXPECTED_AAK_PACKAGE_ID = 'com.aak.stream';
export const PINNED_RELEASE_CERT_SHA256 =
  '8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c';

export interface VerifiedApkMetadata {
  verified: boolean;
  packageName: string;
  versionCode: number;
  versionName: string;
  sha256: string;
  signerSha256: string;
  isDebugBuild: boolean;
}

interface NativeApkVerificationModule {
  verifyApk(
    filePath: string,
    expectedSha256?: string | null,
  ): Promise<VerifiedApkMetadata>;
  cleanupStaleUpdateApks(activeFilePath?: string | null): Promise<number>;
}

const getNativeVerifier = (): NativeApkVerificationModule | undefined =>
  NativeModules.ApkVerification as NativeApkVerificationModule | undefined;

export function normalizeSha256Hex(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^sha256:/, '')
    .replace(/[:\s-]+/g, '');
  if (!/^[0-9a-f]{64}$/.test(cleaned)) {
    throw new Error('Invalid expected SHA-256 digest format.');
  }
  return cleaned;
}

/**
 * Verifies an update APK natively (file integrity, optional SHA-256,
 * packageName === com.aak.stream, versionCode > installed, and Debug/Release
 * certificate separation) BEFORE launching the Android PackageInstaller.
 */
export async function verifyUpdateApk(
  apkPath: string,
  expectedSha256?: string | null,
): Promise<VerifiedApkMetadata> {
  if (Platform.OS !== 'android') {
    throw new Error('APK updates are supported on Android only.');
  }
  const cleanPath = apkPath?.trim();
  if (!cleanPath) {
    throw new Error('Update APK path is missing.');
  }

  const normalizedHash = normalizeSha256Hex(expectedSha256);
  const nativeModule = getNativeVerifier();
  if (!nativeModule) {
    throw new Error(
      'Native APK verification module is unavailable. Update installation blocked for safety.',
    );
  }

  const result = await nativeModule.verifyApk(cleanPath, normalizedHash ?? null);
  if (!result?.verified || result.packageName !== EXPECTED_AAK_PACKAGE_ID) {
    throw new Error('APK verification did not confirm a trusted AAK Stream package.');
  }
  if (!result.isDebugBuild && result.signerSha256 !== PINNED_RELEASE_CERT_SHA256) {
    throw new Error('APK signing certificate does not match the pinned release key.');
  }
  return result;
}

/**
 * Removes incomplete, outdated, expired, or unverified update APKs from cache
 * without touching MMKV, Watch History, Downloads, Providers, or Device Activation.
 */
export async function cleanupStaleUpdateApks(
  activeFilePath?: string | null,
): Promise<number> {
  if (Platform.OS !== 'android') {
    return 0;
  }
  const nativeModule = getNativeVerifier();
  if (!nativeModule) {
    return 0;
  }
  try {
    return await nativeModule.cleanupStaleUpdateApks(activeFilePath ?? null);
  } catch {
    return 0;
  }
}
