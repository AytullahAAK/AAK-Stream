import {NativeModules, Platform} from 'react-native';
import {create} from 'zustand';
import {parseActivationCodeSyntax} from './codec';

export interface DeviceActivationStatus {
  activated: boolean;
  requestCode: string;
  shortDeviceId: string;
  deviceLabel: string;
  tierFlags: number;
  issuedDays?: number;
  issuedDateIso?: string | null;
}

interface NativeDeviceActivationModule {
  getActivationStatus(): Promise<DeviceActivationStatus>;
  activateWithCode(rawCode: string): Promise<DeviceActivationStatus>;
}

const nativeActivation = NativeModules.DeviceActivation as
  | NativeDeviceActivationModule
  | undefined;

const isJestTestEnv = (): boolean =>
  typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

export interface ActivationStoreState {
  checking: boolean;
  submitting: boolean;
  activated: boolean;
  requestCode: string;
  shortDeviceId: string;
  deviceLabel: string;
  tierFlags: number;
  issuedDateIso: string | null;
  errorMessage: string | null;
  refreshStatus: () => Promise<DeviceActivationStatus>;
  activateWithCode: (code: string) => Promise<DeviceActivationStatus>;
}

const initialActivatedDefault =
  isJestTestEnv() && !nativeActivation && Platform.OS !== 'web';

export const useActivationStore = create<ActivationStoreState>((set, get) => ({
  checking: !initialActivatedDefault,
  submitting: false,
  activated: initialActivatedDefault,
  requestCode: '',
  shortDeviceId: '',
  deviceLabel: '',
  tierFlags: 0,
  issuedDateIso: null,
  errorMessage: null,

  refreshStatus: async () => {
    if (!nativeActivation) {
      if (isJestTestEnv()) {
        const mockStatus: DeviceActivationStatus = {
          activated: true,
          requestCode: 'AAKR-TEST-JEST-0000',
          shortDeviceId: 'JESTTEST',
          deviceLabel: 'Jest Test Runner',
          tierFlags: 1,
          issuedDateIso: '2026-01-01',
        };
        set({
          checking: false,
          activated: true,
          requestCode: mockStatus.requestCode,
          shortDeviceId: mockStatus.shortDeviceId,
          deviceLabel: mockStatus.deviceLabel,
          tierFlags: mockStatus.tierFlags,
          issuedDateIso: mockStatus.issuedDateIso ?? null,
          errorMessage: null,
        });
        return mockStatus;
      }

      const unavailable: DeviceActivationStatus = {
        activated: false,
        requestCode: '',
        shortDeviceId: 'UNAVAILABLE',
        deviceLabel: Platform.OS,
        tierFlags: 0,
        issuedDateIso: null,
      };
      set({
        checking: false,
        activated: false,
        requestCode: '',
        shortDeviceId: 'UNAVAILABLE',
        deviceLabel: Platform.OS,
        tierFlags: 0,
        issuedDateIso: null,
        errorMessage:
          'Native security module unavailable. Rebuild the Android app with native modules.',
      });
      return unavailable;
    }

    set({checking: !get().activated, errorMessage: null});
    try {
      const status = await nativeActivation.getActivationStatus();
      set({
        checking: false,
        activated: Boolean(status?.activated),
        requestCode: status?.requestCode ?? '',
        shortDeviceId: status?.shortDeviceId ?? '',
        deviceLabel: status?.deviceLabel ?? '',
        tierFlags: Number(status?.tierFlags ?? 0),
        issuedDateIso: status?.issuedDateIso ?? null,
        errorMessage: null,
      });
      return status;
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Could not verify device activation status.';
      set({
        checking: false,
        activated: false,
        errorMessage: msg,
      });
      throw error;
    }
  },

  activateWithCode: async (rawCode: string) => {
    parseActivationCodeSyntax(rawCode);

    if (!nativeActivation) {
      throw new Error('Device activation requires the native Android module.');
    }

    set({submitting: true, errorMessage: null});
    try {
      const status = await nativeActivation.activateWithCode(rawCode.trim());
      set({
        checking: false,
        submitting: false,
        activated: Boolean(status?.activated),
        requestCode: status?.requestCode ?? get().requestCode,
        shortDeviceId: status?.shortDeviceId ?? get().shortDeviceId,
        deviceLabel: status?.deviceLabel ?? get().deviceLabel,
        tierFlags: Number(status?.tierFlags ?? 0),
        issuedDateIso: status?.issuedDateIso ?? null,
        errorMessage: null,
      });
      return status;
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Activation failed. Check that this code matches this device.';
      set({
        submitting: false,
        errorMessage: msg,
      });
      throw new Error(msg);
    }
  },
}));
