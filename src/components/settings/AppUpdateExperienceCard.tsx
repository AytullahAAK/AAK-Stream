import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../ui/Text';
import {TVFocusable} from '../tv';
import {isTV} from '../../lib/tv';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {useAppUpdateStore} from '../../lib/zustand/appUpdateStore';
import {
  cancelActiveUpdateDownload,
  checkForAppUpdate,
  downloadAndInstallUpdate,
  getInstalledAppVersion,
  installVerifiedUpdateFromStore,
  skipUpdateVersion,
} from '../../lib/services/appUpdateService';

interface AppUpdateExperienceCardProps {
  updateChannel: 'stable' | 'beta';
  onSelectChannel: (channel: 'stable' | 'beta') => void;
  autoDownloadEnabled: boolean;
}

function formatReleaseDate(iso?: string): string {
  if (!iso) return 'GitHub Release';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'GitHub Release';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatLastChecked(ts: number | null): string {
  if (!ts) return 'Not checked yet';
  return `Last checked ${new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function classifyError(message: string | null): {
  title: string;
  hint: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  isInfoOnly: boolean;
} {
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

export default function AppUpdateExperienceCard({
  updateChannel,
  onSelectChannel,
  autoDownloadEnabled,
}: AppUpdateExperienceCardProps) {
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const status = useAppUpdateStore(state => state.status);
  const availableUpdate = useAppUpdateStore(state => state.availableUpdate);
  const progress = useAppUpdateStore(state => state.progress);
  const downloadedBytes = useAppUpdateStore(state => state.downloadedBytes);
  const totalBytes = useAppUpdateStore(state => state.totalBytes);
  const verifiedMeta = useAppUpdateStore(state => state.verifiedMeta);
  const sha256MatchedRelease = useAppUpdateStore(
    state => state.sha256MatchedRelease,
  );
  const lastCheckedAt = useAppUpdateStore(state => state.lastCheckedAt);
  const errorMessage = useAppUpdateStore(state => state.errorMessage);

  const [installing, setInstalling] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const installed = useMemo(() => getInstalledAppVersion(), []);
  const isBusy =
    status === 'checking' || status === 'downloading' || status === 'verifying';

  const handleManualCheck = async () => {
    setPermissionNotice(null);
    await checkForAppUpdate({force: true, channel: updateChannel});
  };

  const handleDownload = async () => {
    if (!availableUpdate) return;
    setPermissionNotice(null);
    try {
      await downloadAndInstallUpdate(availableUpdate, {useDialog: false});
    } catch (err) {
      if (Platform.OS === 'android') {
        ToastAndroid.show(
          err instanceof Error ? err.message : 'Unable to download update',
          ToastAndroid.SHORT,
        );
      }
    }
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    setPermissionNotice(null);
    try {
      const result = await installVerifiedUpdateFromStore();
      if (result === 'permission_required') {
        setPermissionNotice(
          isTV
            ? 'Enable "Install unknown apps" for AAK Stream in Android TV Security settings, then tap Install Update again.'
            : 'Allow "Install unknown apps" for AAK Stream in Android settings, then return and tap Install Update.',
        );
      }
    } catch (err) {
      useAppUpdateStore
        .getState()
        .setError(
          err instanceof Error ? err.message : 'Could not verify or launch installer.',
        );
    } finally {
      setInstalling(false);
    }
  };

  const pct = progress !== null ? Math.round(progress * 100) : null;
  const downloadedMb = (downloadedBytes / 1048576).toFixed(1);
  const totalMb = totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : null;
  const errorInfo = status === 'error' ? classifyError(errorMessage) : null;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: glass.fillStrong,
          borderColor:
            status === 'available' || status === 'ready_to_install'
              ? AAK_BRAND.accentGold
              : glass.borderStrong,
        },
      ]}>
      {/* Top Bar: Installed Version + Channel Segmented Control */}
      <View style={styles.topRow}>
        <View style={{flex: 1, gap: 2}}>
          <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
            INSTALLED VERSION
          </AppText>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            {`v${installed.versionName}`}
            {installed.versionCode > 0 ? ` (${installed.versionCode})` : ''}
          </AppText>
        </View>

        <View
          style={[
            styles.segmentedWrap,
            {
              backgroundColor: glass.pillFill,
              borderColor: glass.border,
            },
          ]}>
          {(['stable', 'beta'] as const).map(channel => {
            const active = updateChannel === channel;
            return (
              <TVFocusable
                key={channel}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel={`${channel} update channel`}
                onPress={() => {
                  if (!active && !isBusy) onSelectChannel(channel);
                }}
                borderRadius={12}
                style={[
                  styles.segmentBtn,
                  active && {backgroundColor: colors.primaryContainer},
                ]}>
                <AppText
                  role={active ? 'labelMediumEmphasized' : 'labelMedium'}
                  style={{
                    color: active
                      ? colors.onPrimaryContainer
                      : colors.onSurfaceVariant,
                  }}>
                  {channel === 'stable' ? 'Stable' : 'Beta'}
                </AppText>
              </TVFocusable>
            );
          })}
        </View>
      </View>

      <View style={[styles.divider, {backgroundColor: glass.border}]} />

      {/* STATE: IDLE / CHECKING */}
      {(status === 'idle' || status === 'checking') && (
        <View style={styles.stateBlock}>
          <View style={styles.statusRow}>
            {status === 'checking' ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <MaterialCommunityIcons
                name="github"
                size={20}
                color={colors.onSurfaceVariant}
              />
            )}
            <View style={{flex: 1}}>
              <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
                {status === 'checking'
                  ? 'Checking GitHub Releases…'
                  : 'In-App GitHub Updater Ready'}
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                {status === 'checking'
                  ? `Fetching AytullahAAK/AAK-Stream (${updateChannel})`
                  : formatLastChecked(lastCheckedAt)}
              </AppText>
            </View>
          </View>

          <TVFocusable
            disabled={isBusy}
            onPress={handleManualCheck}
            borderRadius={16}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: colors.primary,
                opacity: isBusy ? 0.65 : 1,
              },
            ]}>
            <MaterialCommunityIcons
              name="refresh"
              size={18}
              color={colors.onPrimary}
            />
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              {status === 'checking' ? 'Checking…' : 'Check for Updates'}
            </AppText>
          </TVFocusable>
        </View>
      )}

      {/* STATE: UP TO DATE */}
      {status === 'up_to_date' && (
        <View style={styles.stateBlock}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIconCircle,
                {backgroundColor: 'rgba(52, 211, 153, 0.16)'},
              ]}>
              <MaterialCommunityIcons
                name="check-decagram"
                size={22}
                color="#34D399"
              />
            </View>
            <View style={{flex: 1}}>
              <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
                You&apos;re up to date
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                {`AAK Stream v${installed.versionName} is the latest ${updateChannel} release · ${formatLastChecked(lastCheckedAt)}`}
              </AppText>
            </View>
          </View>

          <TVFocusable
            onPress={handleManualCheck}
            borderRadius={14}
            style={[
              styles.secondaryBtn,
              {backgroundColor: glass.pillFill, borderColor: glass.borderStrong},
            ]}>
            <MaterialCommunityIcons
              name="update"
              size={17}
              color={colors.onSurface}
            />
            <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
              Check Again
            </AppText>
          </TVFocusable>
        </View>
      )}

      {/* STATE: AVAILABLE */}
      {status === 'available' && availableUpdate && (
        <View style={styles.stateBlock}>
          <View style={styles.availableHeader}>
            <View style={{flex: 1, gap: 4}}>
              <View style={styles.pillLine}>
                <View
                  style={[
                    styles.versionBadge,
                    {backgroundColor: AAK_BRAND.accentGold},
                  ]}>
                  <AppText
                    role="labelSmall"
                    style={{color: '#1A1305', fontWeight: '700'}}>
                    {`v${availableUpdate.version}`}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.channelChip,
                    {backgroundColor: glass.pillFill, borderColor: glass.border},
                  ]}>
                  <AppText role="labelSmall" style={{color: colors.onSurface}}>
                    {availableUpdate.prerelease ? 'Beta' : 'Stable'}
                  </AppText>
                </View>
              </View>
              <AppText
                role="titleMediumEmphasized"
                style={{color: colors.onSurface}}>
                {availableUpdate.title}
              </AppText>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <MetaChip
              icon="calendar-outline"
              label={formatReleaseDate(availableUpdate.publishedAt)}
              colors={colors}
              glass={glass}
            />
            <MetaChip
              icon="file-download-outline"
              label={
                availableUpdate.sizeBytes > 0
                  ? `${(availableUpdate.sizeBytes / 1048576).toFixed(1)} MB`
                  : 'APK Package'
              }
              colors={colors}
              glass={glass}
            />
            <MetaChip
              icon="arrow-right-circle-outline"
              label={`From v${installed.versionName}`}
              colors={colors}
              glass={glass}
            />
          </View>

          <View
            style={[
              styles.changelogBox,
              {
                backgroundColor: isDark
                  ? 'rgba(10, 14, 22, 0.56)'
                  : 'rgba(255, 252, 246, 0.72)',
                borderColor: glass.border,
              },
            ]}>
            <AppText
              role="labelMediumEmphasized"
              style={{color: colors.onSurface, marginBottom: 4}}>
              Release Notes
            </AppText>
            <ScrollView
              nestedScrollEnabled={true}
              style={{maxHeight: 150}}
              showsVerticalScrollIndicator={true}>
              <AppText
                role="bodySmall"
                style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
                {availableUpdate.changelog}
              </AppText>
            </ScrollView>
          </View>

          <View style={styles.actionRow}>
            <TVFocusable
              onPress={handleDownload}
              borderRadius={16}
              style={[styles.primaryBtn, {flex: 1, backgroundColor: colors.primary}]}>
              <MaterialCommunityIcons
                name={autoDownloadEnabled ? 'download-circle-outline' : 'open-in-new'}
                size={19}
                color={colors.onPrimary}
              />
              <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
                {autoDownloadEnabled ? 'Download & Verify' : 'Open Release Page'}
              </AppText>
            </TVFocusable>

            <TVFocusable
              onPress={() => {
                skipUpdateVersion(availableUpdate.tagName);
                useAppUpdateStore.getState().setUpToDate(Date.now());
              }}
              borderRadius={16}
              style={[
                styles.secondaryBtn,
                {backgroundColor: glass.pillFill, borderColor: glass.border},
              ]}>
              <AppText
                role="labelLarge"
                style={{color: colors.onSurfaceVariant}}>
                Skip
              </AppText>
            </TVFocusable>
          </View>
        </View>
      )}

      {/* STATE: DOWNLOADING / VERIFYING */}
      {(status === 'downloading' || status === 'verifying') && (
        <View style={styles.stateBlock}>
          <View style={styles.statusRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <View style={{flex: 1}}>
              <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
                {status === 'verifying'
                  ? 'Verifying APK Security…'
                  : `Downloading v${availableUpdate?.version ?? ''}`}
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                {status === 'verifying'
                  ? 'Checking archive integrity, SHA-256, package ID, and release certificate'
                  : totalMb
                    ? `${pct ?? 0}% · ${downloadedMb} MB of ${totalMb} MB`
                    : `${downloadedMb} MB downloaded`}
              </AppText>
            </View>
          </View>

          <View
            style={[
              styles.progressTrack,
              {backgroundColor: glass.pillFill, borderColor: glass.border},
            ]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.primary,
                  width: `${Math.max(4, pct ?? (status === 'verifying' ? 100 : 12))}%`,
                },
              ]}
            />
          </View>

          {status === 'downloading' ? (
            <TVFocusable
              onPress={() => {
                cancelActiveUpdateDownload();
                useAppUpdateStore.getState().resetDownloadState();
              }}
              borderRadius={14}
              style={[
                styles.secondaryBtn,
                {backgroundColor: glass.pillFill, borderColor: glass.borderStrong},
              ]}>
              <MaterialCommunityIcons
                name="close-circle-outline"
                size={17}
                color={colors.onSurface}
              />
              <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
                Cancel Download
              </AppText>
            </TVFocusable>
          ) : null}
        </View>
      )}

      {/* STATE: READY TO INSTALL (REAL VERIFICATION RESULTS) */}
      {status === 'ready_to_install' && verifiedMeta && (
        <View style={styles.stateBlock}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIconCircle,
                {backgroundColor: 'rgba(52, 211, 153, 0.16)'},
              ]}>
              <MaterialCommunityIcons
                name="shield-check"
                size={22}
                color="#34D399"
              />
            </View>
            <View style={{flex: 1}}>
              <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
                {`v${verifiedMeta.versionName || availableUpdate?.version || ''} Verified & Ready`}
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                All native security checks passed. Ready for Android Installer.
              </AppText>
            </View>
          </View>

          <View
            style={[
              styles.verifyBox,
              {backgroundColor: glass.pillFill, borderColor: glass.border},
            ]}>
            <VerifyRow
              label="APK Integrity"
              detail="Valid signed Android package"
              colors={colors}
            />
            <VerifyRow
              label="SHA-256 Digest"
              detail={
                sha256MatchedRelease
                  ? `Matched (${verifiedMeta.sha256.slice(0, 12)}…)`
                  : `Verified (${verifiedMeta.sha256.slice(0, 12)}…)`
              }
              colors={colors}
            />
            <VerifyRow
              label="Package & Version"
              detail={`${verifiedMeta.packageName} · Code ${verifiedMeta.versionCode}`}
              colors={colors}
            />
            <VerifyRow
              label="Release Certificate"
              detail={
                verifiedMeta.isDebugBuild
                  ? 'Matched Debug Signing Certificate'
                  : 'Matched Pinned AAK Release Key'
              }
              colors={colors}
            />
          </View>

          {permissionNotice ? (
            <View
              style={[
                styles.noticeBanner,
                {backgroundColor: 'rgba(217, 155, 48, 0.16)', borderColor: AAK_BRAND.accentGold},
              ]}>
              <MaterialCommunityIcons
                name="shield-account-outline"
                size={18}
                color={AAK_BRAND.accentGold}
              />
              <AppText role="bodySmall" style={{color: colors.onSurface, flex: 1}}>
                {permissionNotice}
              </AppText>
            </View>
          ) : null}

          <TVFocusable
            disabled={installing}
            onPress={handleInstall}
            borderRadius={16}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: colors.primary,
                opacity: installing ? 0.7 : 1,
              },
            ]}>
            {installing ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MaterialCommunityIcons
                name="cellphone-arrow-down"
                size={19}
                color={colors.onPrimary}
              />
            )}
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              {installing ? 'Opening Package Installer…' : 'Install Update'}
            </AppText>
          </TVFocusable>
        </View>
      )}

      {/* STATE: ERROR / NO PUBLIC RELEASES */}
      {status === 'error' && errorInfo && (
        <View style={styles.stateBlock}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIconCircle,
                {
                  backgroundColor: errorInfo.isInfoOnly
                    ? 'rgba(59, 130, 246, 0.16)'
                    : 'rgba(248, 113, 113, 0.16)',
                },
              ]}>
              <MaterialCommunityIcons
                name={errorInfo.icon}
                size={21}
                color={errorInfo.isInfoOnly ? AAK_BRAND.accentSteel : '#F87171'}
              />
            </View>
            <View style={{flex: 1, gap: 2}}>
              <AppText role="titleSmallEmphasized" style={{color: colors.onSurface}}>
                {errorInfo.title}
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                {errorInfo.hint}
              </AppText>
              {errorMessage ? (
                <AppText
                  role="labelSmall"
                  style={{color: colors.onSurfaceVariant, marginTop: 2}}>
                  {errorMessage}
                </AppText>
              ) : null}
            </View>
          </View>

          <TVFocusable
            onPress={handleManualCheck}
            borderRadius={14}
            style={[
              styles.secondaryBtn,
              {backgroundColor: glass.pillFill, borderColor: glass.borderStrong},
            ]}>
            <MaterialCommunityIcons
              name="refresh"
              size={17}
              color={colors.onSurface}
            />
            <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
              Retry Check
            </AppText>
          </TVFocusable>
        </View>
      )}
    </View>
  );
}

function MetaChip({
  icon,
  label,
  colors,
  glass,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  colors: any;
  glass: any;
}) {
  return (
    <View
      style={[
        styles.metaChip,
        {backgroundColor: glass.pillFill, borderColor: glass.border},
      ]}>
      <MaterialCommunityIcons
        name={icon}
        size={14}
        color={colors.onSurfaceVariant}
      />
      <AppText role="labelSmall" style={{color: colors.onSurface}}>
        {label}
      </AppText>
    </View>
  );
}

function VerifyRow({
  label,
  detail,
  colors,
}: {
  label: string;
  detail: string;
  colors: any;
}) {
  return (
    <View style={styles.verifyRow}>
      <MaterialCommunityIcons name="check-circle" size={16} color="#34D399" />
      <AppText
        role="labelMediumEmphasized"
        style={{color: colors.onSurface, minWidth: 112}}>
        {label}
      </AppText>
      <AppText
        role="labelSmall"
        numberOfLines={1}
        style={{color: colors.onSurfaceVariant, flex: 1, textAlign: 'right'}}>
        {detail}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    marginBottom: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  segmentedWrap: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 11,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  stateBlock: {
    gap: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pillLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  versionBadge: {
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
  },
  channelChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  changelogBox: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  progressTrack: {
    height: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  verifyBox: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 8,
  },
  verifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
});
