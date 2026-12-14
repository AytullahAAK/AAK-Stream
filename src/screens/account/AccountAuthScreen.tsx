import React, {useState} from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text as SystemText,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {SettingsStackParamList} from '../../App';
import AccountScreenLayout, {
  AccountGlassCard,
} from '../../components/account/AccountScreenLayout';
import AppText from '../../components/ui/Text';
import {TVFocusable} from '../../components/tv';
import AakBrandMark from '../../components/AakBrandMark';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {
  AAK_BRAND,
  AAK_DARK_GLASS,
  AAK_LIGHT_GLASS,
} from '../../theme/tokens';
import {useResponsiveLayout, scaleValue} from '../../lib/layout/responsive';
import {isTV} from '../../lib/tv';
import {useAccountStore} from '../../lib/zustand/accountStore';
import {onlineAccountService} from '../../lib/account/accountService';

type Props = NativeStackScreenProps<SettingsStackParamList, 'AccountAuth'>;
type AuthTab = 'signin' | 'signup' | 'forgot';
type AccountModeChoice = 'offline' | 'online';

const SANS_FONT = Platform.select({android: 'sans-serif', ios: 'System'});

const notify = (msg: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(msg, ToastAndroid.SHORT);
  }
};

export default function AccountAuthScreen({navigation, route}: Props) {
  const initialMode = (route.params?.initialTab as AuthTab | undefined) ?? 'signin';
  const [accountMode, setAccountMode] = useState<AccountModeChoice>('offline');
  const [tab, setTab] = useState<AuthTab>(initialMode);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  const {uiScale} = useResponsiveLayout(isTV);

  const localAccounts = useAccountStore(state => state.localAccounts);
  const isSigningIn = useAccountStore(state => state.isSigningIn);
  const createOfflineAccount = useAccountStore(state => state.createOfflineAccount);
  const signInOfflineAccount = useAccountStore(state => state.signInOfflineAccount);
  const signInOnlineAccount = useAccountStore(state => state.signInOnlineAccount);
  const createOnlineAccount = useAccountStore(state => state.createOnlineAccount);

  const onlineConfigured = onlineAccountService.isConfigured();

  const fieldBg = isDark
    ? 'rgba(10, 14, 22, 0.72)'
    : 'rgba(255, 252, 246, 0.84)';

  const switchTab = (next: AuthTab) => {
    setError(null);
    setPassword('');
    setConfirmPassword('');
    setTab(next);
  };

  const handleSignIn = async () => {
    setError(null);
    if (!identifier.trim()) {
      setError(
        accountMode === 'offline'
          ? 'Enter your Account ID (AAK-...), username, or email.'
          : 'Enter your account email, username, or Account ID.',
      );
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    try {
      if (accountMode === 'online') {
        await signInOnlineAccount(identifier, password);
      } else {
        const signedIn = await signInOfflineAccount(identifier, password);
        notify(`Signed in (${signedIn.accountId})`);
      }
      navigation.replace('AccountProfile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign in');
    }
  };

  const handleCreateAccount = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your display name (at least 2 characters).');
      return;
    }
    if (accountMode === 'online' && !email.trim().includes('@')) {
      setError('Online accounts require a valid email address.');
      return;
    }
    if (email.trim() && !email.trim().includes('@')) {
      setError('Enter a valid email address or leave it blank.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      if (accountMode === 'online') {
        await createOnlineAccount(name, email, password);
      } else {
        const created = await createOfflineAccount({
          displayName: name,
          username: username.trim() || undefined,
          email: email.trim() || undefined,
          password,
        });
        notify(`Offline Account created: ${created.accountId}`);
      }
      navigation.replace('AccountProfile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create account');
    }
  };

  return (
    <AccountScreenLayout
      title={
        tab === 'signin'
          ? 'Sign In'
          : tab === 'signup'
            ? 'Create Account'
            : 'Account Recovery'
      }
      subtitle="AAK Stream Hybrid Identity"
      badgeText={accountMode === 'offline' ? 'Offline Mode' : 'Cloud Backend'}>
      {/* Mode Selector: Offline Local vs Online Cloud */}
      <View
        style={[
          styles.modeSwitchWrap,
          {backgroundColor: glass.fillStrong, borderColor: glass.borderStrong},
        ]}>
        {(
          [
            {id: 'offline', label: 'Offline Account', icon: 'shield-lock-outline'},
            {id: 'online', label: 'Online Account', icon: 'cloud-outline'},
          ] as const
        ).map(opt => {
          const active = accountMode === opt.id;
          return (
            <TVFocusable
              key={opt.id}
              onPress={() => {
                setError(null);
                setAccountMode(opt.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={opt.label}
              borderRadius={14}
              style={[
                styles.modeBtn,
                active && {backgroundColor: colors.primaryContainer},
              ]}>
              <MaterialCommunityIcons
                name={opt.icon}
                size={16}
                color={active ? colors.onPrimaryContainer : colors.onSurfaceVariant}
              />
              <AppText
                role={active ? 'labelMediumEmphasized' : 'labelMedium'}
                style={{
                  color: active
                    ? colors.onPrimaryContainer
                    : colors.onSurfaceVariant,
                }}>
                {opt.label}
              </AppText>
            </TVFocusable>
          );
        })}
      </View>

      {/* Honest Mode Info Banner */}
      <AccountGlassCard
        style={{
          backgroundColor:
            accountMode === 'offline'
              ? isDark
                ? 'rgba(52, 211, 153, 0.12)'
                : 'rgba(16, 185, 129, 0.10)'
              : isDark
                ? 'rgba(217, 155, 48, 0.14)'
                : 'rgba(217, 155, 48, 0.11)',
          borderColor:
            accountMode === 'offline'
              ? 'rgba(52, 211, 153, 0.35)'
              : 'rgba(217, 155, 48, 0.38)',
        }}>
        <View style={styles.bannerRow}>
          <MaterialCommunityIcons
            name={
              accountMode === 'offline'
                ? 'database-lock-outline'
                : 'cloud-alert-outline'
            }
            size={20}
            color={accountMode === 'offline' ? '#34D399' : AAK_BRAND.accentGold}
          />
          <SystemText
            style={[
              styles.sansInfo,
              {color: colors.onSurface},
            ]}>
            {accountMode === 'offline'
              ? 'Offline Accounts work without internet, assign a unique AAK Account ID, and seal credentials inside Android Keystore. Offline identities stay on this device until future cloud sync.'
              : onlineConfigured
                ? 'Sign in or register using the AAK Stream cloud server.'
                : 'Cloud authentication, server sync, bKash/Nagad billing & admin lookup require the AAK Cloud Server, which is not connected in this build. Use Offline Account on this device.'}
          </SystemText>
        </View>
      </AccountGlassCard>

      {/* Action Tabs */}
      <View
        style={[
          styles.tabBar,
          {backgroundColor: glass.fillStrong, borderColor: glass.borderStrong},
        ]}>
        {(
          [
            {id: 'signin', label: 'Sign In'},
            {id: 'signup', label: 'Create Account'},
            {id: 'forgot', label: 'Recovery'},
          ] as const
        ).map(item => {
          const active = tab === item.id;
          return (
            <TVFocusable
              key={item.id}
              onPress={() => switchTab(item.id)}
              accessibilityRole="button"
              borderRadius={14}
              style={[
                styles.tabBtn,
                active && {backgroundColor: colors.primaryContainer},
              ]}>
              <AppText
                role={active ? 'labelLargeEmphasized' : 'labelLarge'}
                style={{
                  color: active
                    ? colors.onPrimaryContainer
                    : colors.onSurfaceVariant,
                }}>
                {item.label}
              </AppText>
            </TVFocusable>
          );
        })}
      </View>

      {tab === 'signin' ? (
        <AccountGlassCard>
          <View style={styles.brandIntro}>
            <AakBrandMark size="sm" showWordmark={false} />
            <View style={{flex: 1, gap: 2}}>
              <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
                {accountMode === 'offline'
                  ? 'Sign In to Offline Account'
                  : 'Sign In with Cloud Account'}
              </AppText>
              <SystemText style={[styles.sansHint, {color: colors.onSurfaceVariant}]}>
                {accountMode === 'offline'
                  ? 'Verify password against this device’s Android Keystore vault'
                  : 'Requires live AAK Cloud Server connectivity'}
              </SystemText>
            </View>
          </View>

          {accountMode === 'offline' && localAccounts.length > 0 ? (
            <View style={styles.savedListBlock}>
              <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
                Saved Accounts on This Device
              </SystemText>
              <View style={styles.savedChipsWrap}>
                {localAccounts.map(acc => {
                  const selected =
                    identifier.trim().toUpperCase() === acc.accountId;
                  return (
                    <TVFocusable
                      key={acc.accountId}
                      onPress={() => {
                        setError(null);
                        setIdentifier(acc.accountId);
                      }}
                      borderRadius={12}
                      style={[
                        styles.savedChip,
                        {
                          backgroundColor: selected
                            ? colors.primaryContainer
                            : glass.pillFill,
                          borderColor: selected
                            ? colors.primary
                            : glass.borderStrong,
                        },
                      ]}>
                      <SystemText
                        style={[
                          styles.sansChipTitle,
                          {
                            color: selected
                              ? colors.onPrimaryContainer
                              : colors.onSurface,
                          },
                        ]}>
                        {`${acc.displayName} (@${acc.username})`}
                      </SystemText>
                      <SystemText
                        style={[
                          styles.monoMini,
                          {
                            color: selected
                              ? colors.onPrimaryContainer
                              : colors.onSurfaceVariant,
                          },
                        ]}>
                        {acc.accountId}
                      </SystemText>
                    </TVFocusable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              {accountMode === 'offline'
                ? 'Account ID, Username, or Email'
                : 'Account ID or Email'}
            </SystemText>
            <TextInput
              value={identifier}
              onChangeText={t => {
                setError(null);
                setIdentifier(t);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Account identifier"
              placeholder={
                accountMode === 'offline'
                  ? 'AAK-XXXX-XXXX-XXXX or @username'
                  : 'name@example.com'
              }
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.input,
                {
                  color: colors.onSurface,
                  backgroundColor: fieldBg,
                  borderColor: glass.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              Password
            </SystemText>
            <View
              style={[
                styles.passwordWrap,
                {backgroundColor: fieldBg, borderColor: glass.borderStrong},
              ]}>
              <TextInput
                value={password}
                onChangeText={t => {
                  setError(null);
                  setPassword(t);
                }}
                secureTextEntry={!showPassword}
                accessibilityLabel="Password"
                placeholder="Enter your password"
                placeholderTextColor={colors.onSurfaceVariant}
                style={[styles.passwordInput, {color: colors.onSurface}]}
              />
              <TVFocusable
                onPress={() => setShowPassword(v => !v)}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                borderRadius={10}
                style={styles.eyeBtn}>
                <MaterialCommunityIcons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.onSurfaceVariant}
                />
              </TVFocusable>
            </View>
          </View>

          {error ? <ErrorBox text={error} /> : null}

          <TVFocusable
            disabled={isSigningIn}
            onPress={handleSignIn}
            accessibilityRole="button"
            borderRadius={16}
            style={[
              styles.primaryCta,
              {
                backgroundColor: colors.primary,
                minHeight: scaleValue(48, uiScale),
                opacity: isSigningIn ? 0.68 : 1,
              },
            ]}>
            {isSigningIn ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MaterialCommunityIcons
                name="login"
                size={19}
                color={colors.onPrimary}
              />
            )}
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              {isSigningIn
                ? 'Verifying Credentials…'
                : accountMode === 'offline'
                  ? 'Sign In Offline'
                  : 'Sign In Online'}
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {tab === 'signup' ? (
        <AccountGlassCard>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            {accountMode === 'offline'
              ? 'Create Offline AAK Account'
              : 'Register Cloud Account'}
          </AppText>
          <SystemText style={[styles.sansHint, {color: colors.onSurfaceVariant}]}>
            {accountMode === 'offline'
              ? 'Generates a persistent, unique Account ID (AAK-...) stored privately on this device. Works without internet.'
              : 'Requires AAK Cloud Server API connectivity.'}
          </SystemText>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              Display Name
            </SystemText>
            <TextInput
              value={name}
              onChangeText={t => {
                setError(null);
                setName(t);
              }}
              accessibilityLabel="Display Name"
              placeholder="Your name"
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.input,
                {
                  color: colors.onSurface,
                  backgroundColor: fieldBg,
                  borderColor: glass.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              Username Handle (optional)
            </SystemText>
            <TextInput
              value={username}
              onChangeText={t => {
                setError(null);
                setUsername(t);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Username handle"
              placeholder="e.g. rahim_cinema"
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.input,
                {
                  color: colors.onSurface,
                  backgroundColor: fieldBg,
                  borderColor: glass.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              {accountMode === 'offline'
                ? 'Email Address (optional)'
                : 'Email Address'}
            </SystemText>
            <TextInput
              value={email}
              onChangeText={t => {
                setError(null);
                setEmail(t);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Email address"
              placeholder="name@example.com"
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.input,
                {
                  color: colors.onSurface,
                  backgroundColor: fieldBg,
                  borderColor: glass.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              Password
            </SystemText>
            <View
              style={[
                styles.passwordWrap,
                {backgroundColor: fieldBg, borderColor: glass.borderStrong},
              ]}>
              <TextInput
                value={password}
                onChangeText={t => {
                  setError(null);
                  setPassword(t);
                }}
                secureTextEntry={!showPassword}
                accessibilityLabel="New password"
                placeholder="At least 6 characters"
                placeholderTextColor={colors.onSurfaceVariant}
                style={[styles.passwordInput, {color: colors.onSurface}]}
              />
              <TVFocusable
                onPress={() => setShowPassword(v => !v)}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                borderRadius={10}
                style={styles.eyeBtn}>
                <MaterialCommunityIcons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.onSurfaceVariant}
                />
              </TVFocusable>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <SystemText style={[styles.sansLabel, {color: colors.onSurfaceVariant}]}>
              Confirm Password
            </SystemText>
            <TextInput
              value={confirmPassword}
              onChangeText={t => {
                setError(null);
                setConfirmPassword(t);
              }}
              secureTextEntry={!showPassword}
              accessibilityLabel="Confirm password"
              placeholder="Re-enter password"
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.input,
                {
                  color: colors.onSurface,
                  backgroundColor: fieldBg,
                  borderColor: glass.borderStrong,
                },
              ]}
            />
          </View>

          {error ? <ErrorBox text={error} /> : null}

          <TVFocusable
            disabled={isSigningIn}
            onPress={handleCreateAccount}
            accessibilityRole="button"
            borderRadius={16}
            style={[
              styles.primaryCta,
              {
                backgroundColor: colors.primary,
                minHeight: scaleValue(48, uiScale),
                opacity: isSigningIn ? 0.68 : 1,
              },
            ]}>
            {isSigningIn ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MaterialCommunityIcons
                name="account-plus-outline"
                size={19}
                color={colors.onPrimary}
              />
            )}
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              {isSigningIn
                ? 'Creating Vault Identity…'
                : accountMode === 'offline'
                  ? 'Create Offline Account'
                  : 'Create Cloud Account'}
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {tab === 'forgot' ? (
        <AccountGlassCard>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            Password Recovery Boundary
          </AppText>
          <SystemText style={[styles.sansInfo, {color: colors.onSurfaceVariant}]}>
            Offline Account passwords are derived locally with PBKDF2-HMAC-SHA256
            inside Android Keystore and are never uploaded or recoverable over email.
            If you are signed in, you can change your password inside Manage Account.
          </SystemText>
          <SystemText style={[styles.sansInfo, {color: colors.onSurfaceVariant}]}>
            Online email password recovery will activate once the AAK Cloud Server
            backend is deployed.
          </SystemText>
          <TVFocusable
            onPress={() => switchTab('signin')}
            borderRadius={14}
            style={[
              styles.secondaryBtn,
              {backgroundColor: glass.pillFill, borderColor: glass.borderStrong},
            ]}>
            <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
              Back to Sign In
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {/* Guest Continuation Option */}
      <TVFocusable
        onPress={() => navigation.goBack()}
        borderRadius={18}
        style={[
          styles.guestCard,
          {backgroundColor: glass.fill, borderColor: glass.border},
        ]}>
        <MaterialCommunityIcons
          name="incognito"
          size={20}
          color={colors.onSurfaceVariant}
        />
        <View style={{flex: 1, gap: 2}}>
          <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
            Continue in Guest Mode
          </AppText>
          <SystemText style={[styles.sansHint, {color: colors.onSurfaceVariant}]}>
            Library, Watch History, Downloads & Device Activation stay active without an account
          </SystemText>
        </View>
      </TVFocusable>
    </AccountScreenLayout>
  );
}

function ErrorBox({text}: {text: string}) {
  return (
    <View style={styles.errorRow}>
      <MaterialCommunityIcons
        name="alert-circle-outline"
        size={16}
        color="#F87171"
      />
      <SystemText style={styles.errorText}>{text}</SystemText>
    </View>
  );
}

const styles = StyleSheet.create({
  modeSwitchWrap: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  tabBar: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 14,
  },
  brandIntro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  savedListBlock: {
    gap: 6,
  },
  savedChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  savedChip: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  sansInfo: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    lineHeight: 19,
    flex: 1,
  },
  sansHint: {
    fontFamily: SANS_FONT,
    fontSize: 12.5,
    lineHeight: 18,
  },
  sansLabel: {
    fontFamily: SANS_FONT,
    fontSize: 12.5,
    fontWeight: '600',
  },
  sansChipTitle: {
    fontFamily: SANS_FONT,
    fontSize: 12.5,
    fontWeight: '600',
  },
  monoMini: {
    fontFamily: Platform.select({android: 'monospace', ios: 'Courier'}),
    fontSize: 11,
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
    fontFamily: SANS_FONT,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 6,
  },
  passwordInput: {
    fontFamily: SANS_FONT,
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
  },
  eyeBtn: {
    padding: 8,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 16,
    marginTop: 2,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    color: '#F87171',
    flex: 1,
  },
  guestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
});
