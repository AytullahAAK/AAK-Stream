/**
 * Soft Android ripple / press tint color (~7-8% opacity) so taps give gentle
 * glass feedback instead of a harsh bright white rectangular flash.
 */
export const rippleColor = (color: string): string => {
  if (!color || color === 'transparent') return 'transparent';
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(trimmed);
  if (hexMatch) return `#${hexMatch[1]}12`;
  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, 0.08)`;
  }
  return trimmed;
};
