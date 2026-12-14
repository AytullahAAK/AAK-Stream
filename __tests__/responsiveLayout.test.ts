import {
  getAdaptiveHeroHeight,
  getAdaptiveModalSize,
  getAdaptiveTabBarWidth,
  getDeviceLayoutInfo,
  getViewportUiScale,
  scaleValue,
} from '../src/lib/layout/responsive';

describe('Responsive Layout Helpers', () => {
  it('classifies compact phones, standard phones, landscape, and tablets', () => {
    expect(getDeviceLayoutInfo(320, 568)).toMatchObject({
      isCompactPhone: true,
      isLandscape: false,
      isTablet: false,
    });
    expect(getDeviceLayoutInfo(390, 844)).toMatchObject({
      isCompactPhone: false,
      isLandscape: false,
      isTablet: false,
    });
    expect(getDeviceLayoutInfo(844, 390)).toMatchObject({
      isCompactPhone: false,
      isLandscape: true,
      isTablet: false,
    });
    expect(getDeviceLayoutInfo(800, 1280)).toMatchObject({
      isCompactPhone: false,
      isLandscape: false,
      isTablet: true,
      contentMaxWidth: 720,
    });
  });

  it('clamps tab bar width so 5 tabs never overflow 320dp and 360dp phones', () => {
    expect(getAdaptiveTabBarWidth(320, 5, 6, 16, 16)).toBe(288);
    expect(getAdaptiveTabBarWidth(360, 5, 6, 16, 16)).toBe(328);
    expect(getAdaptiveTabBarWidth(412, 5, 6, 16, 16)).toBe(352);
  });

  it('keeps hero height bounded on landscape phones and portrait screens', () => {
    expect(getAdaptiveHeroHeight(360, 640, false, 520)).toBe(380);
    expect(getAdaptiveHeroHeight(412, 915, false, 520)).toBe(540);
    expect(getAdaptiveHeroHeight(800, 360, false, 520)).toBe(281);
    expect(getAdaptiveHeroHeight(1920, 1080, true, 520)).toBe(440);
  });

  it('clamps modal dimensions within compact and landscape viewports', () => {
    expect(getAdaptiveModalSize(320, 568, 404, 640)).toEqual({
      width: 288,
      maxHeight: 520,
    });
    expect(getAdaptiveModalSize(800, 360, 404, 640)).toEqual({
      width: 404,
      maxHeight: 312,
    });
  });

  it('computes bounded viewport UI scale and integer scaled dimensions', () => {
    const compactScale = getViewportUiScale(320, 568);
    const baselineScale = getViewportUiScale(390, 844);
    const tabletScale = getViewportUiScale(800, 1280);
    expect(compactScale).toBeGreaterThanOrEqual(0.88);
    expect(compactScale).toBeLessThan(baselineScale);
    expect(baselineScale).toBe(1);
    expect(tabletScale).toBeGreaterThan(1);
    expect(tabletScale).toBeLessThanOrEqual(1.14);
    expect(scaleValue(48, compactScale)).toBeGreaterThanOrEqual(42);
    expect(scaleValue(48, tabletScale)).toBeGreaterThanOrEqual(52);
  });
});
