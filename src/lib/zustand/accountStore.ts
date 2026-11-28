import {create} from 'zustand';
import {mainStorage} from '../storage/StorageService';
import {
  DEFAULT_MEMBERSHIP_STATE,
  GUEST_PROFILE,
  localDemoAccountAdapter,
} from '../account/accountService';
import type {MembershipState, UserProfile} from '../account/types';

// Stored outside BACKUP_SETTINGS so cross-device backups stay guest-safe and
// clearing local MMKV resets demo session cleanly back to Guest without
// affecting native AndroidKeyStore Device Activation.
const ACCOUNT_DEMO_STORAGE_KEY = 'aak_account_demo_session_v1';

interface PersistedDemoAccount {
  profile: UserProfile;
}

const loadInitialProfile = (): UserProfile => {
  try {
    const raw = mainStorage.getString(ACCOUNT_DEMO_STORAGE_KEY);
    if (!raw) return GUEST_PROFILE;
    const parsed = JSON.parse(raw) as PersistedDemoAccount;
    if (parsed?.profile?.authMode && parsed.profile.authMode !== 'guest') {
      return parsed.profile;
    }
  } catch {}
  return GUEST_PROFILE;
};

const persistProfile = (profile: UserProfile) => {
  try {
    if (profile.authMode === 'guest') {
      mainStorage.setString(ACCOUNT_DEMO_STORAGE_KEY, '');
      return;
    }
    mainStorage.setString(
      ACCOUNT_DEMO_STORAGE_KEY,
      JSON.stringify({profile} satisfies PersistedDemoAccount),
    );
  } catch {}
};

export interface AccountStoreState {
  profile: UserProfile;
  membership: MembershipState;
  isSigningIn: boolean;
  signInDemoEmail: (email: string, password: string) => Promise<UserProfile>;
  signInDemoGoogle: () => Promise<UserProfile>;
  createDemoAccount: (
    displayName: string,
    email: string,
    password: string,
  ) => Promise<UserProfile>;
  updateDemoProfile: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'username' | 'avatarPresetId'>>,
  ) => Promise<UserProfile>;
  signOutToGuest: () => Promise<void>;
}

export const useAccountStore = create<AccountStoreState>((set, get) => ({
  profile: loadInitialProfile(),
  membership: DEFAULT_MEMBERSHIP_STATE,
  isSigningIn: false,

  signInDemoEmail: async (email: string, password: string) => {
    set({isSigningIn: true});
    try {
      const profile = await localDemoAccountAdapter.signInWithEmail(email, password);
      persistProfile(profile);
      set({profile, membership: DEFAULT_MEMBERSHIP_STATE, isSigningIn: false});
      return profile;
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  signInDemoGoogle: async () => {
    set({isSigningIn: true});
    try {
      const profile = await localDemoAccountAdapter.signInWithGoogle();
      persistProfile(profile);
      set({profile, membership: DEFAULT_MEMBERSHIP_STATE, isSigningIn: false});
      return profile;
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  createDemoAccount: async (
    displayName: string,
    email: string,
    password: string,
  ) => {
    set({isSigningIn: true});
    try {
      const profile = await localDemoAccountAdapter.createAccount(
        displayName,
        email,
        password,
      );
      persistProfile(profile);
      set({profile, membership: DEFAULT_MEMBERSHIP_STATE, isSigningIn: false});
      return profile;
    } catch (error) {
      set({isSigningIn: false});
      throw error;
    }
  },

  updateDemoProfile: async patch => {
    const updated = await localDemoAccountAdapter.updateProfile(
      get().profile,
      patch,
    );
    persistProfile(updated);
    set({profile: updated});
    return updated;
  },

  signOutToGuest: async () => {
    await localDemoAccountAdapter.signOut();
    persistProfile(GUEST_PROFILE);
    set({
      profile: GUEST_PROFILE,
      membership: DEFAULT_MEMBERSHIP_STATE,
    });
  },
}));

export const useIsAccountSignedIn = () =>
  useAccountStore(state => state.profile.authMode !== 'guest');
