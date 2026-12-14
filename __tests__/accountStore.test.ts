import crypto from 'crypto';

const mockMmkv = new Map<string, string>();
let vaultFileState: {
  activeAccountId: string | null;
  accounts: Array<{
    accountId: string;
    displayName: string;
    username: string;
    email: string;
    avatarPresetId: string;
    customAvatarUri: string | null;
    createdAtIso: string;
    lastLoginAtIso: string;
    saltHex: string;
    hashHex: string;
    failedAttempts: number;
  }>;
} = {
  activeAccountId: null,
  accounts: [],
};

const toPublicState = () => {
  const localAccounts = vaultFileState.accounts.map(acc => ({
    accountId: acc.accountId,
    authMode: 'offline_local' as const,
    displayName: acc.displayName,
    username: acc.username,
    email: acc.email,
    avatarPresetId: acc.avatarPresetId,
    customAvatarUri: acc.customAvatarUri,
    createdAtIso: acc.createdAtIso,
    lastLoginAtIso: acc.lastLoginAtIso,
  }));
  const activeProfile =
    localAccounts.find(a => a.accountId === vaultFileState.activeAccountId) ??
    null;
  return {activeProfile, localAccounts};
};

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const makeAccountId = (): string => {
  const bytes = crypto.randomBytes(8);
  let buf = 0;
  let bits = 0;
  let out = '';
  for (const b of bytes) {
    buf = (buf << 8) | b;
    bits += 8;
    while (bits >= 5 && out.length < 12) {
      out += ALPHABET[(buf >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  return `AAK-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
};

const pbkdf2Hex = (password: string, saltHex: string) =>
  crypto
    .pbkdf2Sync(password, Buffer.from(saltHex, 'hex'), 10000, 32, 'sha256')
    .toString('hex');

const mockGetVaultState = jest.fn(async () => toPublicState());
const mockCreateOfflineAccount = jest.fn(
  async (
    displayName: string,
    username: string,
    email: string | null,
    password: string,
    avatarPresetId: string | null,
  ) => {
    const cleanName = displayName.trim();
    const cleanUser = username.toLowerCase();
    const cleanEmail = (email ?? '').trim().toLowerCase();
    if (vaultFileState.accounts.some(a => a.username === cleanUser)) {
      throw new Error(`Username @${cleanUser} already exists on this device.`);
    }
    if (cleanEmail && vaultFileState.accounts.some(a => a.email === cleanEmail)) {
      throw new Error('An offline account with that email already exists on this device.');
    }
    let id = makeAccountId();
    while (vaultFileState.accounts.some(a => a.accountId === id)) {
      id = makeAccountId();
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();
    vaultFileState.accounts.push({
      accountId: id,
      displayName: cleanName,
      username: cleanUser,
      email: cleanEmail,
      avatarPresetId: avatarPresetId || 'emerald_studio',
      customAvatarUri: null,
      createdAtIso: nowIso,
      lastLoginAtIso: nowIso,
      saltHex,
      hashHex: pbkdf2Hex(password, saltHex),
      failedAttempts: 0,
    });
    vaultFileState.activeAccountId = id;
    return toPublicState();
  },
);
const mockSignInOfflineAccount = jest.fn(
  async (identifier: string, password: string) => {
    const clean = identifier.trim();
    const normHandle = clean.replace(/^@/, '').toLowerCase();
    const normId = clean.toUpperCase();
    const rec = vaultFileState.accounts.find(
      a =>
        a.accountId === normId ||
        a.username === normHandle ||
        (a.email && a.email === normHandle),
    );
    if (!rec) {
      throw new Error('Account not found on this device.');
    }
    const candidate = pbkdf2Hex(password, rec.saltHex);
    if (
      !crypto.timingSafeEqual(
        Buffer.from(candidate, 'hex'),
        Buffer.from(rec.hashHex, 'hex'),
      )
    ) {
      rec.failedAttempts += 1;
      throw new Error('Incorrect password for this account.');
    }
    rec.failedAttempts = 0;
    vaultFileState.activeAccountId = rec.accountId;
    return toPublicState();
  },
);
const mockUpdateActiveOfflineProfile = jest.fn(
  async (
    displayName: string | null,
    username: string | null,
    email: string | null,
    avatarPresetId: string | null,
    customAvatarUri: string | null,
  ) => {
    const rec = vaultFileState.accounts.find(
      a => a.accountId === vaultFileState.activeAccountId,
    );
    if (!rec) throw new Error('No signed-in offline account is active.');
    if (displayName) rec.displayName = displayName;
    if (username) rec.username = username.toLowerCase();
    if (email !== null) rec.email = email;
    if (avatarPresetId) rec.avatarPresetId = avatarPresetId;
    if (customAvatarUri !== null) rec.customAvatarUri = customAvatarUri;
    return toPublicState();
  },
);
const mockChangeOfflineAccountPassword = jest.fn(
  async (currentPassword: string, newPassword: string) => {
    const rec = vaultFileState.accounts.find(
      a => a.accountId === vaultFileState.activeAccountId,
    );
    if (!rec) throw new Error('No active account.');
    if (pbkdf2Hex(currentPassword, rec.saltHex) !== rec.hashHex) {
      throw new Error('Current password is incorrect.');
    }
    const nextSalt = crypto.randomBytes(16).toString('hex');
    rec.saltHex = nextSalt;
    rec.hashHex = pbkdf2Hex(newPassword, nextSalt);
    return true;
  },
);
const mockDeleteOfflineAccount = jest.fn(
  async (accountId: string, password: string) => {
    const idx = vaultFileState.accounts.findIndex(a => a.accountId === accountId);
    if (idx === -1) throw new Error('Account missing.');
    const rec = vaultFileState.accounts[idx];
    if (pbkdf2Hex(password, rec.saltHex) !== rec.hashHex) {
      throw new Error('Incorrect password. Account was not deleted.');
    }
    vaultFileState.accounts.splice(idx, 1);
    if (vaultFileState.activeAccountId === accountId) {
      vaultFileState.activeAccountId = null;
    }
    return toPublicState();
  },
);
const mockSignOutVault = jest.fn(async () => {
  vaultFileState.activeAccountId = null;
  return toPublicState();
});

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  NativeModules: {
    AccountVault: {
      getVaultState: (...args: any[]) =>
        mockGetVaultState(...(args as [])),
      createOfflineAccount: (...args: any[]) =>
        mockCreateOfflineAccount(...(args as [any, any, any, any, any])),
      signInOfflineAccount: (...args: any[]) =>
        mockSignInOfflineAccount(...(args as [any, any])),
      updateActiveOfflineProfile: (...args: any[]) =>
        mockUpdateActiveOfflineProfile(...(args as [any, any, any, any, any])),
      changeOfflineAccountPassword: (...args: any[]) =>
        mockChangeOfflineAccountPassword(...(args as [any, any])),
      deleteOfflineAccount: (...args: any[]) =>
        mockDeleteOfflineAccount(...(args as [any, any])),
      signOut: (...args: any[]) => mockSignOutVault(...(args as [])),
    },
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {version: '5.5.0', extra: {}}},
}));

jest.mock('../src/lib/tv', () => ({isTV: false}));

jest.mock('../src/lib/storage/StorageService', () => ({
  mainStorage: {
    getString: (k: string) => mockMmkv.get(k) ?? '',
    setString: (k: string, v: string) => {
      if (!v) mockMmkv.delete(k);
      else mockMmkv.set(k, v);
    },
    delete: (k: string) => mockMmkv.delete(k),
  },
}));

import {useAccountStore} from '../src/lib/zustand/accountStore';
import {buildDeviceRecords} from '../src/lib/account/accountService';
import {isValidAccountId} from '../src/lib/account/accountVault';
import {
  CloudBackendUnavailableError,
  isOnlineBackendConfigured,
} from '../src/lib/account/onlineContract';

describe('Objective 2 — Hybrid Account Store & Vault Security', () => {
  beforeEach(async () => {
    mockMmkv.clear();
    vaultFileState = {activeAccountId: null, accounts: []};
    jest.clearAllMocks();
    await useAccountStore.getState().hydrateAccountSession();
  });

  it('starts in Guest Mode without fake entitlements or an Account ID', () => {
    const state = useAccountStore.getState();
    expect(state.profile.authMode).toBe('guest');
    expect(state.profile.accountId).toBeNull();
    expect(state.profile.isCloudBacked).toBe(false);
    expect(state.membership.isEntitled).toBe(false);
    expect(state.membership.serverVerified).toBe(false);
  });

  it('creates an offline account with unique Account ID, seals secrets away from MMKV, and survives restart', async () => {
    const created = await useAccountStore.getState().createOfflineAccount({
      displayName: 'Rafiq Hasan',
      username: 'Rafiq_99',
      email: 'rafiq@example.com',
      password: 'StrongPassword123',
    });

    expect(created.authMode).toBe('offline_local');
    expect(created.accountId).toBeTruthy();
    expect(isValidAccountId(created.accountId)).toBe(true);
    expect(created.syncStatus).toBe('local_only');
    expect(created.isCloudBacked).toBe(false);
    expect(created.id).toBe(created.accountId);

    // Public MMKV mirror contains display identity, NEVER plaintext password/salt/hash
    const mmkvDump = Array.from(mockMmkv.values()).join(' ');
    expect(mmkvDump).toContain(created.accountId!);
    expect(mmkvDump).not.toContain('StrongPassword123');
    expect(mmkvDump).not.toContain('passwordHash');
    expect(mmkvDump).not.toContain('saltHex');

    // Simulate app restart: Zustand store reset + re-hydrate from native encrypted vault
    useAccountStore.setState({
      profile: {
        ...created,
        authMode: 'guest',
        id: 'guest_local',
        accountId: null,
        displayName: 'Guest Viewer',
      },
      localAccounts: [],
      vaultReady: false,
    });
    await useAccountStore.getState().hydrateAccountSession();

    const restored = useAccountStore.getState().profile;
    expect(restored.authMode).toBe('offline_local');
    expect(restored.accountId).toBe(created.accountId);
    expect(restored.username).toBe('rafiq_99');
  });

  it('enforces real credential verification on login, supports logout, password update & deletion', async () => {
    const created = await useAccountStore.getState().createOfflineAccount({
      displayName: 'Tariq Viewer',
      username: 'tariq_hd',
      password: 'CorrectPass99',
    });

    // Wrong password on login after logout must reject & keep Guest Mode active
    await useAccountStore.getState().signOutToGuest();
    expect(useAccountStore.getState().profile.authMode).toBe('guest');
    expect(useAccountStore.getState().localAccounts).toHaveLength(1);

    await expect(
      useAccountStore.getState().signInOfflineAccount(created.accountId!, 'WrongPass'),
    ).rejects.toThrow(/Incorrect password/);
    expect(useAccountStore.getState().profile.authMode).toBe('guest');

    // Login using Account ID works cleanly
    const relogged = await useAccountStore
      .getState()
      .signInOfflineAccount(created.accountId!, 'CorrectPass99');
    expect(relogged.accountId).toBe(created.accountId);

    // Profile update & password change preserve same stable Account ID
    const updated = await useAccountStore.getState().updateProfile({
      displayName: 'Tariq Ultra',
      avatarPresetId: 'gold_premiere',
    });
    expect(updated.accountId).toBe(created.accountId);
    expect(updated.displayName).toBe('Tariq Ultra');

    await useAccountStore
      .getState()
      .changeOfflinePassword('CorrectPass99', 'NewPass456');
    await useAccountStore.getState().signOutToGuest();
    await expect(
      useAccountStore.getState().signInOfflineAccount('@tariq_hd', 'CorrectPass99'),
    ).rejects.toThrow(/Incorrect password/);
    const signedWithNew = await useAccountStore
      .getState()
      .signInOfflineAccount('@tariq_hd', 'NewPass456');
    expect(signedWithNew.accountId).toBe(created.accountId);

    // Deleting offline account removes it from vault & returns cleanly to Guest
    await useAccountStore
      .getState()
      .deleteOfflineAccount(created.accountId!, 'NewPass456');
    expect(useAccountStore.getState().profile.authMode).toBe('guest');
    expect(useAccountStore.getState().localAccounts).toHaveLength(0);
  });

  it('does not mint fake online sessions or merge Device Activation with Account ID', async () => {
    expect(isOnlineBackendConfigured()).toBe(false);
    await expect(
      useAccountStore.getState().signInOnlineAccount('user@example.com', 'pass123'),
    ).rejects.toThrow(CloudBackendUnavailableError);
    expect(useAccountStore.getState().profile.authMode).toBe('guest');

    const deviceList = buildDeviceRecords({
      deviceLabel: 'Pixel 8 Pro',
      shortDeviceId: '42E0078E',
      activated: true,
      isSignedIn: true,
      isCloudBacked: false,
    });
    expect(deviceList).toHaveLength(1);
    expect(deviceList[0].shortDeviceId).toBe('42E0078E');
    expect(deviceList[0].activationStateLabel).toBe('Offline ECDSA Activated');
  });
});
