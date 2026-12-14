import Constants from 'expo-constants';
import type {
  MembershipBillingStatus,
  MembershipTier,
  PaymentGatewayProvider,
  RegisteredDeviceRecord,
} from './types';

export interface OnlineDeviceDescriptor {
  shortDeviceId: string;
  deviceName: string;
  platform: 'android' | 'android_tv';
  appVersion: string;
}

export interface OnlineRegistrationRequest {
  displayName: string;
  username?: string;
  email: string;
  password: string;
  device: OnlineDeviceDescriptor;
  /** Optional offline account ID being linked/promoted when user migrates online. */
  existingLocalAccountId?: string;
}

export interface OnlineLoginRequest {
  /** Accepts email, `@username`, or `AAK-XXXX-XXXX-XXXX`. */
  identifier: string;
  password: string;
  device: OnlineDeviceDescriptor;
}

export interface OnlineAuthSessionPayload {
  accountId: string;
  displayName: string;
  username: string;
  email: string;
  avatarPresetId: string;
  createdAtIso: string;
  lastLoginAtIso: string;
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
}

export interface OnlineSyncEnvelope {
  accountId: string;
  profileUpdatedAtIso: string;
  watchlistRevision: number;
  watchProgressRevision: number;
  linkedDevices: RegisteredDeviceRecord[];
}

export interface SubscriptionCheckoutRequest {
  accountId: string;
  planId: 'monthly' | 'annual';
  provider: Extract<PaymentGatewayProvider, 'bkash' | 'nagad' | 'card'>;
}

export interface SubscriptionCheckoutSession {
  checkoutId: string;
  provider: PaymentGatewayProvider;
  checkoutUrl: string;
  amountBdt: number;
  expiresAtIso: string;
}

export interface ServerMembershipClaim {
  accountId: string;
  tier: MembershipTier;
  status: MembershipBillingStatus;
  expiresAtIso: string | null;
  autoRenewEnabled: boolean;
  paymentProvider?: PaymentGatewayProvider;
  /** Verified server timestamp / claim signature for admin & client reconciliation. */
  verifiedAtIso: string;
}

/**
 * Schema expected by the future AAK Control Center admin panel for customer
 * support, bKash/Nagad payment reconciliation, and device slot management.
 */
export interface AdminAccountLookupRecord {
  accountId: string;
  displayName: string;
  username: string;
  email: string;
  accountMode: 'online_cloud' | 'offline_local';
  membership: ServerMembershipClaim;
  linkedDeviceShortIds: string[];
  createdAtIso: string;
  lastActiveAtIso: string;
}

export interface CloudAccountBackendClient {
  readonly isConfigured: boolean;
  registerAccount(req: OnlineRegistrationRequest): Promise<OnlineAuthSessionPayload>;
  login(req: OnlineLoginRequest): Promise<OnlineAuthSessionPayload>;
  lookupByAccountId(accountId: string, accessToken: string): Promise<AdminAccountLookupRecord>;
  associateDevice(accessToken: string, device: OnlineDeviceDescriptor): Promise<RegisteredDeviceRecord[]>;
  fetchEntitlement(accessToken: string): Promise<ServerMembershipClaim>;
  createSubscriptionCheckout(
    accessToken: string,
    req: SubscriptionCheckoutRequest,
  ): Promise<SubscriptionCheckoutSession>;
  syncState(accessToken: string, envelope: Partial<OnlineSyncEnvelope>): Promise<OnlineSyncEnvelope>;
  revokeSession(refreshToken: string): Promise<void>;
}

export class CloudBackendUnavailableError extends Error {
  constructor(operation = 'Online account action') {
    super(
      `${operation} requires the AAK Stream cloud backend API, which is not configured in this build. Use an Offline Account locally without internet.`,
    );
    this.name = 'CloudBackendUnavailableError';
  }
}

export function getConfiguredCloudAccountApiUrl(): string | undefined {
  const raw = Constants?.expoConfig?.extra?.accountApiUrl;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed.startsWith('https://') ? trimmed : undefined;
}

export function isOnlineBackendConfigured(): boolean {
  return Boolean(getConfiguredCloudAccountApiUrl());
}

/**
 * Honest unconfigured adapter used while no backend server URL is provisioned.
 * Refuses to simulate server login, cloud sync, or paid entitlements.
 */
export const unconfiguredCloudAccountClient: CloudAccountBackendClient = {
  isConfigured: false,
  async registerAccount() {
    throw new CloudBackendUnavailableError('Online account registration');
  },
  async login() {
    throw new CloudBackendUnavailableError('Online account login');
  },
  async lookupByAccountId() {
    throw new CloudBackendUnavailableError('Online Account ID lookup');
  },
  async associateDevice() {
    throw new CloudBackendUnavailableError('Cloud device association');
  },
  async fetchEntitlement() {
    throw new CloudBackendUnavailableError('Server membership verification');
  },
  async createSubscriptionCheckout() {
    throw new CloudBackendUnavailableError('bKash / Nagad subscription checkout');
  },
  async syncState() {
    throw new CloudBackendUnavailableError('Cloud profile & library sync');
  },
  async revokeSession() {
    return;
  },
};
