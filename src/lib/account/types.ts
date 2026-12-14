export type AccountAuthMode = 'guest' | 'offline_local' | 'online_cloud';

export type AccountSyncStatus = 'none' | 'local_only' | 'pending_link' | 'synced';

export type MembershipTier = 'free' | 'premium_monthly' | 'premium_annual';

export type MembershipBillingStatus =
  | 'inactive'
  | 'coming_soon'
  | 'active_verified';

export type PaymentGatewayProvider =
  | 'bkash'
  | 'nagad'
  | 'card'
  | 'admin_grant';

export interface AvatarPreset {
  id: string;
  label: string;
  gradientStart: string;
  gradientEnd: string;
  iconName: string;
}

export interface UserProfile {
  /** Equals `accountId` for registered offline/online accounts, or `'guest_local'` in Guest Mode. */
  id: string;
  /** Unique, collision-resistant public Account ID (`AAK-XXXX-XXXX-XXXX`), or `null` in Guest Mode. */
  accountId: string | null;
  authMode: AccountAuthMode;
  displayName: string;
  username: string;
  email: string;
  avatarPresetId: string;
  customAvatarUri?: string;
  createdAtIso?: string;
  lastLoginAtIso?: string;
  joinedLabel: string;
  syncStatus: AccountSyncStatus;
  /** `true` only when authenticated against the future AAK cloud server. */
  isCloudBacked: boolean;
}

export interface SavedOfflineAccountSummary {
  accountId: string;
  displayName: string;
  username: string;
  email: string;
  avatarPresetId: string;
  customAvatarUri?: string;
  createdAtIso?: string;
  lastLoginAtIso?: string;
}

export interface MembershipState {
  tier: MembershipTier;
  status: MembershipBillingStatus;
  billingCycleLabel: string;
  renewalDateLabel: string;
  autoRenewEnabled: boolean;
  isEntitled: boolean;
  paymentProvider?: PaymentGatewayProvider;
  serverVerified: boolean;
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

export interface OfflineAccountCreateInput {
  displayName: string;
  username?: string;
  email?: string;
  password: string;
  avatarPresetId?: string;
}

export interface AccountProfilePatch {
  displayName?: string;
  username?: string;
  email?: string;
  avatarPresetId?: string;
  customAvatarUri?: string;
}
