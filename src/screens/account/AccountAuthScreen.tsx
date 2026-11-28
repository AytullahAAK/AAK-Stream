import React, {useState} from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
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
import {useAccountStore} from '../../lib/zustand/accountStore';
import {localDemoAccountAdapter} from '../../lib/account/accountService';

type Props = NativeStackScreenProps<SettingsStackParamList, 'AccountAuth'>;
type AuthTab = 'signin' | 'signup' | 'forgot';

const notify = (msg: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(msg, ToastAndroid.SHORT);
  }
};

export default function AccountAuthScreen({navigation, route}: Props) {
  const initialMode = (route.params?.initialTab as AuthTab | undefined) ?? 'signin';
  const [tab, setTab] = useState<AuthTab>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  const isSigningIn = useAccountStore(state => state.isSigningIn);
  const signInDemoEmail = useAccountStore(state => state.signInDemoEmail);
  const signInDemoGoogle = useAccountStore(state => state.signInDemoGoogle);
  const createDemoAccount = useAccountStore(state => state.createDemoAccount);

  const fieldBg = isDark
    ? 'rgba(10, 14, 22, 0.72)'
    : 'rgba(255, 252, 246, 0.80)';

  const switchTab = (next: AuthTab) => {
    setError(null);
    setResetNotice(null);
    setTab(next);
  };

  const handleEmailSignIn = async () => {
    setError(null);
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address for the demo sign-in preview.');
      return;
    }
    if (password.length < 4) {
      setError('Enter at least 4 characters for the demo preview.');
      return;
    }
    try {
      await signInDemoEmail(email, password);
      notify('Signed in (Local UI Demo Preview)');
      navigation.replace('AccountProfile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign in');
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      await signInDemoGoogle();
      notify('Google Preview Profile Active (Offline Demo)');
      navigation.replace('AccountProfile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to preview Google login');
    }
  };

  const handleCreateAccount = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your display name (at least 2 characters).');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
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
      await createDemoAccount(name, email, password);
      notify('Local demo profile created');
      navigation.replace('AccountProfile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create profile');
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    if (!email.trim().includes('@')) {
      setError('Enter the email address associated with your account.');
      return;
    }
    const res = await localDemoAccountAdapter.requestPasswordReset(email);
    setResetNotice(res.message);
  };

  return (
    <AccountScreenLayout
      title={
        tab === 'signin'
          ? 'Sign In'
          : tab === 'signup'
            ? 'Create Account'
            : 'Forgot Password'
      }
      subtitle="AAK Stream Account Ecosystem"
      badgeText="UI Demo Preview">
      {/* Honest Demo Banner */}
      <AccountGlassCard
        style={{
          backgroundColor: isDark
            ? 'rgba(59, 130, 246, 0.14)'
            : 'rgba(59, 130, 246, 0.10)',
          borderColor: 'rgba(59, 130, 246, 0.35)',
        }}>
        <View style={styles.bannerRow}>
          <MaterialCommunityIcons
            name="cloud-sync-outline"
            size={20}
            color={AAK_BRAND.accentSteel}
          />
          <AppText
            role="bodySmall"
            style={{color: colors.onSurface, flex: 1, lineHeight: 18}}>
            Cloud authentication & server sync are scheduled for the backend
            phase. Signing in below previews the profile experience locally
            without transmitting credentials.
          </AppText>
        </View>
      </AccountGlassCard>

      {/* Mode Switcher */}
      <View
        style={[
          styles.tabBar,
          {backgroundColor: glass.fillStrong, borderColor: glass.borderStrong},
        ]}>
        {(
          [
            {id: 'signin', label: 'Sign In'},
            {id: 'signup', label: 'Create Account'},
            {id: 'forgot', label: 'Reset'},
          ] as const
        ).map(item => {
          const active = tab === item.id;
          return (
            <TVFocusable
              key={item.id}
              onPress={() => switchTab(item.id)}
              borderRadius={14}
              style={[
                styles.tabBtn,
                active && {
                  backgroundColor: colors.primaryContainer,
                },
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
            <View style={{flex: 1}}>
              <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
                Welcome back to AAK Stream
              </AppText>
              <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
                Preview your AAK Stream identity & membership dashboard
              </AppText>
            </View>
          </View>

          {/* Google Sign-In Presentation */}
          <TVFocusable
            disabled={isSigningIn}
            onPress={handleGoogleSignIn}
            borderRadius={16}
            style={[
              styles.googleButton,
              {
                backgroundColor: isDark ? '#F4F2ED' : '#1D1B18',
              },
            ]}>
            <MaterialCommunityIcons
              name="google"
              size={20}
              color={isDark ? '#1D1B18' : '#F4F2ED'}
            />
            <AppText
              role="titleSmallEmphasized"
              style={{color: isDark ? '#1D1B18' : '#F4F2ED'}}>
              Continue with Google (Demo UI)
            </AppText>
          </TVFocusable>

          <View style={styles.orRow}>
            <View style={[styles.orLine, {backgroundColor: glass.border}]} />
            <AppText role="labelSmall" style={{color: colors.onSurfaceVariant}}>
              OR EMAIL LOGIN PREVIEW
            </AppText>
            <View style={[styles.orLine, {backgroundColor: glass.border}]} />
          </View>

          {/* Email Login Form */}
          <View style={styles.fieldGroup}>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Email Address
            </AppText>
            <TextInput
              value={email}
              onChangeText={t => {
                setError(null);
                setEmail(t);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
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
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Password
            </AppText>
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
                placeholder="Enter demo password"
                placeholderTextColor={colors.onSurfaceVariant}
                style={[styles.passwordInput, {color: colors.onSurface}]}
              />
              <TVFocusable
                onPress={() => setShowPassword(v => !v)}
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

          <View style={styles.inlineLinkRow}>
            <TVFocusable
              onPress={() => switchTab('forgot')}
              borderRadius={10}
              style={{paddingVertical: 4, paddingHorizontal: 6}}>
              <AppText role="labelMediumEmphasized" style={{color: colors.primary}}>
                Forgot Password?
              </AppText>
            </TVFocusable>
          </View>

          {error ? <ErrorBox text={error} /> : null}

          <TVFocusable
            disabled={isSigningIn}
            onPress={handleEmailSignIn}
            borderRadius={16}
            style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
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
              Sign In (Demo Preview)
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {tab === 'signup' ? (
        <AccountGlassCard>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            Create Your AAK Profile
          </AppText>
          <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
            Set up your display name and email layout ahead of cloud sync launch.
          </AppText>

          <View style={styles.fieldGroup}>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Full Name
            </AppText>
            <TextInput
              value={name}
              onChangeText={t => {
                setError(null);
                setName(t);
              }}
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
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Email Address
            </AppText>
            <TextInput
              value={email}
              onChangeText={t => {
                setError(null);
                setEmail(t);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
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
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Password
            </AppText>
            <TextInput
              value={password}
              onChangeText={t => {
                setError(null);
                setPassword(t);
              }}
              secureTextEntry={!showPassword}
              placeholder="At least 6 characters"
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
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Confirm Password
            </AppText>
            <TextInput
              value={confirmPassword}
              onChangeText={t => {
                setError(null);
                setConfirmPassword(t);
              }}
              secureTextEntry={!showPassword}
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
            borderRadius={16}
            style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
            <MaterialCommunityIcons
              name="account-plus-outline"
              size={19}
              color={colors.onPrimary}
            />
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              Create Account (Demo Preview)
            </AppText>
          </TVFocusable>
        </AccountGlassCard>
      ) : null}

      {tab === 'forgot' ? (
        <AccountGlassCard>
          <AppText role="titleMediumEmphasized" style={{color: colors.onSurface}}>
            Reset Password
          </AppText>
          <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
            Enter your account email to preview the recovery confirmation flow.
          </AppText>

          <View style={styles.fieldGroup}>
            <AppText role="labelMedium" style={{color: colors.onSurfaceVariant}}>
              Account Email
            </AppText>
            <TextInput
              value={email}
              onChangeText={t => {
                setError(null);
                setResetNotice(null);
                setEmail(t);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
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

          {error ? <ErrorBox text={error} /> : null}

          {resetNotice ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: glass.pillFill,
                  borderColor: glass.borderStrong,
                },
              ]}>
              <MaterialCommunityIcons
                name="email-check-outline"
                size={18}
                color={colors.primary}
              />
              <AppText role="bodySmall" style={{color: colors.onSurface, flex: 1}}>
                {resetNotice}
              </AppText>
            </View>
          ) : null}

          <TVFocusable
            onPress={handleForgotPassword}
            borderRadius={16}
            style={[styles.primaryCta, {backgroundColor: colors.primary}]}>
            <MaterialCommunityIcons
              name="lock-reset"
              size={19}
              color={colors.onPrimary}
            />
            <AppText role="titleSmallEmphasized" style={{color: colors.onPrimary}}>
              Request Reset Link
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
          {
            backgroundColor: glass.fill,
            borderColor: glass.border,
          },
        ]}>
        <MaterialCommunityIcons
          name="incognito"
          size={20}
          color={colors.onSurfaceVariant}
        />
        <View style={{flex: 1}}>
          <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
            Continue in Guest Mode
          </AppText>
          <AppText role="bodySmall" style={{color: colors.onSurfaceVariant}}>
            All local library, history, downloads & playback stay active offline
          </AppText>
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
      <AppText role="bodySmall" style={{color: '#F87171', flex: 1}}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 13,
    borderRadius: 16,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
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
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
  },
  eyeBtn: {
    padding: 8,
  },
  inlineLinkRow: {
    alignItems: 'flex-end',
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 2,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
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
