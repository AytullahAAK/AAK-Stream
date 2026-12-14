import {isTV} from '../tv';
import {
  getNativeAccountVault,
  normalizeOfflineAccountSummary,
  requireAccountVault,
  type NativeAccountVaultState,
  type NativeVaultProfilePayload,
} from './accountVault';
import {
  isOnlineBackendConfigured,
  unconfiguredCloudAccountClient,
} from './onlineContract';
import type {
  AccountProfilePatch,
  AvatarPreset,
  MembershipState,
  OfflineAccountCreateInput,
  PaymentHistoryItem,
  RegisteredDeviceRecord,
  SavedOfflineAccountSummary,
  UserProfile,
} from './types';

export const ACCOUNT_AVATAR_PRESETS: readonly AvatarPreset[] = [
  {
    id: 'obsidian_cinema',
    label: 'Cinema',
    gradientStart: '#2B3654',
    gradientEnd: '#192032',
    iconName: 'filmstrip',
  },
  {
    id: 'crimson_velvet',
    label: 'Crimson',
    gradientStart: '#8C232C',
    gradientEnd: '#4A1219',
    iconName: 'flare',
  },
  {
    id: 'gold_premiere',
    label: 'Premiere',
    gradientStart: '#A6721D',
    gradientEnd: '#593B0B',
    iconName: 'crown-outline',
  },
  {
    id: 'twilight_violet',
    label: 'Twilight',
    gradientStart: '#5E4B8B',
    gradientEnd: '#32264E',
    iconName: 'moon-waning-crescent',
  },
  {
    id: 'emerald_studio',
    label: 'Studio',
    gradientStart: '#1D6B57',
    gradientEnd: '#0E3B30',
    iconName: 'compass-outline',
  },
] as const;

export const getAvatarPreset = (presetId?: string): AvatarPreset =>
  ACCOUNT_AVATAR_PRESETS.find(item => item.id === presetId) ??
  ACCOUNT_AVATAR_PRESETS[0];

export const GUEST_PROFILE: UserProfile = {
  id: 'guest_local',
  accountId: null,
  authMode: 'guest',
  displayName: 'Guest Viewer',
  username: 'guest',
  email: '',
  avatarPresetId: 'obsidian_cinema',
  joinedLabel: 'Guest Session · No Account Required',
  syncStatus: 'none',
  isCloudBacked: false,
};

export const DEFAULT_MEMBERSHIP_STATE: MembershipState = {
  tier: 'free',
  status: 'inactive',
  billingCycleLabel: 'Free Access',
  renewalDateLabel: 'No active cloud subscription',
  autoRenewEnabled: false,
  isEntitled: false,
  serverVerified: false,
};

export interface PremiumPlanSpec {
  id: 'monthly' | 'annual';
  name: string;
  priceLabel: string;
  periodLabel: string;
  badge?: string;
  highlights: readonly string[];
}

export const AAK_PREMIUM_PLANS: readonly PremiumPlanSpec[] = [
  {
    id: 'monthly',
    name: 'AAK Premium Monthly',
    priceLabel: '৳199 / mo',
    periodLabel: 'Flexible monthly preview',
    highlights: [
      'Cross-device Watch History & Library cloud sync',
      'AAK Control Center linked device management',
      'Priority provider catalog health & metadata mirrors',
      'Early access to upcoming studio features',
    ],
  },
  {
    id: 'annual',
    name: 'AAK Premium Annual',
    priceLabel: '৳1,790 / yr',
    periodLabel: 'Save ~25% · Billed yearly',
    badge: 'Best Value',
    highlights: [
      'Everything in AAK Premium Monthly',
      'Up to 5 registered Android phones & TV devices',
      'Encrypted cloud backup snapshots for settings & collections',
      'Supporter Crown profile badge across all surfaces',
    ],
  },
] as const;

export const DEMO_PAYMENT_HISTORY_PREVIEW: readonly PaymentHistoryItem[] = [
  {
    id: 'preview_01',
    dateLabel: 'Preview Sample',
    planLabel: 'AAK Premium Annual',
    amountLabel: '৳1,790 BDT',
    methodLabel: 'bKash / Nagad / Card (Backend Required)',
    statusLabel: 'Sample Layout',
    isPlaceholder: true,
  },
];

export const sanitizeUsername = (raw: string): string => {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned.slice(0, 20) || 'aak_member';
};

function formatShortDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function mapVaultPayloadToUserProfile(
  payload: NativeVaultProfilePayload,
): UserProfile {
  const dateLabel = formatShortDate(payload.createdAtIso);
  return {
    id: payload.accountId,
    accountId: payload.accountId,
    authMode: 'offline_local',
    displayName: payload.displayName,
    username: payload.username,
    email: payload.email ?? '',
    avatarPresetId: payload.avatarPresetId || 'emerald_studio',
    customAvatarUri: payload.customAvatarUri ?? undefined,
    createdAtIso: payload.createdAtIso || undefined,
    lastLoginAtIso: payload.lastLoginAtIso || undefined,
    joinedLabel: dateLabel
      ? `Offline Account · Created ${dateLabel}`
      : 'Offline Local Account',
    syncStatus: 'local_only',
    isCloudBacked: false,
  };
}

export function mapVaultStateToSession(state: NativeAccountVaultState): {
  profile: UserProfile;
  localAccounts: SavedOfflineAccountSummary[];
} {
  const localAccounts = Array.isArray(state.localAccounts)
    ? state.localAccounts.map(normalizeOfflineAccountSummary)
    : [];
  const profile = state.activeProfile
    ? mapVaultPayloadToUserProfile(state.activeProfile)
    : GUEST_PROFILE;
  return {profile, localAccounts};
}

export const buildDeviceRecords = (params: {
  deviceLabel: string;
  shortDeviceId: string;
  activated: boolean;
  isSignedIn: boolean;
  isCloudBacked?: boolean;
}): RegisteredDeviceRecord[] => {
  const current: RegisteredDeviceRecord = {
    id: params.shortDeviceId || 'LOCAL_DEVICE',
    deviceName: params.deviceLabel || 'This Android Device',
    shortDeviceId: params.shortDeviceId || 'LOCAL',
    platform: isTV ? 'android_tv' : 'android',
    isCurrentDevice: true,
    lastActiveLabel: 'Active now',
    activationStateLabel: params.activated
      ? 'Offline ECDSA Activated'
      : 'Unactivated',
  };

  if (!params.isSignedIn || !params.isCloudBacked) {
    return [current];
  }

  return [current];
};

export const offlineAccountService = {
  async loadVaultSession(): Promise<{
    available: boolean;
    profile: UserProfile;
    localAccounts: SavedOfflineAccountSummary[];
  }> {
    const vault = getNativeAccountVault();
    if (!vault) {
      return {
        available: false,
        profile: GUEST_PROFILE,
        localAccounts: [],
      };
    }
    const raw = await vault.getVaultState();
    return {
      available: true,
      ...mapVaultStateToSession(raw),
    };
  },

  async createOfflineAccount(input: OfflineAccountCreateInput) {
    const vault = requireAccountVault();
    const displayName = input.displayName.trim();
    const username = sanitizeUsername(input.username?.trim() || displayName);
    const email = input.email?.trim().toLowerCase() || null;
    if (displayName.length < 2) {
      throw new Error('Display name must be at least 2 characters.');
    }
    if (email && !email.includes('@')) {
      throw new Error('Enter a valid email address or leave it blank.');
    }
    if (input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const raw = await vault.createOfflineAccount(
      displayName,
      username,
      email,
      input.password,
      input.avatarPresetId ?? 'emerald_studio',
    );
    return mapVaultStateToSession(raw);
  },

  async signInOfflineAccount(identifier: string, password: string) {
    const vault = requireAccountVault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      throw new Error('Enter your Account ID, username, or email.');
    }
    if (!password) {
      throw new Error('Enter your password.');
    }
    const raw = await vault.signInOfflineAccount(cleanId, password);
    return mapVaultStateToSession(raw);
  },

  async updateActiveOfflineProfile(patch: AccountProfilePatch) {
    const vault = requireAccountVault();
    const cleanUsername =
      patch.username !== undefined ? sanitizeUsername(patch.username) : null;
    const raw = await vault.updateActiveOfflineProfile(
      patch.displayName?.trim() ?? null,
      cleanUsername,
      patch.email !== undefined ? patch.email.trim().toLowerCase() : null,
      patch.avatarPresetId ?? null,
      patch.customAvatarUri ?? null,
    );
    return mapVaultStateToSession(raw);
  },

  async changeOfflinePassword(currentPassword: string, newPassword: string) {
    const vault = requireAccountVault();
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    return vault.changeOfflineAccountPassword(currentPassword, newPassword);
  },

  async deleteOfflineAccount(accountId: string, password: string) {
    const vault = requireAccountVault();
    if (!password) {
      throw new Error('Enter the account password to confirm deletion.');
    }
    const raw = await vault.deleteOfflineAccount(accountId, password);
    return mapVaultStateToSession(raw);
  },

  async signOut() {
    const vault = getNativeAccountVault();
    if (!vault) {
      return {
        profile: GUEST_PROFILE,
        localAccounts: [] as SavedOfflineAccountSummary[],
      };
    }
    const raw = await vault.signOut();
    return mapVaultStateToSession(raw);
  },
};

export const onlineAccountService = {
  isConfigured: isOnlineBackendConfigured,
  client: unconfiguredCloudAccountClient,
};
