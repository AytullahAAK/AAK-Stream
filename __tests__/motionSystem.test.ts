import {
  getPlayerTransitionOptions,
  getPopupTimingDuration,
  getStackScreenOptions,
  getTabTransitionAnimation,
  MOTION_DURATIONS,
  MOTION_SPRINGS,
} from '../src/lib/motion/motionSystem';

describe('Unified Motion System', () => {
  it('provides standard hierarchical stack options and reduced-motion fallback', () => {
    const normal = getStackScreenOptions(false);
    expect(normal.animation).toBe('slide_from_right');
    expect(normal.animationDuration).toBe(MOTION_DURATIONS.standard);
    expect(normal.freezeOnBlur).toBe(false);
    expect(normal.gestureEnabled).toBe(true);

    const reduced = getStackScreenOptions(true);
    expect(reduced.animation).toBe('fade');
    expect(reduced.animationDuration).toBe(MOTION_DURATIONS.reduced);
  });

  it('provides fade transition for full-screen Player and none under reduced motion', () => {
    expect(getPlayerTransitionOptions(false)).toEqual({
      animation: 'fade',
      animationDuration: MOTION_DURATIONS.player,
    });
    expect(getPlayerTransitionOptions(true)).toEqual({
      animation: 'none',
      animationDuration: MOTION_DURATIONS.instant,
    });
  });

  it('adapts tab transitions for TV, phone, and reduced motion', () => {
    expect(getTabTransitionAnimation(false, false)).toBe('fade');
    expect(getTabTransitionAnimation(true, false)).toBe('shift');
    expect(getTabTransitionAnimation(false, true)).toBe('none');
    expect(getTabTransitionAnimation(true, true)).toBe('none');
  });

  it('exposes consistent spring and popup durations', () => {
    expect(MOTION_SPRINGS.popup.stiffness).toBe(310);
    expect(getPopupTimingDuration(false)).toBe(MOTION_DURATIONS.popup);
    expect(getPopupTimingDuration(true)).toBe(MOTION_DURATIONS.reduced);
  });
});
