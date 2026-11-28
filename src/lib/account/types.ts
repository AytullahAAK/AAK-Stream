export type AccountAuthMode = 'guest' | 'demo_email' | 'demo_google';

export type MembershipTier = 'free' | 'premium_monthly' | 'premium_annual';

export type MembershipBillingStatus =
  | 'inactive'
  | 'coming_soon'
  | 'demo_preview';

export interface AvatarPreset {
  id: string;
  label: string;
  gradientStart: string;
  gradientEnd: string;
  iconName: string;
}

export interface UserProfile {
  id: string;
  authMode: AccountAuthMode;
  displayName: string;
  username: string;
  email: string;
  avatarPresetId: string;
  customAvatarUri?: string;
  joinedLabel: string;
  isDemoSession: boolean;
}

export interface MembershipState {
  tier: MembershipTier;
  status: MembershipBillingStatus;
  billingCycleLabel: string;
  renewalDateLabel: string;
  autoRenewEnabled: boolean;
  isEntitled: boolean;
}

export interface RegisteredDeviceRecord {
  id: string;
  deviceName: string;
  shortDeviceId: string;
  platform: 'android' | 'android_tv';
  isCurrentDevice: boolean;
  lastActiveLabel: string;
  activationStateLabel: string;
}

export interface PaymentHistoryItem {
  id: string;
  dateLabel: string;
  planLabel: string;
  amountLabel: string;
  methodLabel: string;
  statusLabel: string;
  isPlaceholder: true;
}

export interface AccountServiceAdapter {
  readonly mode: 'demo_local' | 'cloud';
  signInWithEmail(email: string, _password: string): Promise<UserProfile>;
  signInWithGoogle(): Promise<UserProfile>;
  createAccount(
    displayName: string,
    email: string,
    _password: string,
  ): Promise<UserProfile>;
  requestPasswordReset(email: string): Promise<{message: string}>;
  updateProfile(
    current: UserProfile,
    patch: Partial<Pick<UserProfile, 'displayName' | 'username' | 'avatarPresetId' | 'customAvatarUri'>>,
  ): Promise<UserProfile>;
  signOut(): Promise<void>;
}
