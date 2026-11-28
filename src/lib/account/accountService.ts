import {Platform} from 'react-native';
import {isTV} from '../tv';
import type {
  AccountServiceAdapter,
  AvatarPreset,
  MembershipState,
  PaymentHistoryItem,
  RegisteredDeviceRecord,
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
  authMode: 'guest',
  displayName: 'Guest Viewer',
  username: 'guest',
  email: 'Offline Local Mode',
  avatarPresetId: 'obsidian_cinema',
  joinedLabel: 'Active Local Session',
  isDemoSession: false,
};

export const DEFAULT_MEMBERSHIP_STATE: MembershipState = {
  tier: 'free',
  status: 'inactive',
  billingCycleLabel: 'Free / Guest Access',
  renewalDateLabel: 'No active cloud subscription',
  autoRenewEnabled: false,
  isEntitled: false,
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
    methodLabel: 'bKash / Nagad / Card (Coming Soon)',
    statusLabel: 'Sample Layout',
    isPlaceholder: true,
  },
];

const sanitizeHandle = (raw: string): string => {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned.slice(0, 20) || 'aak_member';
};

export const buildDeviceRecords = (params: {
  deviceLabel: string;
  shortDeviceId: string;
  activated: boolean;
  isSignedIn: boolean;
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

  if (!params.isSignedIn) {
    return [current];
  }

  return [
    current,
    {
      id: 'cloud_preview_tv',
      deviceName: 'Living Room TV (Cloud Sync Preview)',
      shortDeviceId: 'DEMO-TV1',
      platform: 'android_tv',
      isCurrentDevice: false,
      lastActiveLabel: 'Cloud sync coming soon',
      activationStateLabel: 'Placeholder Entry',
    },
  ];
};

/**
 * Local demo adapter used until the real AAK Stream cloud auth API connects.
 * Never claims real server authentication or real payment entitlements.
 */
export const localDemoAccountAdapter: AccountServiceAdapter = {
  mode: 'demo_local',

  async signInWithEmail(email: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const prefix = cleanEmail.split('@')[0] || 'member';
    const prettyName = prefix
      .split(/[._-]+/)
      .filter(Boolean)
      .map(part => part[0].toUpperCase() + part.slice(1))
      .join(' ');
    return {
      id: `demo_${sanitizeHandle(prefix)}`,
      authMode: 'demo_email',
      displayName: prettyName || 'AAK Demo Member',
      username: sanitizeHandle(prefix),
      email: cleanEmail,
      avatarPresetId: 'obsidian_cinema',
      joinedLabel: `Demo Session · ${Platform.OS === 'android' ? 'Android' : 'App'}`,
      isDemoSession: true,
    };
  },

  async signInWithGoogle(): Promise<UserProfile> {
    return {
      id: 'demo_google_user',
      authMode: 'demo_google',
      displayName: 'AAK Preview Profile',
      username: 'aak_preview',
      email: 'preview.user@gmail.com (Demo)',
      avatarPresetId: 'twilight_violet',
      joinedLabel: 'Google UI Preview · Not synced to cloud',
      isDemoSession: true,
    };
  },

  async createAccount(displayName: string, email: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim() || 'AAK Member';
    return {
      id: `demo_${sanitizeHandle(cleanName)}`,
      authMode: 'demo_email',
      displayName: cleanName,
      username: sanitizeHandle(cleanName),
      email: cleanEmail,
      avatarPresetId: 'emerald_studio',
      joinedLabel: 'Local Demo Profile Created',
      isDemoSession: true,
    };
  },

  async requestPasswordReset(email: string): Promise<{message: string}> {
    return {
      message: `Password recovery backend is coming soon. No email was sent to ${email.trim()}.`,
    };
  },

  async updateProfile(current, patch): Promise<UserProfile> {
    return {
      ...current,
      displayName: patch.displayName?.trim() || current.displayName,
      username:
        patch.username !== undefined
          ? sanitizeHandle(patch.username)
          : current.username,
      avatarPresetId: patch.avatarPresetId ?? current.avatarPresetId,
      customAvatarUri: patch.customAvatarUri ?? current.customAvatarUri,
    };
  },

  async signOut(): Promise<void> {
    return;
  },
};
