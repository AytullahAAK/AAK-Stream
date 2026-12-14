import type {AvailableAppUpdate} from './appUpdateReleases';

export const APP_VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/;
export const NIGHTLY_TAG_RE = /^nightly-(\d{8})$/;

export function compareParsedVersions(
  a: RegExpMatchArray,
  b: RegExpMatchArray,
  beta: boolean,
): number {
  for (const index of [1, 2, 3]) {
    const difference = Number(a[index]) - Number(b[index]);
    if (difference) return difference;
  }

  const rank = (suffix?: string) => {
    if (beta && suffix?.startsWith('nightly.')) return 2;
    return suffix ? 0 : 1;
  };
  const difference = rank(a[4]) - rank(b[4]);
  if (difference) return difference;

  const left = a[4]?.split('.') ?? [];
  const right = b[4]?.split('.') ?? [];
  for (let index = 0; index < Math.min(left.length, right.length); index++) {
    const first = left[index];
    const second = right[index];
    if (first === second) continue;
    const firstNumeric = /^\d+$/.test(first);
    const secondNumeric = /^\d+$/.test(second);
    if (firstNumeric && secondNumeric) return Number(first) - Number(second);
    if (firstNumeric !== secondNumeric) return firstNumeric ? -1 : 1;
    return first < second ? -1 : 1;
  }
  return left.length - right.length;
}

export function compareAppVersions(
  left: string,
  right: string,
): number | undefined {
  const a = left.match(APP_VERSION_RE);
  const b = right.match(APP_VERSION_RE);
  return a && b ? compareParsedVersions(a, b, false) : undefined;
}

export type MandatoryUpdateReason =
  | 'min_version'
  | 'min_version_code'
  | 'forced_release';

export interface ReleasePolicyMetadata {
  mandatory?: boolean;
  minVersion?: string;
  minVersionCode?: number;
}

export interface InstalledVersionSnapshot {
  versionName: string;
  versionCode: number;
}

export interface PersistedMandatoryPolicy {
  update: AvailableAppUpdate;
  mandatoryReason: MandatoryUpdateReason;
  minSupportedVersion?: string;
  minSupportedVersionCode?: number;
  channel: 'stable' | 'beta';
  recordedAt: number;
}

export interface VerifiedCachedApkRecord {
  filePath: string;
  tagName: string;
  version: string;
  releaseVersionCode?: number;
  sha256: string;
  verifiedAt: number;
}

const VALID_SEMVER_RE = /^v?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/;
const POLICY_COMMENT_RE = /<!--\s*aak-(?:update-)?policy\s*:\s*(\{[\s\S]*?\})\s*-->/i;

function normalizeSemverTag(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !VALID_SEMVER_RE.test(trimmed)) return undefined;
  return trimmed.replace(/^v/i, '');
}

function normalizePositiveInt(raw?: unknown): number | undefined {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  return Number.isSafeInteger(num) && num > 0 ? num : undefined;
}

function parseBooleanToken(raw?: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase();
  if (clean === 'true' || clean === 'yes' || clean === '1' || clean === 'mandatory' || clean === 'required') {
    return true;
  }
  if (clean === 'false' || clean === 'no' || clean === '0' || clean === 'optional') {
    return false;
  }
  return undefined;
}

/**
 * Extracts optional update enforcement metadata from a GitHub Release body.
 * Supports both hidden JSON HTML comments (`<!-- aak-policy: {...} -->`) and
 * readable markdown key-value lines (`Mandatory: true`, `Min Version: 5.6.0`,
 * `Min Version Code: 222`).
 */
export function parseReleasePolicyMetadata(
  body?: string | null,
): ReleasePolicyMetadata {
  if (!body || !body.trim()) {
    return {};
  }

  const result: ReleasePolicyMetadata = {};
  const cleanedLines = body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line =>
      line
        .replace(/^\s*[-*]\s+/, '')
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .trim(),
    );

  for (const line of cleanedLines) {
    const mandatoryMatch = line.match(
      /^(?:mandatory|required(?:\s+update)?|force(?:\s+update)?)\s*[:=]\s*([a-z0-9]+)/i,
    );
    if (mandatoryMatch) {
      const parsed = parseBooleanToken(mandatoryMatch[1]);
      if (parsed !== undefined) {
        result.mandatory = parsed;
      }
      continue;
    }

    const updateTypeMatch = line.match(
      /^(?:update\s*type|urgency|policy)\s*[:=]\s*([a-z0-9_-]+)/i,
    );
    if (updateTypeMatch) {
      const parsed = parseBooleanToken(updateTypeMatch[1]);
      if (parsed !== undefined) {
        result.mandatory = parsed;
      }
      continue;
    }

    const minCodeMatch = line.match(
      /^(?:min(?:imum)?\s*(?:supported\s*)?(?:version\s*code|versionCode|build\s*code)|minVersionCode)\s*[:=#]\s*(\d{1,9})\b/i,
    );
    if (minCodeMatch) {
      const parsedCode = normalizePositiveInt(minCodeMatch[1]);
      if (parsedCode !== undefined) {
        result.minVersionCode = parsedCode;
      }
      continue;
    }

    const minVersionMatch = line.match(
      /^(?:min(?:imum)?\s*(?:supported\s*)?version|minVersion)\s*[:=]\s*(v?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)\b/i,
    );
    if (minVersionMatch) {
      const parsedVer = normalizeSemverTag(minVersionMatch[1]);
      if (parsedVer) {
        result.minVersion = parsedVer;
      }
    }
  }

  const commentMatch = body.match(POLICY_COMMENT_RE);
  if (commentMatch) {
    try {
      const parsedJson = JSON.parse(commentMatch[1]) as Record<string, unknown>;
      const jsonMandatory = parseBooleanToken(
        parsedJson.mandatory ?? parsedJson.required ?? parsedJson.updateType,
      );
      if (jsonMandatory !== undefined) {
        result.mandatory = jsonMandatory;
      }
      const jsonMinVersion = normalizeSemverTag(
        parsedJson.minVersion ?? parsedJson.minimumVersion,
      );
      if (jsonMinVersion) {
        result.minVersion = jsonMinVersion;
      }
      const jsonMinCode = normalizePositiveInt(
        parsedJson.minVersionCode ?? parsedJson.minimumVersionCode,
      );
      if (jsonMinCode !== undefined) {
        result.minVersionCode = jsonMinCode;
      }
    } catch {
      // Ignore malformed comment directives safely without crashing update checks.
    }
  }

  return result;
}

/**
 * Checks whether an installed build is already at or above a target version /
 * versionCode pair. Prefers native versionCode when both are positive integers,
 * and ensures semver progression matches cleanly.
 */
export function isInstalledAtLeast(
  installed: InstalledVersionSnapshot,
  targetVersion?: string,
  targetVersionCode?: number,
): boolean {
  const hasCodes =
    typeof targetVersionCode === 'number' &&
    targetVersionCode > 0 &&
    installed.versionCode > 0;

  if (targetVersion) {
    const cmp = compareAppVersions(installed.versionName, targetVersion);
    if (cmp !== undefined) {
      if (cmp > 0) {
        return !hasCodes || installed.versionCode >= targetVersionCode;
      }
      if (cmp < 0) {
        return false;
      }
      // Equal versionName: only satisfied if versionCode meets or exceeds target (when known).
      return !hasCodes || installed.versionCode >= targetVersionCode;
    }
  }

  if (hasCodes) {
    return installed.versionCode >= targetVersionCode;
  }

  return false;
}

/**
 * Evaluates whether a newer eligible release requires the currently installed
 * app to update immediately.
 */
export function evaluateReleaseMandateForInstalled(
  policy: ReleasePolicyMetadata,
  installed: InstalledVersionSnapshot,
): {
  isMandatory: boolean;
  reason?: MandatoryUpdateReason;
} {
  if (
    policy.minVersionCode !== undefined &&
    installed.versionCode > 0 &&
    installed.versionCode < policy.minVersionCode
  ) {
    return {isMandatory: true, reason: 'min_version_code'};
  }

  if (policy.minVersion) {
    const cmp = compareAppVersions(installed.versionName, policy.minVersion);
    if (cmp !== undefined && cmp < 0) {
      return {isMandatory: true, reason: 'min_version'};
    }
  }

  if (policy.mandatory === true) {
    return {isMandatory: true, reason: 'forced_release'};
  }

  return {isMandatory: false};
}

/**
 * Checks whether a previously persisted mandatory update lock has now been
 * satisfied by a newly installed AAK Stream build (even offline).
 */
export function isPersistedMandatoryPolicySatisfied(
  persisted: PersistedMandatoryPolicy,
  installed: InstalledVersionSnapshot,
): boolean {
  if (
    isInstalledAtLeast(
      installed,
      persisted.update.version,
      persisted.update.releaseVersionCode,
    )
  ) {
    return true;
  }

  if (
    persisted.mandatoryReason === 'min_version_code' &&
    persisted.minSupportedVersionCode !== undefined &&
    installed.versionCode > 0 &&
    installed.versionCode >= persisted.minSupportedVersionCode
  ) {
    return !persisted.minSupportedVersion ||
      (compareAppVersions(installed.versionName, persisted.minSupportedVersion) ?? -1) >= 0;
  }

  if (
    persisted.mandatoryReason === 'min_version' &&
    persisted.minSupportedVersion
  ) {
    const cmp = compareAppVersions(
      installed.versionName,
      persisted.minSupportedVersion,
    );
    if (cmp !== undefined && cmp >= 0) {
      return (
        persisted.minSupportedVersionCode === undefined ||
        installed.versionCode <= 0 ||
        installed.versionCode >= persisted.minSupportedVersionCode
      );
    }
  }

  return false;
}
