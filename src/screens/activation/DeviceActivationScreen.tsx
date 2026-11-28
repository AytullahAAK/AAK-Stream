import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Clipboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  ToastAndroid,
  useWindowDimensions,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../../components/ui/Text';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import AakBrandMark from '../../components/AakBrandMark';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {normalizeActivationCodeInput} from '../../lib/activation/codec';
import {useActivationStore} from '../../lib/activation/deviceActivation';
import {isTV} from '../../lib/tv';

const showFeedback = (message: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  }
};

export default function DeviceActivationScreen() {
  const insets = useSafeAreaInsets();
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;
  const isTablet = Math.min(width, height) >= 600;

  const requestCode = useActivationStore(state => state.requestCode);
  const shortDeviceId = useActivationStore(state => state.shortDeviceId);
  const deviceLabel = useActivationStore(state => state.deviceLabel);
  const submitting = useActivationStore(state => state.submitting);
  const storeError = useActivationStore(state => state.errorMessage);
  const activateWithCode = useActivationStore(state => state.activateWithCode);
  const refreshStatus = useActivationStore(state => state.refreshStatus);

  const [codeInput, setCodeInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedRequest, setCopiedRequest] = useState(false);

  const displayError = localError ?? storeError;
  const maxWidth = isTV ? 680 : isTablet || isLandscape ? 560 : 460;

  const formattedCode = useMemo(
    () => (codeInput.trim().length > 0 ? normalizeActivationCodeInput(codeInput) : ''),
    [codeInput],
  );

  const handleCopyRequest = useCallback(() => {
    if (!requestCode) {
      refreshStatus().catch(() => {});
      return;
    }
    Clipboard.setString(requestCode);
    setCopiedRequest(true);
    showFeedback('Request code copied');
    setTimeout(() => setCopiedRequest(false), 1800);
  }, [refreshStatus, requestCode]);

  const handlePasteCode = useCallback(async () => {
    try {
      const clip = await Clipboard.getString();
      if (!clip || !clip.trim()) {
        showFeedback('Clipboard is empty');
        return;
      }
      setLocalError(null);
      setCodeInput(normalizeActivationCodeInput(clip));
    } catch {
      showFeedback('Could not read clipboard');
    }
  }, []);

  const handleActivate = useCallback(async () => {
    setLocalError(null);
    const trimmed = codeInput.trim();
    if (!trimmed) {
      setLocalError('Paste or enter your device-bound Activation Code.');
      return;
    }
    try {
      await activateWithCode(trimmed);
      showFeedback('Device activated. Welcome to AAK Stream!');
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : 'Activation failed. Check the code and try again.',
      );
    }
  }, [activateWithCode, codeInput]);

  return (
    <TVFocusGuide autoFocus={true} trapFocusDown={true} style={{flex: 1}}>
      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 20, 32),
              paddingBottom: Math.max(insets.bottom + 24, 32),
              paddingHorizontal: isTV ? 48 : 20,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={[styles.container, {maxWidth}]}>
            {/* Header Brand & Security Pill */}
            <View style={styles.headerBlock}>
              <AakBrandMark size="md" showWordmark={false} />
              <View
                style={[
                  styles.badgePill,
                  {
                    backgroundColor: glass.pillFill,
                    borderColor: glass.border,
                  },
                ]}>
                <MaterialCommunityIcons
                  name="shield-lock-outline"
                  size={15}
                  color={AAK_BRAND.accentGold}
                />
                <AppText
                  role="labelMediumEmphasized"
                  style={{color: colors.onSurface}}>
                  OFFLINE DEVICE ACTIVATION
                </AppText>
              </View>
              <AppText
                role="headlineMediumEmphasized"
                style={[styles.title, {color: colors.onSurface}]}>
                Activate AAK Stream
              </AppText>
              <AppText
                role="bodyMedium"
                style={[styles.subtitle, {color: colors.onSurfaceVariant}]}>
                Verify this device once to unlock AAK Stream in Guest Mode with full
                local library, watch history, downloads, and playback support.
              </AppText>
            </View>

            {/* Step 1: Device Request Code Card */}
            <View
              style={[
                styles.glassCard,
                {
                  backgroundColor: glass.fillStrong,
                  borderColor: glass.borderStrong,
                },
              ]}>
              <View style={styles.stepHeader}>
                <View style={styles.stepTitleRow}>
                  <View
                    style={[
                      styles.stepNumber,
                      {backgroundColor: colors.primaryContainer},
                    ]}>
                    <AppText
                      role="labelMediumEmphasized"
                      style={{color: colors.onPrimaryContainer}}>
                      1
                    </AppText>
                  </View>
                  <AppText
                    role="titleMediumEmphasized"
                    style={{color: colors.onSurface}}>
                    Share Your Device Request Code
                  </AppText>
                </View>
                <AppText
                  role="labelSmall"
                  style={{color: colors.onSurfaceVariant}}>
                  {deviceLabel ? `${deviceLabel} · ${shortDeviceId}` : shortDeviceId}
                </AppText>
              </View>

              <View
                style={[
                  styles.codeDisplayBox,
                  {
                    backgroundColor: isDark
                      ? 'rgba(10, 14, 22, 0.72)'
                      : 'rgba(255, 252, 246, 0.78)',
                    borderColor: glass.border,
                  },
                ]}>
                <AppText
                  role="labelLargeEmphasized"
                  selectable={true}
                  style={[styles.monoCode, {color: colors.onSurface}]}>
                  {requestCode || 'Generating device fingerprint…'}
                </AppText>
              </View>

              <View style={styles.rowActions}>
                <TVFocusable
                  hasTVPreferredFocus={isTV}
                  onPress={handleCopyRequest}
                  borderRadius={14}
                  style={[
                    styles.secondaryButton,
                    {
                      backgroundColor: glass.pillFill,
                      borderColor: glass.borderStrong,
                    },
                  ]}>
                  <MaterialCommunityIcons
                    name={copiedRequest ? 'check-circle-outline' : 'content-copy'}
                    size={18}
                    color={copiedRequest ? '#34D399' : colors.onSurface}
                  />
                  <AppText
                    role="labelLargeEmphasized"
                    style={{
                      color: copiedRequest ? '#34D399' : colors.onSurface,
                    }}>
                    {copiedRequest ? 'Copied Request Code' : 'Copy Request Code'}
                  </AppText>
                </TVFocusable>
              </View>
            </View>

            {/* Step 2: Enter Signed Activation Code */}
            <View
              style={[
                styles.glassCard,
                {
                  backgroundColor: glass.fillStrong,
                  borderColor: glass.borderStrong,
                },
              ]}>
              <View style={styles.stepTitleRow}>
                <View
                  style={[
                    styles.stepNumber,
                    {backgroundColor: colors.primaryContainer},
                  ]}>
                  <AppText
                    role="labelMediumEmphasized"
                    style={{color: colors.onPrimaryContainer}}>
                    2
                  </AppText>
                </View>
                <AppText
                  role="titleMediumEmphasized"
                  style={{color: colors.onSurface}}>
                  Enter Signed Activation Code
                </AppText>
              </View>

              <TextInput
                value={codeInput}
                onChangeText={text => {
                  setLocalError(null);
                  setCodeInput(text);
                }}
                onBlur={() => {
                  if (formattedCode) setCodeInput(formattedCode);
                }}
                placeholder="AAKA-XXXX-XXXX-..."
                placeholderTextColor={colors.onSurfaceVariant}
                autoCapitalize="characters"
                autoCorrect={false}
                multiline={true}
                numberOfLines={3}
                style={[
                  styles.codeInput,
                  {
                    color: colors.onSurface,
                    backgroundColor: isDark
                      ? 'rgba(10, 14, 22, 0.72)'
                      : 'rgba(255, 252, 246, 0.78)',
                    borderColor: displayError
                      ? '#EF4444'
                      : glass.borderStrong,
                  },
                ]}
              />

              {displayError ? (
                <View style={styles.errorRow}>
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={16}
                    color="#F87171"
                  />
                  <AppText role="bodySmall" style={{color: '#F87171', flex: 1}}>
                    {displayError}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.rowActions}>
                <TVFocusable
                  onPress={handlePasteCode}
                  borderRadius={14}
                  style={[
                    styles.secondaryButton,
                    {
                      flex: 1,
                      backgroundColor: glass.pillFill,
                      borderColor: glass.border,
                    },
                  ]}>
                  <MaterialCommunityIcons
                    name="content-paste"
                    size={17}
                    color={colors.onSurface}
                  />
                  <AppText
                    role="labelLarge"
                    style={{color: colors.onSurface}}>
                    Paste
                  </AppText>
                </TVFocusable>

                {codeInput.length > 0 ? (
                  <TVFocusable
                    onPress={() => {
                      setLocalError(null);
                      setCodeInput('');
                    }}
                    borderRadius={14}
                    style={[
                      styles.secondaryButton,
                      {
                        backgroundColor: glass.pillFill,
                        borderColor: glass.border,
                        paddingHorizontal: 14,
                      },
                    ]}>
                    <MaterialCommunityIcons
                      name="close-circle-outline"
                      size={17}
                      color={colors.onSurfaceVariant}
                    />
                    <AppText
                      role="labelLarge"
                      style={{color: colors.onSurfaceVariant}}>
                      Clear
                    </AppText>
                  </TVFocusable>
                ) : null}
              </View>

              <TVFocusable
                disabled={submitting}
                onPress={handleActivate}
                borderRadius={16}
                style={[
                  styles.primaryButton,
                  {
                    backgroundColor: colors.primary,
                    opacity: submitting ? 0.7 : 1,
                  },
                ]}>
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <MaterialCommunityIcons
                    name="check-decagram"
                    size={20}
                    color={colors.onPrimary}
                  />
                )}
                <AppText
                  role="titleSmallEmphasized"
                  style={{color: colors.onPrimary}}>
                  {submitting ? 'Verifying Signature…' : 'Activate Device'}
                </AppText>
              </TVFocusable>
            </View>

            {/* Footer Information */}
            <View
              style={[
                styles.infoNote,
                {
                  backgroundColor: glass.fill,
                  borderColor: glass.border,
                },
              ]}>
              <MaterialCommunityIcons
                name="information-outline"
                size={18}
                color={colors.onSurfaceVariant}
                style={{marginTop: 1}}
              />
              <AppText
                role="bodySmall"
                style={{color: colors.onSurfaceVariant, flex: 1, lineHeight: 18}}>
                Your activation is bound to this Android device&apos;s hardware ID and
                sealed with Android Keystore. Reinstalling on this same phone accepts
                the same Activation Code; erasing local app data preserves activation.
              </AppText>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TVFocusGuide>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '100%',
    gap: 16,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  title: {
    textAlign: 'center',
    marginTop: 2,
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  glassCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  stepHeader: {
    gap: 4,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeDisplayBox: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  monoCode: {
    fontFamily: Platform.select({android: 'monospace', default: 'System'}),
    fontSize: 13,
    lineHeight: 20,
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  codeInput: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 82,
    textAlignVertical: 'top',
    fontFamily: Platform.select({android: 'monospace', default: 'System'}),
    fontSize: 13,
    letterSpacing: 0.6,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
});
