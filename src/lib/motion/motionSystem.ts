/**
 * Unified Motion System for AAK Stream navigation, modals, popups, and sheets.
 * Tuned for 60/90/120Hz Android displays with Reduced Motion support.
 */

export const MOTION_DURATIONS = {
  instant: 0,
  reduced: 110,
  fast: 140,
  player: 180,
  standard: 200,
  popup: 200,
  sheet: 240,
} as const;

export const MOTION_EASING_CURVES = {
  /** Smooth deceleration curve for entrances and popups. */
  standard: [0.22, 1, 0.36, 1] as const,
  /** Crisp acceleration curve for dismissals. */
  exit: [0.4, 0, 1, 1] as const,
} as const;

export const MOTION_SPRINGS = {
  popup: {
    damping: 22,
    mass: 0.72,
    restDisplacementThreshold: 0.015,
    restSpeedThreshold: 0.08,
    stiffness: 310,
  },
  sheet: {
    damping: 24,
    mass: 0.8,
    restDisplacementThreshold: 0.015,
    restSpeedThreshold: 0.08,
    stiffness: 280,
  },
  snappy: {
    damping: 26,
    mass: 0.7,
    restDisplacementThreshold: 0.015,
    restSpeedThreshold: 0.08,
    stiffness: 360,
  },
} as const;

/** Native-stack screen options for standard hierarchical push/pop screens. */
export function getStackScreenOptions(reducedMotion = false) {
  return {
    headerShown: false,
    animation: reducedMotion ? ('fade' as const) : ('slide_from_right' as const),
    animationDuration: reducedMotion
      ? MOTION_DURATIONS.reduced
      : MOTION_DURATIONS.standard,
    freezeOnBlur: false,
    gestureEnabled: true,
  } as const;
}

/** Native-stack transition options for full-screen video playback. */
export function getPlayerTransitionOptions(reducedMotion = false) {
  return {
    animation: reducedMotion ? ('none' as const) : ('fade' as const),
    animationDuration: reducedMotion
      ? MOTION_DURATIONS.instant
      : MOTION_DURATIONS.player,
  } as const;
}

/** Tab navigator transition animation respecting TV and reduced motion. */
export function getTabTransitionAnimation(
  isTVDevice: boolean,
  reducedMotion = false,
): 'none' | 'shift' | 'fade' {
  if (reducedMotion) return 'none';
  return isTVDevice ? 'shift' : 'fade';
}

/** Popup timing duration respecting reduced motion. */
export function getPopupTimingDuration(reducedMotion = false): number {
  return reducedMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.popup;
}
