import {beforeEach, describe, expect, it, jest} from '@jest/globals';

const mockEmitListeners = new Map<string, Array<(payload: any) => void>>();
const mockGetState = jest.fn(async () => ({
  refreshRate: 120,
  supportedRefreshRates: [60, 90, 120],
  isHighRefreshCapable: true,
  isPowerSaveMode: false,
  thermalStatus: 0,
  thermalLabel: 'none',
  isLowRamDevice: false,
  heapUsedMB: 42,
  heapMaxMB: 256,
  availMemMB: 2400,
  totalRamMB: 6144,
  lowMemory: false,
}));

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  NativeModules: {
    VegaPerformance: {
      getConstants: () => ({
        refreshRate: 120,
        supportedRefreshRates: [60, 90, 120],
        isHighRefreshCapable: true,
        isPowerSaveMode: false,
        thermalStatus: 0,
        thermalLabel: 'none',
        isLowRamDevice: false,
      }),
      getState: () => mockGetState(),
    },
  },
  DeviceEventEmitter: {
    addListener: jest.fn((event: string, cb: (payload: any) => void) => {
      const list = mockEmitListeners.get(event) || [];
      list.push(cb);
      mockEmitListeners.set(event, list);
      return {
        remove: () => {
          const current = mockEmitListeners.get(event) || [];
          mockEmitListeners.set(
            event,
            current.filter(fn => fn !== cb),
          );
        },
      };
    }),
  },
}));

const mockRemoveQuery = jest.fn();
jest.mock('../src/lib/client', () => ({
  queryClient: {
    getQueryCache: () => ({
      getAll: () => [
        {getObserversCount: () => 1, state: {status: 'success'}},
        {getObserversCount: () => 0, state: {status: 'error'}},
      ],
      remove: (...args: any[]) => mockRemoveQuery(...args),
    }),
  },
}));

import {
  computeAdaptivePolicy,
  initAdaptivePerformanceMonitoring,
  useAdaptivePerformanceStore,
} from '../src/lib/performance/adaptivePerformance';

describe('adaptivePerformance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEmitListeners.clear();
    useAdaptivePerformanceStore.getState().setOverride('auto');
  });

  it('keeps high tier enabled on nominal 120Hz devices', () => {
    const policy = computeAdaptivePolicy({
      refreshRate: 120,
      supportedRefreshRates: [60, 90, 120],
      isHighRefreshCapable: true,
      isPowerSaveMode: false,
      thermalStatus: 0,
      thermalLabel: 'none',
      isLowRamDevice: false,
      availMemMB: 2400,
    });
    expect(policy.tier).toBe('high');
    expect(policy.enableLiveBlur).toBe(true);
    expect(policy.enableAmbientAnimation).toBe(true);
    expect(policy.pauseAmbientVideo).toBe(false);
    expect(policy.drawDistanceScale).toBe(1);
  });

  it('drops into balanced tier on moderate thermals or low available RAM', () => {
    const thermalPolicy = computeAdaptivePolicy({
      refreshRate: 120,
      supportedRefreshRates: [60, 120],
      isHighRefreshCapable: true,
      isPowerSaveMode: false,
      thermalStatus: 2,
      thermalLabel: 'moderate',
      isLowRamDevice: false,
      availMemMB: 2000,
    });
    expect(thermalPolicy.tier).toBe('balanced');
    expect(thermalPolicy.enableLiveBlur).toBe(false);
    expect(thermalPolicy.enableAmbientAnimation).toBe(true);

    const lowAvailMem = computeAdaptivePolicy({
      refreshRate: 60,
      supportedRefreshRates: [60],
      isHighRefreshCapable: false,
      isPowerSaveMode: false,
      thermalStatus: 0,
      thermalLabel: 'none',
      isLowRamDevice: false,
      availMemMB: 512,
    });
    expect(lowAvailMem.tier).toBe('balanced');
    expect(lowAvailMem.drawDistanceScale).toBe(0.75);

    const midTier60Hz = computeAdaptivePolicy({
      refreshRate: 60,
      supportedRefreshRates: [60],
      isHighRefreshCapable: false,
      isPowerSaveMode: false,
      thermalStatus: 0,
      thermalLabel: 'none',
      isLowRamDevice: false,
      availMemMB: 1300,
      totalRamMB: 3912,
    });
    expect(midTier60Hz.tier).toBe('balanced');
    expect(midTier60Hz.enableLiveBlur).toBe(true);
  });

  it('enters low tier in power-save, severe thermal, or Android Go low-RAM', () => {
    const batteryPolicy = computeAdaptivePolicy({
      refreshRate: 60,
      supportedRefreshRates: [60],
      isHighRefreshCapable: false,
      isPowerSaveMode: true,
      thermalStatus: 0,
      thermalLabel: 'none',
      isLowRamDevice: false,
    });
    expect(batteryPolicy.tier).toBe('low');
    expect(batteryPolicy.enableLiveBlur).toBe(false);
    expect(batteryPolicy.enableAmbientAnimation).toBe(false);
    expect(batteryPolicy.pauseAmbientVideo).toBe(true);
    expect(batteryPolicy.skipStartupWarmup).toBe(true);
  });

  it('subscribes to native events and trims inactive queries on memory pressure', () => {
    const cleanup = initAdaptivePerformanceMonitoring();
    const pressureListeners =
      mockEmitListeners.get('onVegaMemoryPressure') || [];
    expect(pressureListeners).toHaveLength(1);

    pressureListeners[0]({level: 15});
    expect(useAdaptivePerformanceStore.getState().memoryTrimsCount).toBe(1);
    expect(mockRemoveQuery).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
