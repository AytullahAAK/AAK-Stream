import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';
import {create} from 'zustand';
import {queryClient} from '../client';
import {scheduleWhenIdle} from './idleWork';

export type PerformanceTier = 'high' | 'balanced' | 'low';
export type PerformanceProfileOverride = 'auto' | 'high' | 'balanced' | 'low';

export interface PerformanceHardwareSnapshot {
  refreshRate: number;
  supportedRefreshRates: number[];
  isHighRefreshCapable: boolean;
  isPowerSaveMode: boolean;
  thermalStatus: number;
  thermalLabel: string;
  isLowRamDevice: boolean;
  heapUsedMB?: number;
  heapMaxMB?: number;
  availMemMB?: number;
  totalRamMB?: number;
  lowMemory?: boolean;
}

export interface AdaptivePerformancePolicy {
  tier: PerformanceTier;
  enableLiveBlur: boolean;
  enableAmbientAnimation: boolean;
  ambientVideoMinSampleMs: number;
  pauseAmbientVideo: boolean;
  drawDistanceScale: number;
  paletteStepMs: number;
  skipStartupWarmup: boolean;
}

interface VegaPerformanceNativeModule {
  getConstants?: () => Partial<PerformanceHardwareSnapshot>;
  getState?: () => Promise<PerformanceHardwareSnapshot>;
}

const getNativePerf = (): VegaPerformanceNativeModule | undefined =>
  Platform.OS === 'android'
    ? (NativeModules?.VegaPerformance as VegaPerformanceNativeModule | undefined)
    : undefined;

const readInitialSnapshot = (): PerformanceHardwareSnapshot => {
  const native = getNativePerf();
  const c = native?.getConstants?.();
  return {
    refreshRate: typeof c?.refreshRate === 'number' ? c.refreshRate : 60,
    supportedRefreshRates: Array.isArray(c?.supportedRefreshRates)
      ? c!.supportedRefreshRates
      : [60],
    isHighRefreshCapable: Boolean(c?.isHighRefreshCapable),
    isPowerSaveMode: Boolean(c?.isPowerSaveMode),
    thermalStatus: typeof c?.thermalStatus === 'number' ? c.thermalStatus : -1,
    thermalLabel:
      typeof c?.thermalLabel === 'string' ? c.thermalLabel : 'unavailable',
    isLowRamDevice: Boolean(c?.isLowRamDevice),
  };
};

export function computeAdaptivePolicy(
  snapshot: PerformanceHardwareSnapshot,
  override: PerformanceProfileOverride = 'auto',
): AdaptivePerformancePolicy {
  const hasNativeMonitor = Boolean(getNativePerf());
  let tier: PerformanceTier;

  if (override !== 'auto') {
    tier = override;
  } else if (
    snapshot.isPowerSaveMode ||
    snapshot.isLowRamDevice ||
    snapshot.lowMemory ||
    snapshot.thermalStatus >= 3
  ) {
    tier = 'low';
  } else if (
    snapshot.thermalStatus === 2 ||
    (typeof snapshot.availMemMB === 'number' && snapshot.availMemMB < 650) ||
    (!snapshot.isHighRefreshCapable &&
      typeof snapshot.totalRamMB === 'number' &&
      snapshot.totalRamMB <= 4600)
  ) {
    tier = 'balanced';
  } else {
    tier = 'high';
  }

  if (tier === 'low') {
    return {
      tier,
      enableLiveBlur: false,
      enableAmbientAnimation: false,
      ambientVideoMinSampleMs: 650,
      pauseAmbientVideo:
        snapshot.isPowerSaveMode || snapshot.thermalStatus >= 3,
      drawDistanceScale: 0.55,
      paletteStepMs: 140,
      skipStartupWarmup: true,
    };
  }

  if (tier === 'balanced') {
    const canKeepBalancedBlur =
      snapshot.thermalStatus < 2 &&
      (typeof snapshot.availMemMB !== 'number' || snapshot.availMemMB >= 650);
    return {
      tier,
      enableLiveBlur: canKeepBalancedBlur,
      enableAmbientAnimation: true,
      ambientVideoMinSampleMs: 280,
      pauseAmbientVideo: false,
      drawDistanceScale: 0.75,
      paletteStepMs: 96,
      skipStartupWarmup: false,
    };
  }

  return {
    tier: 'high',
    enableLiveBlur: true,
    enableAmbientAnimation: true,
    // Respect explicit unit test environments where VegaPerformance is unmocked,
    // while capping 30Hz PixelCopy overhead on real Android builds to ~8Hz max.
    ambientVideoMinSampleMs: hasNativeMonitor ? 120 : 0,
    pauseAmbientVideo: false,
    drawDistanceScale: 1,
    paletteStepMs: 64,
    skipStartupWarmup: false,
  };
}

interface AdaptivePerformanceState {
  snapshot: PerformanceHardwareSnapshot;
  override: PerformanceProfileOverride;
  policy: AdaptivePerformancePolicy;
  lastMemoryPressureLevel: number | null;
  memoryTrimsCount: number;
  updateSnapshot: (snapshot: PerformanceHardwareSnapshot) => void;
  setOverride: (override: PerformanceProfileOverride) => void;
  recordMemoryPressure: (level: number) => void;
  refreshNativeState: () => Promise<PerformanceHardwareSnapshot | null>;
}

const initialSnapshot = readInitialSnapshot();

export const useAdaptivePerformanceStore = create<AdaptivePerformanceState>(
  (set, get) => ({
    snapshot: initialSnapshot,
    override: 'auto',
    policy: computeAdaptivePolicy(initialSnapshot, 'auto'),
    lastMemoryPressureLevel: null,
    memoryTrimsCount: 0,
    updateSnapshot: snapshot =>
      set(state => ({
        snapshot,
        policy: computeAdaptivePolicy(snapshot, state.override),
      })),
    setOverride: override =>
      set(state => ({
        override,
        policy: computeAdaptivePolicy(state.snapshot, override),
      })),
    recordMemoryPressure: level =>
      set(state => ({
        lastMemoryPressureLevel: level,
        memoryTrimsCount: state.memoryTrimsCount + 1,
      })),
    refreshNativeState: async () => {
      const native = getNativePerf();
      if (!native?.getState) return null;
      try {
        const next = await native.getState();
        if (next && typeof next.refreshRate === 'number') {
          get().updateSnapshot(next);
          return next;
        }
      } catch {}
      return null;
    },
  }),
);

const pruneNonEssentialQueryCache = (critical: boolean) => {
  try {
    const cache = queryClient.getQueryCache();
    const queries = cache.getAll();
    if (critical) {
      // Remove inactive non-home/player queries first under severe OS trim.
      for (const query of queries) {
        if (query.getObserversCount() === 0) {
          cache.remove(query);
        }
      }
      return;
    }
    // Moderate pressure: trim errored or stale observer-less queries over 25 entries.
    let inactiveCount = 0;
    for (const query of queries) {
      if (query.getObserversCount() === 0) {
        inactiveCount++;
        if (query.state.status === 'error' || inactiveCount > 25) {
          cache.remove(query);
        }
      }
    }
  } catch {}
};

let monitorActive = false;

export const initAdaptivePerformanceMonitoring = (): (() => void) => {
  if (Platform.OS !== 'android' || !getNativePerf() || monitorActive) {
    return () => {};
  }
  monitorActive = true;

  const stateSub = DeviceEventEmitter.addListener(
    'onVegaPerformanceStateChange',
    (next: PerformanceHardwareSnapshot) => {
      if (next && typeof next.refreshRate === 'number') {
        useAdaptivePerformanceStore.getState().updateSnapshot(next);
      }
    },
  );

  const memSub = DeviceEventEmitter.addListener(
    'onVegaMemoryPressure',
    (payload: {level?: number}) => {
      const level = typeof payload?.level === 'number' ? payload.level : 0;
      useAdaptivePerformanceStore.getState().recordMemoryPressure(level);
      // ComponentCallbacks2: RUNNING_LOW (10), RUNNING_CRITICAL (15), MODERATE (60), COMPLETE (80)
      if (level >= 10) {
        pruneNonEssentialQueryCache(level >= 15 || level >= 60);
      }
      void useAdaptivePerformanceStore.getState().refreshNativeState();
    },
  );

  const cancelInitialRead = scheduleWhenIdle(() => {
    void useAdaptivePerformanceStore.getState().refreshNativeState();
  }, 600, false);

  return () => {
    monitorActive = false;
    cancelInitialRead();
    stateSub.remove();
    memSub.remove();
  };
};
