import {create} from 'zustand';
import {mainStorage} from '../storage/StorageService';
import {
  DEFAULT_MEMBERSHIP_STATE,
  GUEST_PROFILE,
  offlineAccountService,
  onlineAccountService,
} from '../account/accountService';
import {isValidAccountId} from '../account/accountVault';
import type {
  AccountProfilePatch,
  MembershipState,
  OfflineAccountCreateInput,
  SavedOfflineAccountSummary,
  UserProfile,
} from '../account/types';

// Stores ONLY non-secret public display metadata (accountId, displayName, username,
// avatarPresetId) so the header renders without flicker on startup before hydrating
// and verifying against the hardware-sealed AccountVault in filesDir.
// Stored outside BACKUP_SETTINGS so restoring backups never carries foreign sessions.
const ACCOUNT_PUBLIC_MIRROR_KEY = 'aak_account_public_mirror_v2';
const LEGACY_DEMO_KEY = 'aak_account_demo_session_v1';

interface PublicProfileMirror {
  profile: UserProfile;
}

const loadInitialPublicProfile = (): UserProfile => {
  try {
    // Discard any legacy unverified demo session cleanly.
    if (mainStorage.getString(LEGACY_DEMO_KEY)) {
      mainStorage.setString(LEGACY_DEMO_KEY, '');
    }
    const raw = mainStorage.getString(ACCOUNT_PUBLIC_MIRROR_KEY);
    if (!raw) return GUEST_PROFILE;
    const parsed = JSON.parse(raw) as PublicProfileMirror;
    const p = parsed?.profile;
    if (
      p &&
      (p.authMode === 'offline_local' || p.authMode === 'online_cloud') &&
      isValidAccountId(p.accountId)
    ) {
      return p;
    }
  } catch {}
  return GUEST_PROFILE;
};

const persistPublicMirror = (profile: UserProfile) => {
  try {
    if (profile.authMode === 'guest' || !profile.accountId) {
      mainStorage.setString(ACCOUNT_PUBLIC_MIRROR_KEY, '');
      return;
    }
    mainStorage.setString(
      ACCOUNT_PUBLIC_MIRROR_KEY,
      JSON.stringify({profile} satisfies PublicProfileMirror),
    );
  } catch {}
};

export interface AccountStoreState {
  profile: UserProfile;
  localAccounts: SavedOfflineAccountSummary[];
  membership: MembershipState;
  vaultReady: boolean;
  vaultAvailable: boolean;
  isSigningIn: boolean;
  hydrateAccountSession: () => Promise<void>;
  createOfflineAccount: (input: OfflineAccountCreateInput) => Promise<UserProfile>;
  signInOfflineAccount: (identifier: string, password: string) => Promise<UserProfile>;
  updateProfile: (patch: AccountProfilePatch) => Promise<UserProfile>;
  changeOfflinePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteOfflineAccount: (accountId: string, password: string) => Promise<void>;
  signInOnlineAccount: (identifier: string, password: string) => Promise<UserProfile>;
  createOnlineAccount: (
    displayName: string,
    email: string,
    password: string,
  ) => Promise<UserProfile>;
  signOutToGuest: () => Promise<void>;
}

export const useAccountStore = create<AccountStoreState>((set, get) => ({
  profile: loadInitialPublicProfile(),
  localAccounts: [],
  membership: DEFAULT_MEMBERSHIP_STATE,
  vaultReady: false,
  vaultAvailable: true,
  isSigningIn: false,

  hydrateAccountSession: async () => {
    try {
      const res = await offlineAccountService.loadVaultSession();
      persistPublicMirror(res.profile);
      set({
        profile: res.profile,
        localAccounts: res.localAccounts,
        membership: DEFAULT_MEMBERSHIP_STATE,
        vaultReady: true,
        vaultAvailable: res.available,
      });
    } catch {
      persistPublicMirror(GUEST_PROFILE);
      set({
        profile: GUEST_PROFILE,
        localAccounts: [],
        membership: DEFAULT_MEMBERSHIP_STATE,
        vaultReady: true,
      });
    }
  },

  createOfflineAccount: async input => {
    set({isSigningIn: true});
    try {
      const res = await offlineAccountService.createOfflineAccount(input);
      persistPublicMirror(res.profile);
      set({
        profile: res.profile,
        localAccounts: res.localAccounts,
        membership: DEFAULT_MEMBERSHIP_STATE,
        vaultReady: true,
        vaultAvailable: true,
        isSigningIn: false,
      });
      return res.profile;
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  signInOfflineAccount: async (identifier, password) => {
    set({isSigningIn: true});
    try {
      const res = await offlineAccountService.signInOfflineAccount(
        identifier,
        password,
      );
      persistPublicMirror(res.profile);
      set({
        profile: res.profile,
        localAccounts: res.localAccounts,
        membership: DEFAULT_MEMBERSHIP_STATE,
        vaultReady: true,
        vaultAvailable: true,
        isSigningIn: false,
      });
      return res.profile;
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  updateProfile: async patch => {
    const current = get().profile;
    if (current.authMode === 'guest') {
      throw new Error('Sign in to an account before updating profile details.');
    }
    const res = await offlineAccountService.updateActiveOfflineProfile(patch);
    persistPublicMirror(res.profile);
    set({
      profile: res.profile,
      localAccounts: res.localAccounts,
    });
    return res.profile;
  },

  changeOfflinePassword: async (currentPassword, newPassword) => {
    const current = get().profile;
    if (current.authMode !== 'offline_local') {
      throw new Error('Local password changes apply only to Offline Accounts.');
    }
    await offlineAccountService.changeOfflinePassword(
      currentPassword,
      newPassword,
    );
  },

  deleteOfflineAccount: async (accountId, password) => {
    const res = await offlineAccountService.deleteOfflineAccount(
      accountId,
      password,
    );
    persistPublicMirror(res.profile);
    set({
      profile: res.profile,
      localAccounts: res.localAccounts,
      membership:
        res.profile.authMode === 'guest'
          ? DEFAULT_MEMBERSHIP_STATE
          : get().membership,
    });
  },

  signInOnlineAccount: async (identifier, password) => {
    set({isSigningIn: true});
    try {
      await onlineAccountService.client.login({
        identifier,
        password,
        device: {
          shortDeviceId: 'UNASSIGNED',
          deviceName: 'Android',
          platform: 'android',
          appVersion: '',
        },
      });
      throw new Error('Online backend is not active yet.');
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  createOnlineAccount: async (displayName, email, password) => {
    set({isSigningIn: true});
    try {
      await onlineAccountService.client.registerAccount({
        displayName,
        email,
        password,
        device: {
          shortDeviceId: 'UNASSIGNED',
          deviceName: 'Android',
          platform: 'android',
          appVersion: '',
        },
      });
      throw new Error('Online backend is not active yet.');
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  signOutToGuest: async () => {
    const res = await offlineAccountService.signOut();
    persistPublicMirror(GUEST_PROFILE);
    set({
      profile: GUEST_PROFILE,
      localAccounts: res.localAccounts,
      membership: DEFAULT_MEMBERSHIP_STATE,
    });
  },
}));

export const useIsAccountSignedIn = () =>
  useAccountStore(state => state.profile.authMode !== 'guest');
