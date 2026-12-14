import {useWindowDimensions} from 'react-native';

/**
 * Shared responsive layout helpers for AAK Stream across compact phones,
 * standard/large phones, landscape orientation, and tablets.
 */

export interface DeviceLayoutInfo {
  readonly isLandscape: boolean;
  readonly isCompactPhone: boolean;
  readonly isTablet: boolean;
  readonly contentMaxWidth: number;
  readonly uiScale: number;
}

/** Baseline 390dp phone viewport so all Android DPIs/resolutions keep uniform proportions. */
const BASELINE_VIEWPORT_WIDTH = 390;

export function getViewportUiScale(width: number, height: number): number {
  const shortest = Math.min(Math.max(0, width), Math.max(0, height));
  if (shortest <= 0) return 1;
  const raw = shortest / BASELINE_VIEWPORT_WIDTH;
  if (shortest >= 600) {
    // Tablets retain comfortable scale without inflating controls linearly.
    return Math.min(1.14, Math.max(1.0, 1 + (raw - 1) * 0.25));
  }
  return Math.min(1.08, Math.max(0.88, 1 + (raw - 1) * 0.45));
}

export function scaleSpacing(value: number, width: number, height: number): number {
  return Math.round(value * getViewportUiScale(width, height));
}

export function getResponsiveGridColumns(width: number, height: number): number {
  const safeW = Math.max(0, width);
  const shortest = Math.min(safeW, Math.max(0, height));
  if (shortest >= 900 || safeW >= 1000) return 5;
  if (shortest >= 600 || safeW >= 680) return 4;
  if (safeW >= 480) return 3;
  return 2;
}

export function getDeviceLayoutInfo(
  width: number,
  height: number,
): DeviceLayoutInfo {
  const safeW = Math.max(0, width);
  const safeH = Math.max(0, height);
  const shortest = Math.min(safeW, safeH);
  const isLandscape = safeW > safeH && safeH > 0;
  const isTablet = shortest >= 600;
  const isCompactPhone = shortest > 0 && shortest < 360;
  const contentMaxWidth = isTablet ? Math.min(720, safeW - 48) : safeW;
  const uiScale = getViewportUiScale(safeW, safeH);

  return {
    isLandscape,
    isCompactPhone,
    isTablet,
    contentMaxWidth,
    uiScale,
  };
}

export function scaleValue(value: number, uiScale: number): number {
  return Math.round(value * uiScale);
}

export function useResponsiveLayout(isTVDevice = false): DeviceLayoutInfo & {
  width: number;
  height: number;
} {
  const {width, height} = useWindowDimensions();
  const info = getDeviceLayoutInfo(width, height);
  return {
    ...info,
    uiScale: isTVDevice ? 1 : info.uiScale,
    width,
    height,
  };
}

/**
 * Computes floating tab bar width so 5 items never overflow narrow 320dp-360dp
 * screens or landscape safe-area cutouts.
 */
export function getAdaptiveTabBarWidth(
  windowWidth: number,
  itemCount: number,
  barPadding: number,
  leftInset: number,
  rightInset: number,
): number {
  const preferred = Math.max(1, itemCount) * 68 + barPadding * 2;
  if (windowWidth <= 0) return preferred;
  const available = Math.max(220, windowWidth - leftInset - rightInset);
  return Math.min(preferred, available);
}

/**
 * Computes adaptive Hero height across portrait, landscape phones, and tablets.
 */
export function getAdaptiveHeroHeight(
  viewportWidth: number,
  viewportHeight: number,
  isTVDevice: boolean,
  defaultHeight: number,
): number {
  if (isTVDevice) return 440;
  if (viewportHeight <= 0) return defaultHeight;
  const isLandscape = viewportWidth > viewportHeight;
  if (isLandscape) {
    return Math.min(420, Math.max(280, Math.round(viewportHeight * 0.78)));
  }
  return Math.min(545, Math.max(380, Math.round(viewportHeight * 0.59)));
}

/**
 * Clamps modal/popup card dimensions cleanly within portrait, landscape, and
 * compact phone viewports.
 */
export function getAdaptiveModalSize(
  windowWidth: number,
  windowHeight: number,
  preferredMaxWidth: number,
  preferredMaxHeight: number,
  horizontalMargin = 32,
  verticalMargin = 48,
): {width: number; maxHeight: number} {
  const safeW = windowWidth > 0 ? windowWidth : preferredMaxWidth + horizontalMargin;
  const safeH = windowHeight > 0 ? windowHeight : preferredMaxHeight + verticalMargin;
  return {
    width: Math.max(240, Math.min(safeW - horizontalMargin, preferredMaxWidth)),
    maxHeight: Math.max(220, Math.min(safeH - verticalMargin, preferredMaxHeight)),
  };
}
