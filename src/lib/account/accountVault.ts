import {NativeModules, Platform} from 'react-native';
import type {AccountProfilePatch, SavedOfflineAccountSummary} from './types';

export const ACCOUNT_ID_REGEX =
  /^AAK-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

export interface NativeVaultProfilePayload {
  accountId: string;
  authMode: 'offline_local';
  displayName: string;
  username: string;
  email: string;
  avatarPresetId: string;
  customAvatarUri: string | null;
  createdAtIso: string;
  lastLoginAtIso: string;
}

export interface NativeAccountVaultState {
  activeProfile: NativeVaultProfilePayload | null;
  localAccounts: NativeVaultProfilePayload[];
}

export interface NativeAccountVaultModule {
  getVaultState(): Promise<NativeAccountVaultState>;
  createOfflineAccount(
    displayName: string,
    username: string,
    email: string | null,
    password: string,
    avatarPresetId: string | null,
  ): Promise<NativeAccountVaultState>;
  signInOfflineAccount(
    identifier: string,
    password: string,
  ): Promise<NativeAccountVaultState>;
  updateActiveOfflineProfile(
    displayName: string | null,
    username: string | null,
    email: string | null,
    avatarPresetId: string | null,
    customAvatarUri: string | null,
  ): Promise<NativeAccountVaultState>;
  changeOfflineAccountPassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean>;
  deleteOfflineAccount(
    accountId: string,
    password: string,
  ): Promise<NativeAccountVaultState>;
  signOut(): Promise<NativeAccountVaultState>;
}

export class AccountVaultUnavailableError extends Error {
  constructor(
    message = 'Hardware-backed Android AccountVault is unavailable in this runtime. Offline credentials require the native Android vault.',
  ) {
    super(message);
    this.name = 'AccountVaultUnavailableError';
  }
}

export const getNativeAccountVault = (): NativeAccountVaultModule | undefined =>
  NativeModules.AccountVault as NativeAccountVaultModule | undefined;

export function requireAccountVault(): NativeAccountVaultModule {
  if (Platform.OS !== 'android') {
    throw new AccountVaultUnavailableError(
      'Offline credential vault requires Android Keystore support.',
    );
  }
  const mod = getNativeAccountVault();
  if (!mod) {
    throw new AccountVaultUnavailableError();
  }
  return mod;
}

export function isValidAccountId(value?: string | null): boolean {
  if (!value) return false;
  return ACCOUNT_ID_REGEX.test(value.trim().toUpperCase());
}

export function normalizeOfflineAccountSummary(
  raw: NativeVaultProfilePayload,
): SavedOfflineAccountSummary {
  return {
    accountId: raw.accountId,
    displayName: raw.displayName,
    username: raw.username,
    email: raw.email ?? '',
    avatarPresetId: raw.avatarPresetId || 'emerald_studio',
    customAvatarUri: raw.customAvatarUri ?? undefined,
    createdAtIso: raw.createdAtIso || undefined,
    lastLoginAtIso: raw.lastLoginAtIso || undefined,
  };
}
