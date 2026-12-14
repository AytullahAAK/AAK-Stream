import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../../components/ui/Text';
import AakBrandMark from '../../components/AakBrandMark';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {isTV} from '../../lib/tv';
import {useResponsiveLayout, scaleValue} from '../../lib/layout/responsive';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {hideBootSplash} from '../../lib/utils/bootSplash';
import {useAppUpdateStore} from '../../lib/zustand/appUpdateStore';
import {
  cancelActiveUpdateDownload,
  checkForAppUpdate,
  downloadAndInstallUpdate,
  getInstalledAppVersion,
  installVerifiedUpdateFromStore,
  recheckUpdateEnforcementOnResume,
} from '../../lib/services/appUpdateService';
import {notificationService} from '../../lib/services/Notification';
import {
  classifyUpdateError,
  describeMandatoryUpdateReason,
  formatLastChecked,
  formatReleaseDate,
} from '../../lib/services/appUpdatePresentation';
import {settingsStorage} from '../../lib/storage';

export default function MandatoryUpdateScreen() {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  const {uiScale, isTablet, isLandscape} = useResponsiveLayout(isTV);

  const status = useAppUpdateStore(state => state.status);
  const availableUpdate = useAppUpdateStore(state => state.availableUpdate);
  const mandatoryPolicy = useAppUpdateStore(state => state.mandatoryPolicy);
  const progress = useAppUpdateStore(state => state.progress);
  const downloadedBytes = useAppUpdateStore(state => state.downloadedBytes);
  const totalBytes = useAppUpdateStore(state => state.totalBytes);
  const verifiedMeta = useAppUpdateStore(state => state.verifiedMeta);
  const sha256MatchedRelease = useAppUpdateStore(
    state => state.sha256MatchedRelease,
  );
  const lastCheckedAt = useAppUpdateStore(state => state.lastCheckedAt);
  const errorMessage = useAppUpdateStore(state => state.errorMessage);
  const refreshError = useAppUpdateStore(state => state.refreshError);

  const [installing, setInstalling] = useState(false);
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [openingBrowser, setOpeningBrowser] = useState(false);

  const update = availableUpdate ?? mandatoryPolicy?.update ?? null;
  const installed = useMemo(() => getInstalledAppVersion(), []);
  const maxWidth = isTV ? 680 : isTablet || isLandscape ? 560 : 460;
  const isBusy =
    status === 'checking' || status === 'downloading' || status === 'verifying';

  const syncResumeState = useCallback(async () => {
    try {
      const active = await recheckUpdateEnforcementOnResume();
      if (!active) return;
      const canInstall = await notificationService
        .hasUnknownAppSourcesPermission()
        .catch(() => true);
      setPermissionRequired(!canInstall);
    } catch {
      // Keep enforcement screen intact even if permission check throws.
    }
  }, []);

  useEffect(() => {
    hideBootSplash({fade: true}).catch(() => {});
    void syncResumeState();

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => true);
    const appStateSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void syncResumeState();
      }
    });

    return () => {
      backSub.remove();
      appStateSub.remove();
    };
  }, [syncResumeState]);

  const handleUpdateNow = useCallback(async () => {
    if (!update || isBusy) return;
    setPermissionRequired(false);
    try {
      await downloadAndInstallUpdate(update, {
        useDialog: false,
        forceInAppDownload: true,
      });
      const canInstall = await notificationService
        .hasUnknownAppSourcesPermission()
        .catch(() => true);
      setPermissionRequired(!canInstall);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to download mandatory update.';
      useAppUpdateStore.getState().setError(msg);
      if (Platform.OS === 'android') {
        ToastAndroid.show(msg, ToastAndroid.SHORT);
      }
    }
  }, [isBusy, update]);

  const handleInstall = useCallback(async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const result = await installVerifiedUpdateFromStore();
      if (result === 'permission_required') {
        setPermissionRequired(true);
      } else {
        setPermissionRequired(false);
        await syncResumeState();
      }
    } catch (err) {
      useAppUpdateStore
        .getState()
        .setError(
          err instanceof Error
            ? err.message
            : 'Could not verify or launch Android installer.',
        );
    } finally {
      setInstalling(false);
    }
  }, [installing, syncResumeState]);

  const handleRecheckStatus = useCallback(async () => {
    if (isBusy) return;
    await syncResumeState();
    const channel =
      mandatoryPolicy?.channel ?? settingsStorage.getUpdateChannel();
    await checkForAppUpdate({force: true, channel});
  }, [isBusy, mandatoryPolicy?.channel, syncResumeState]);

  const handleOpenReleasePage = useCallback(async () => {
    if (!update?.htmlUrl || openingBrowser) return;
    setOpeningBrowser(true);
    try {
      await Linking.openURL(update.htmlUrl);
    } catch {
      if (Platform.OS === 'android') {
        ToastAndroid.show('Could not open browser', ToastAndroid.SHORT);
      }
    } finally {
      setOpeningBrowser(false);
    }
  }, [openingBrowser, update?.htmlUrl]);

  const reasonText = useMemo(
    () =>
      describeMandatoryUpdateReason({
        reason: update?.mandatoryReason ?? mandatoryPolicy?.mandatoryReason,
        installedVersion: installed.versionName,
        installedVersionCode: installed.versionCode,
        minSupportedVersion:
          update?.minSupportedVersion ?? mandatoryPolicy?.minSupportedVersion,
        minSupportedVersionCode:
          update?.minSupportedVersionCode ??
          mandatoryPolicy?.minSupportedVersionCode,
        targetVersion: update?.version ?? 'latest',
      }),
    [
      installed.versionCode,
      installed.versionName,
      mandatoryPolicy?.mandatoryReason,
      mandatoryPolicy?.minSupportedVersion,
      mandatoryPolicy?.minSupportedVersionCode,
      update?.mandatoryReason,
      update?.minSupportedVersion,
      update?.minSupportedVersionCode,
      update?.version,
    ],
  );

  const pct = progress !== null ? Math.round(progress * 100) : null;
  const downloadedMb = (downloadedBytes / 1048576).toFixed(1);
  const totalMb = totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : null;
  const classifiedError =
    status === 'error' ? classifyUpdateError(errorMessage) : null;
  const isReadyToInstall = status === 'ready_to_install' && Boolean(verifiedMeta);

  return (
    <TVFocusGuide
      autoFocus={true}
      trapFocusUp={true}
      trapFocusDown={true}
      trapFocusLeft={true}
      trapFocusRight={true}
      style={[styles.root, {backgroundColor: colors.background}]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 20, 32),
            paddingBottom: Math.max(insets.bottom + 24, 32),
            paddingHorizontal: isTV ? 48 : scaleValue(18, uiScale),
          },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.container, {maxWidth}]}>
          <View style={styles.headerBlock}>
            <AakBrandMark size="md" showWordmark={false} />
            <View
              style={[
                styles.badgePill,
                {
                  backgroundColor: glass.pillFill,
                  borderColor: AAK_BRAND.accentGold,
                },
              ]}>
              <MaterialCommunityIcons
                name="shield-alert-outline"
                size={scaleValue(15, uiScale)}
                color={AAK_BRAND.accentGold}
              />
              <AppText
                role="labelMediumEmphasized"
                style={{color: colors.onSurface}}>
                MANDATORY APP UPDATE
              </AppText>
            </View>

            <AppText
              role="headlineMediumEmphasized"
              style={[styles.title, {color: colors.onSurface}]}>
              Update Required to Continue
            </AppText>

            <AppText
              role="bodyMedium"
              style={[styles.subtitle, {color: colors.onSurfaceVariant}]}>
              {reasonText}
            </AppText>
          </View>

          <View
            style={[
              styles.glassCard,
              {
                backgroundColor: glass.fillStrong,
                borderColor: glass.borderStrong,
                padding: scaleValue(18, uiScale),
              },
            ]}>
            {update ? (
              <>
                <View style={styles.versionHeaderRow}>
                  <View style={styles.pillRow}>
                    <View
                      style={[
                        styles.versionBadge,
                        {backgroundColor: AAK_BRAND.accentGold},
                      ]}>
                      <AppText
                        role="labelSmall"
                        style={{color: '#1A1305'}}>
                        {`v${update.version}`}
                      </AppText>
                    </View>
                    <View
                      style={[
                        styles.channelBadge,
                        {backgroundColor: glass.pillFill, borderColor: glass.border},
                      ]}>
                      <AppText role="labelSmall" style={{color: colors.onSurface}}>
                        {update.prerelease ? 'Beta' : 'Stable'}
                      </AppText>
                    </View>
                  </View>

                  <AppText
                    role="labelSmall"
                    style={{color: colors.onSurfaceVariant}}>
                    {`Installed v${installed.versionName}${
                      installed.versionCode > 0 ? ` (${installed.versionCode})` : ''
                    }`}
                  </AppText>
                </View>

                <AppText
                  role="titleMediumEmphasized"
                  style={{color: colors.onSurface}}>
                  {update.title}
                </AppText>

                <View style={styles.metaGrid}>
                  <View
                    style={[
                      styles.metaChip,
                      {backgroundColor: glass.pillFill, borderColor: glass.border},
                    ]}>
                    <MaterialCommunityIcons
                      name="calendar-outline"
                      size={14}
                      color={colors.onSurfaceVariant}
                    />
                    <AppText role="labelSmall" style={{color: colors.onSurface}}>
                      {formatReleaseDate(update.publishedAt)}
                    </AppText>
                  </View>
                  <View
                    style={[
                      styles.metaChip,
                      {backgroundColor: glass.pillFill, borderColor: glass.border},
                    ]}>
                    <MaterialCommunityIcons
                      name="file-download-outline"
                      size={14}
                      color={colors.onSurfaceVariant}
                    />
                    <AppText role="labelSmall" style={{color: colors.onSurface}}>
                      {update.sizeBytes > 0
                        ? `${(update.sizeBytes / 1048576).toFixed(1)} MB`
                        : 'Signed APK'}
                    </AppText>
                  </View>
                  {update.releaseVersionCode ? (
                    <View
                      style={[
                        styles.metaChip,
                        {backgroundColor: glass.pillFill, borderColor: glass.border},
                      ]}>
                      <MaterialCommunityIcons
                        name="shield-check-outline"
                        size={14}
                        color={colors.onSurfaceVariant}
                      />
                      <AppText role="labelSmall" style={{color: colors.onSurface}}>
                        {`Build ${update.releaseVersionCode}`}
                      </AppText>
                    </View>
                  ) : null}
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
                    What&apos;s New
                  </AppText>
                  <ScrollView
                    nestedScrollEnabled={true}
                    style={{maxHeight: scaleValue(150, uiScale)}}
                    showsVerticalScrollIndicator={true}>
                    <AppText
                      role="bodySmall"
                      style={{color: colors.onSurfaceVariant, lineHeight: 19}}>
                      {update.changelog}
                    </AppText>
                  </ScrollView>
                </View>
              </>
            ) : null}

            {refreshError ? (
              <View
                style={[
                  styles.warningBanner,
                  {
                    backgroundColor: 'rgba(217, 155, 48, 0.14)',
                    borderColor: AAK_BRAND.accentGold,
                  },
                ]}>
                <MaterialCommunityIcons
                  name="cloud-off-outline"
                  size={18}
                  color={AAK_BRAND.accentGold}
                />
                <AppText role="bodySmall" style={{color: colors.onSurface, flex: 1}}>
                  {`Network unavailable while refreshing release policy (${refreshError}). Cached required update remains active.`}
                </AppText>
              </View>
            ) : null}

            {(status === 'downloading' || status === 'verifying') && (
              <View style={styles.stateBlock}>
                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <View style={{flex: 1}}>
                    <AppText
                      role="titleSmallEmphasized"
                      style={{color: colors.onSurface}}>
                      {status === 'verifying'
                        ? 'Verifying Update Signature…'
                        : `Downloading v${update?.version ?? ''}`}
                    </AppText>
                    <AppText
                      role="bodySmall"
                      style={{color: colors.onSurfaceVariant}}>
                      {status === 'verifying'
                        ? 'Validating archive integrity, SHA-256, package ID, and release key'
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
                      {
                        backgroundColor: glass.pillFill,
                        borderColor: glass.borderStrong,
                      },
                    ]}>
                    <MaterialCommunityIcons
                      name="close-circle-outline"
                      size={17}
                      color={colors.onSurface}
                    />
                    <AppText
                      role="labelLargeEmphasized"
                      style={{color: colors.onSurface}}>
                      Cancel Download
                    </AppText>
                  </TVFocusable>
                ) : null}
              </View>
            )}

            {isReadyToInstall && verifiedMeta ? (
              <View style={styles.stateBlock}>
                <View
                  style={[
                    styles.verifyBox,
                    {backgroundColor: glass.pillFill, borderColor: glass.border},
                  ]}>
                  <VerifyItem
                    label="APK Integrity"
                    detail="Signed Android package"
                    colors={colors}
                  />
                  <VerifyItem
                    label="SHA-256 Digest"
                    detail={
                      sha256MatchedRelease
                        ? `Matched (${verifiedMeta.sha256.slice(0, 12)}…)`
                        : `Verified (${verifiedMeta.sha256.slice(0, 12)}…)`
                    }
                    colors={colors}
                  />
                  <VerifyItem
                    label="Package & Build"
                    detail={`${verifiedMeta.packageName} · Code ${verifiedMeta.versionCode}`}
                    colors={colors}
                  />
                  <VerifyItem
                    label="Release Key"
                    detail={
                      verifiedMeta.isDebugBuild
                        ? 'Matched Debug Signing Certificate'
                        : 'Matched Pinned AAK Release Key'
                    }
                    colors={colors}
                  />
                </View>

                {permissionRequired ? (
                  <View
                    style={[
                      styles.warningBanner,
                      {
                        backgroundColor: 'rgba(217, 155, 48, 0.16)',
                        borderColor: AAK_BRAND.accentGold,
                      },
                    ]}>
                    <MaterialCommunityIcons
                      name="shield-account-outline"
                      size={18}
                      color={AAK_BRAND.accentGold}
                    />
                    <AppText
                      role="bodySmall"
                      style={{color: colors.onSurface, flex: 1}}>
                      {isTV
                        ? 'Allow "Install unknown apps" for AAK Stream in Android TV Security settings, then return and select Install Update.'
                        : 'Allow "Install unknown apps" for AAK Stream in Android Settings, then return and tap Install Update.'}
                    </AppText>
                  </View>
                ) : null}

                <TVFocusable
                  hasTVPreferredFocus={isTV}
                  disabled={installing}
                  onPress={handleInstall}
                  borderRadius={16}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: colors.primary,
                      minHeight: scaleValue(50, uiScale),
                      opacity: installing ? 0.72 : 1,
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
                  <AppText
                    role="titleSmallEmphasized"
                    style={{color: colors.onPrimary}}>
                    {installing
                      ? 'Opening Android Installer…'
                      : permissionRequired
                        ? 'Allow Install Permission'
                        : 'Install Verified Update'}
                  </AppText>
                </TVFocusable>
              </View>
            ) : null}

            {status === 'error' && classifiedError ? (
              <View style={styles.stateBlock}>
                <View style={styles.statusRow}>
                  <View
                    style={[
                      styles.statusIconCircle,
                      {backgroundColor: 'rgba(248, 113, 113, 0.16)'},
                    ]}>
                    <MaterialCommunityIcons
                      name={classifiedError.icon}
                      size={21}
                      color="#F87171"
                    />
                  </View>
                  <View style={{flex: 1, gap: 2}}>
                    <AppText
                      role="titleSmallEmphasized"
                      style={{color: colors.onSurface}}>
                      {classifiedError.title}
                    </AppText>
                    <AppText
                      role="bodySmall"
                      style={{color: colors.onSurfaceVariant}}>
                      {classifiedError.hint}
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
                  hasTVPreferredFocus={isTV}
                  onPress={handleUpdateNow}
                  borderRadius={16}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: colors.primary,
                      minHeight: scaleValue(50, uiScale),
                    },
                  ]}>
                  <MaterialCommunityIcons
                    name="refresh"
                    size={19}
                    color={colors.onPrimary}
                  />
                  <AppText
                    role="titleSmallEmphasized"
                    style={{color: colors.onPrimary}}>
                    Retry Update Now
                  </AppText>
                </TVFocusable>
              </View>
            ) : null}

            {status !== 'downloading' &&
            status !== 'verifying' &&
            !isReadyToInstall &&
            status !== 'error' ? (
              <TVFocusable
                hasTVPreferredFocus={isTV}
                disabled={isBusy || !update}
                onPress={handleUpdateNow}
                borderRadius={16}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primary,
                    minHeight: scaleValue(50, uiScale),
                    opacity: isBusy || !update ? 0.68 : 1,
                  },
                ]}>
                {status === 'checking' ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <MaterialCommunityIcons
                    name="download-circle-outline"
                    size={19}
                    color={colors.onPrimary}
                  />
                )}
                <AppText
                  role="titleSmallEmphasized"
                  style={{color: colors.onPrimary}}>
                  {status === 'checking' ? 'Checking Release…' : 'Update Now'}
                </AppText>
              </TVFocusable>
            ) : null}

            <View style={styles.utilityRow}>
              <TVFocusable
                disabled={isBusy}
                onPress={handleRecheckStatus}
                borderRadius={14}
                style={[
                  styles.secondaryBtn,
                  {
                    flex: 1,
                    backgroundColor: glass.pillFill,
                    borderColor: glass.border,
                    opacity: isBusy ? 0.58 : 1,
                  },
                ]}>
                <MaterialCommunityIcons
                  name="refresh"
                  size={16}
                  color={colors.onSurface}
                />
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSurface}}>
                  Re-check Status
                </AppText>
              </TVFocusable>

              {update?.htmlUrl ? (
                <TVFocusable
                  disabled={openingBrowser}
                  onPress={handleOpenReleasePage}
                  borderRadius={14}
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 1,
                      backgroundColor: glass.pillFill,
                      borderColor: glass.border,
                      opacity: openingBrowser ? 0.58 : 1,
                    },
                  ]}>
                  <MaterialCommunityIcons
                    name="open-in-new"
                    size={16}
                    color={colors.onSurface}
                  />
                  <AppText
                    role="labelMediumEmphasized"
                    style={{color: colors.onSurface}}>
                    Release Page
                  </AppText>
                </TVFocusable>
              ) : null}
            </View>

            <AppText
              role="labelSmall"
              style={{
                color: colors.onSurfaceVariant,
                textAlign: 'center',
              }}>
              {`Signed AAK Stream releases · ${formatLastChecked(lastCheckedAt)}`}
            </AppText>
          </View>
        </View>
      </ScrollView>
    </TVFocusGuide>
  );
}

function VerifyItem({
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
        style={{color: colors.onSurface, minWidth: 108}}>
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
  root: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '100%',
    gap: 18,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 10,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 20,
  },
  glassCard: {
    borderRadius: 24,
    borderWidth: 1,
    gap: 14,
  },
  versionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  versionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  channelBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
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
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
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
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 16,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
