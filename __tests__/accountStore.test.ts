jest.mock('../src/lib/tv', () => ({isTV: false}));

jest.mock('../src/lib/storage/StorageService', () => {
  const mem = new Map<string, string>();
  return {
    mainStorage: {
      getString: (k: string) => mem.get(k) ?? '',
      setString: (k: string, v: string) => {
        if (!v) mem.delete(k);
        else mem.set(k, v);
      },
      removeItem: (k: string) => mem.delete(k),
    },
  };
});

import {useAccountStore} from '../src/lib/zustand/accountStore';
import {buildDeviceRecords} from '../src/lib/account/accountService';

describe('AAK Account Store (Demo Preview & Guest Isolation)', () => {
  beforeEach(async () => {
    await useAccountStore.getState().signOutToGuest();
  });

  it('starts in Guest mode without fake premium entitlements', () => {
    const state = useAccountStore.getState();
    expect(state.profile.authMode).toBe('guest');
    expect(state.membership.tier).toBe('free');
    expect(state.membership.isEntitled).toBe(false);
  });

  it('supports demo email login, profile updates, and sign-out back to Guest mode', async () => {
    const store = useAccountStore.getState();
    const signedIn = await store.signInDemoEmail('cinema.fan@example.com', 'secret123');
    expect(signedIn.authMode).toBe('demo_email');
    expect(signedIn.isDemoSession).toBe(true);
    expect(useAccountStore.getState().membership.isEntitled).toBe(false);

    const updated = await useAccountStore.getState().updateDemoProfile({
      displayName: 'Rafiq Cinema',
      username: 'Rafiq_99',
      avatarPresetId: 'gold_premiere',
    });
    expect(updated.displayName).toBe('Rafiq Cinema');
    expect(updated.username).toBe('rafiq_99');
    expect(updated.avatarPresetId).toBe('gold_premiere');

    await useAccountStore.getState().signOutToGuest();
    expect(useAccountStore.getState().profile.authMode).toBe('guest');
  });

  it('supports Google demo preview and shows honest device records', async () => {
    const profile = await useAccountStore.getState().signInDemoGoogle();
    expect(profile.authMode).toBe('demo_google');

    const guestDevices = buildDeviceRecords({
      deviceLabel: 'Pixel 8',
      shortDeviceId: 'ABCD1234',
      activated: true,
      isSignedIn: false,
    });
    expect(guestDevices).toHaveLength(1);
    expect(guestDevices[0].isCurrentDevice).toBe(true);
    expect(guestDevices[0].activationStateLabel).toContain('Activated');
  });
});
