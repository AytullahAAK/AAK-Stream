import type {MandatoryUpdateReason} from './appUpdatePolicy';

export interface ClassifiedUpdateError {
  title: string;
  hint: string;
  icon:
    | 'package-variant-closed'
    | 'clock-alert-outline'
    | 'shield-alert-outline'
    | 'shield-remove-outline'
    | 'alert-decagram-outline'
    | 'wifi-alert';
  isInfoOnly: boolean;
}

export function formatReleaseDate(iso?: string): string {
  if (!iso) return 'GitHub Release';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'GitHub Release';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatLastChecked(ts: number | null): string {
  if (!ts) return 'Not checked yet';
  return `Last checked ${new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function classifyUpdateError(
  message: string | null | undefined,
): ClassifiedUpdateError {
  const msg = message || 'Could not check for updates.';
  const lower = msg.toLowerCase();
  if (lower.includes('no public aak stream releases')) {
    return {
      title: 'No Public Releases Yet',
      hint: 'Once a signed release is published on AytullahAAK/AAK-Stream, updates will appear here automatically.',
      icon: 'package-variant-closed',
      isInfoOnly: true,
    };
  }
  if (lower.includes('rate limit')) {
    return {
      title: 'GitHub Rate Limit Reached',
      hint: 'GitHub API temporarily limited checks from this IP. Wait a little before retrying.',
      icon: 'clock-alert-outline',
      isInfoOnly: false,
    };
  }
  if (lower.includes('checksum') || lower.includes('sha-256')) {
    return {
      title: 'Checksum Verification Failed',
      hint: 'The downloaded APK digest did not match the release SHA-256 and was deleted for safety.',
      icon: 'shield-alert-outline',
      isInfoOnly: false,
    };
  }
  if (lower.includes('certificate') || lower.includes('signature')) {
    return {
      title: 'Certificate Verification Failed',
      hint: 'The APK did not match the pinned AAK Stream signing certificate and was removed.',
      icon: 'shield-remove-outline',
      isInfoOnly: false,
    };
  }
  if (
    lower.includes('package') ||
    lower.includes('version') ||
    lower.includes('corrupt') ||
    lower.includes('incomplete')
  ) {
    return {
      title: 'Invalid or Incomplete Update APK',
      hint: 'The package failed integrity, package ID, or version checks and was cleaned up.',
      icon: 'alert-decagram-outline',
      isInfoOnly: false,
    };
  }
  return {
    title: 'Update Check Failed',
    hint: 'Check your internet connection or try again shortly.',
    icon: 'wifi-alert',
    isInfoOnly: false,
  };
}

export function describeMandatoryUpdateReason({
  reason,
  installedVersion,
  installedVersionCode,
  minSupportedVersion,
  minSupportedVersionCode,
  targetVersion,
}: {
  reason?: MandatoryUpdateReason;
  installedVersion: string;
  installedVersionCode: number;
  minSupportedVersion?: string;
  minSupportedVersionCode?: number;
  targetVersion: string;
}): string {
  if (reason === 'min_version_code' && minSupportedVersionCode) {
    return `Installed build ${installedVersionCode > 0 ? installedVersionCode : installedVersion} is below the minimum supported build (${minSupportedVersionCode}). Update to AAK Stream v${targetVersion} to continue.`;
  }
  if (reason === 'min_version' && minSupportedVersion) {
    return `Installed version v${installedVersion} is older than the minimum supported version (v${minSupportedVersion}). Update to AAK Stream v${targetVersion} to continue.`;
  }
  return `AAK Stream v${targetVersion} is a required release. Install this verified update to continue using the app.`;
}
