import {
  APP_VERSION_RE as VERSION,
  NIGHTLY_TAG_RE as NIGHTLY_TAG,
  compareAppVersions,
  compareParsedVersions as compareVersions,
  evaluateReleaseMandateForInstalled,
  parseReleasePolicyMetadata,
  type MandatoryUpdateReason,
} from './appUpdatePolicy';

export {compareAppVersions};

export const AAK_GITHUB_OWNER = 'AytullahAAK';
export const AAK_GITHUB_REPO = 'AAK-Stream';
export const AAK_GITHUB_RELEASES_API = `https://api.github.com/repos/${AAK_GITHUB_OWNER}/${AAK_GITHUB_REPO}/releases`;
export const AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX = `https://github.com/${AAK_GITHUB_OWNER}/${AAK_GITHUB_REPO}/releases/download/`;

export interface AppReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  digest?: string | null;
  content_type?: string;
}

export interface AppRelease {
  tag_name: string;
  name?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string | null;
  body?: string | null;
  html_url: string;
  assets?: AppReleaseAsset[];
}

export interface ReleaseApkSelection {
  assetName: string;
  downloadUrl: string;
  sizeBytes: number;
  expectedSha256?: string;
  checksumAssetUrl?: string;
  isMandatory?: boolean;
  mandatoryReason?: MandatoryUpdateReason;
  minSupportedVersion?: string;
  minSupportedVersionCode?: number;
}

export interface AvailableAppUpdate {
  tagName: string;
  version: string;
  releaseVersionCode?: number;
  title: string;
  changelog: string;
  publishedAt?: string;
  htmlUrl: string;
  prerelease: boolean;
  assetName: string;
  downloadUrl: string;
  sizeBytes: number;
  expectedSha256?: string;
  checksumAssetUrl?: string;
  isMandatory?: boolean;
  mandatoryReason?: MandatoryUpdateReason;
  minSupportedVersion?: string;
  minSupportedVersionCode?: number;
}

export function normalizeVersionLabel(raw: string): string {
  const clean = raw.trim();
  const nightly = clean.match(NIGHTLY_TAG);
  if (nightly) return clean;
  return clean.replace(/^v/i, '');
}

export function extractVersionCodeFromBody(
  body?: string | null,
): number | undefined {
  if (!body) return undefined;
  const match = body.match(
    /(?:version\s*code|versionCode|build\s*code)\s*[:=#]\s*(\d{1,9})\b/i,
  );
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function extractSha256FromText(
  text?: string | null,
  preferredFilename?: string,
): string | undefined {
  if (!text) return undefined;

  if (preferredFilename) {
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (line.includes(preferredFilename)) {
        const lineHex = line.match(/\b([a-f0-9]{64})\b/i);
        if (lineHex) return lineHex[1].toLowerCase();
      }
    }
  }

  const labeled = text.match(/sha-?256\s*[:=]\s*([a-f0-9]{64})\b/i);
  if (labeled) return labeled[1].toLowerCase();

  const trimmed = text.trim();
  if (/^[a-f0-9]{64}(?:\s+[^\s]+)?$/i.test(trimmed)) {
    return trimmed.slice(0, 64).toLowerCase();
  }
  return undefined;
}

export function formatReleaseChangelog(body?: string | null): string {
  if (!body || !body.trim()) {
    return 'Bug fixes, stability improvements, and general enhancements.';
  }
  return body
    .replace(/\r\n/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/#{1,6}\s*/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isTrustedReleaseAssetUrl(
  url: string,
  trustedPrefix = AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
): boolean {
  return typeof url === 'string' && url.startsWith(trustedPrefix);
}

export function selectAakReleaseAsset(
  release: AppRelease,
  isTV: boolean,
  trustedPrefix = AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
): ReleaseApkSelection | undefined {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const validApks = assets.filter(asset => {
    if (!asset?.name || !asset?.browser_download_url) return false;
    const lower = asset.name.toLowerCase();
    if (!lower.endsWith('.apk')) return false;
    if (/(?:playstore|unsigned|debug)/i.test(lower)) return false;
    return isTrustedReleaseAssetUrl(asset.browser_download_url, trustedPrefix);
  });

  if (!validApks.length) return undefined;

  const scoreAsset = (name: string): number => {
    const lower = name.toLowerCase();
    let score = 0;
    if (lower.startsWith('aak-stream')) score += 20;
    else if (lower.includes('aak')) score += 10;
    if (lower.includes('universal')) score += 4;
    const hasTvToken = /(?:^|[-_.])tv(?:[-_.]|\.apk$)/i.test(lower);
    if (isTV && hasTvToken) score += 6;
    if (!isTV && !hasTvToken) score += 6;
    if (isTV && !hasTvToken) score += 1;
    if (!isTV && hasTvToken) score -= 5;
    return score;
  };

  const chosen = [...validApks].sort(
    (left, right) => scoreAsset(right.name) - scoreAsset(left.name),
  )[0];

  const digestMatch = chosen.digest?.match(/^sha256:([a-f0-9]{64})$/i);
  const bodySha = extractSha256FromText(release.body, chosen.name);

  const checksumAsset = assets.find(asset => {
    if (!asset?.name || !asset?.browser_download_url) return false;
    if (!isTrustedReleaseAssetUrl(asset.browser_download_url, trustedPrefix)) {
      return false;
    }
    const lower = asset.name.toLowerCase();
    return (
      lower === `${chosen.name.toLowerCase()}.sha256` ||
      lower === `${chosen.name.toLowerCase()}.sha256sum` ||
      lower === 'sha256sums.txt' ||
      lower === 'checksums.txt'
    );
  });

  return {
    assetName: chosen.name,
    downloadUrl: chosen.browser_download_url,
    sizeBytes: Number(chosen.size ?? 0),
    expectedSha256: digestMatch?.[1]?.toLowerCase() ?? bodySha,
    checksumAssetUrl: checksumAsset?.browser_download_url,
  };
}

export function selectUpdate(
  releases: AppRelease[],
  installedVersion: string,
  beta: boolean,
  isTV: boolean,
): AppRelease | undefined {
  let version = installedVersion.match(VERSION);
  if (!version) return undefined;

  let selected: AppRelease | undefined;
  for (const release of releases) {
    if (!release?.tag_name || release.draft || (!beta && release.prerelease)) {
      continue;
    }

    const nightly = release.tag_name.match(NIGHTLY_TAG);
    let releaseVersion = release.tag_name;
    if (nightly) {
      if (!beta || isTV) continue;
      const baseVersion = release.name?.match(
        /^Nightly Build v(\d+\.\d+\.\d+)\b/,
      )?.[1];
      if (!baseVersion) continue;
      releaseVersion = `${baseVersion}-nightly.${nightly[1]}`;
    }

    const candidate = releaseVersion.match(VERSION);
    if (!candidate) continue;
    if (!beta && candidate[4]) continue;
    if (compareVersions(candidate, version, beta) > 0) {
      selected = release;
      version = candidate;
    }
  }
  return selected;
}

export function evaluateAvailableUpdate(
  releases: AppRelease[],
  options: {
    installedVersion: string;
    installedVersionCode?: number;
    beta: boolean;
    isTV: boolean;
    skippedTagName?: string | null;
    trustedDownloadPrefix?: string;
  },
): AvailableAppUpdate | undefined {
  const {
    installedVersion,
    installedVersionCode,
    beta,
    isTV,
    skippedTagName,
    trustedDownloadPrefix = AAK_TRUSTED_RELEASE_DOWNLOAD_PREFIX,
  } = options;

  const installedMatch = installedVersion.match(VERSION);
  if (!installedMatch) return undefined;

  type EvaluatedCandidate = {
    update: AvailableAppUpdate;
    match: RegExpMatchArray;
    skipped: boolean;
  };

  const isHigherCandidate = (
    candidate: RegExpMatchArray,
    candidateCode: number | undefined,
    baseline: RegExpMatchArray,
    baselineCode: number | undefined,
  ): boolean => {
    const cmp = compareVersions(candidate, baseline, beta);
    if (cmp > 0) return true;
    if (
      cmp === 0 &&
      candidateCode !== undefined &&
      (baselineCode === undefined || candidateCode > baselineCode)
    ) {
      return true;
    }
    return false;
  };

  let bestOverall: EvaluatedCandidate | undefined;
  let bestNonSkipped: EvaluatedCandidate | undefined;
  let anyMandatory = false;
  let mandatoryReason: MandatoryUpdateReason | undefined;
  let minSupportedVersion: string | undefined;
  let minSupportedVersionCode: number | undefined;

  for (const release of releases) {
    if (!release?.tag_name || release.draft || (!beta && release.prerelease)) {
      continue;
    }

    const nightly = release.tag_name.match(NIGHTLY_TAG);
    let releaseVersion = release.tag_name;
    if (nightly) {
      if (!beta || isTV) continue;
      const baseVersion = release.name?.match(
        /^Nightly Build v(\d+\.\d+\.\d+)\b/,
      )?.[1];
      if (!baseVersion) continue;
      releaseVersion = `${baseVersion}-nightly.${nightly[1]}`;
    }

    const candidate = releaseVersion.match(VERSION);
    if (!candidate) continue;
    if (!beta && candidate[4]) continue;

    const releaseVersionCode = extractVersionCodeFromBody(release.body);
    const hasInstalledCode =
      installedVersionCode !== undefined && installedVersionCode > 0;

    if (
      releaseVersionCode !== undefined &&
      hasInstalledCode &&
      releaseVersionCode <= installedVersionCode
    ) {
      continue;
    }

    const installedCmp = compareVersions(candidate, installedMatch, beta);
    if (installedCmp < 0) {
      continue;
    }
    if (
      installedCmp === 0 &&
      (!hasInstalledCode || releaseVersionCode === undefined)
    ) {
      continue;
    }

    const apkAsset = selectAakReleaseAsset(
      release,
      isTV,
      trustedDownloadPrefix,
    );
    if (!apkAsset) continue;

    const policy = parseReleasePolicyMetadata(release.body);
    const mandate = evaluateReleaseMandateForInstalled(policy, {
      versionName: installedVersion,
      versionCode: installedVersionCode ?? 0,
    });
    if (mandate.isMandatory && mandate.reason) {
      anyMandatory = true;
      if (
        policy.minVersionCode !== undefined &&
        (minSupportedVersionCode === undefined ||
          policy.minVersionCode > minSupportedVersionCode)
      ) {
        minSupportedVersionCode = policy.minVersionCode;
      }
      if (
        policy.minVersion &&
        (!minSupportedVersion ||
          (compareAppVersions(policy.minVersion, minSupportedVersion) ?? 0) > 0)
      ) {
        minSupportedVersion = policy.minVersion;
      }
      if (!mandatoryReason || mandate.reason !== 'forced_release') {
        mandatoryReason = mandate.reason;
      }
    }

    const builtUpdate: AvailableAppUpdate = {
      tagName: release.tag_name,
      version: normalizeVersionLabel(releaseVersion),
      releaseVersionCode,
      title: release.name?.trim() || `AAK Stream ${release.tag_name}`,
      changelog: formatReleaseChangelog(release.body),
      publishedAt: release.published_at ?? undefined,
      htmlUrl: release.html_url,
      prerelease: Boolean(release.prerelease),
      assetName: apkAsset.assetName,
      downloadUrl: apkAsset.downloadUrl,
      sizeBytes: apkAsset.sizeBytes,
      expectedSha256: apkAsset.expectedSha256,
      checksumAssetUrl: apkAsset.checksumAssetUrl,
    };

    const skipped = Boolean(skippedTagName && release.tag_name === skippedTagName);
    const entry: EvaluatedCandidate = {
      update: builtUpdate,
      match: candidate,
      skipped,
    };

    if (
      !bestOverall ||
      isHigherCandidate(
        candidate,
        releaseVersionCode,
        bestOverall.match,
        bestOverall.update.releaseVersionCode,
      )
    ) {
      bestOverall = entry;
    }

    if (
      !skipped &&
      (!bestNonSkipped ||
        isHigherCandidate(
          candidate,
          releaseVersionCode,
          bestNonSkipped.match,
          bestNonSkipped.update.releaseVersionCode,
        ))
    ) {
      bestNonSkipped = entry;
    }
  }

  if (!bestOverall) {
    return undefined;
  }

  if (anyMandatory) {
    return {
      ...bestOverall.update,
      isMandatory: true,
      mandatoryReason: mandatoryReason ?? 'forced_release',
      minSupportedVersion,
      minSupportedVersionCode,
    };
  }

  if (!bestNonSkipped) {
    return undefined;
  }

  return {
    ...bestNonSkipped.update,
    isMandatory: false,
  };
}
