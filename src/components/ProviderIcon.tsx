import React, {memo, useCallback, useMemo, useState} from 'react';
import {Image, View} from 'react-native';
import AppText from './ui/Text';

interface ProviderIconProps {
  uri?: string;
  name: string;
  size?: number;
  /** Tile behind the letter fallback only; a logo has no tile of its own. */
  background: string;
  /** Colour of the letter fallback. */
  color: string;
}

/**
 * Provider logo in a fixed rounded square. Logos come in any shape, size and
 * format (png, webp, jpg, some with transparent edges), so the image always
 * fills the same square and is clipped to its corners. A missing or broken
 * logo shows the provider's first letter on a faint tile of the same size, so
 * every row lines up.
 */
const IMAGE_FILL_STYLE = {height: '100%', width: '100%'} as const;
const failedIconUris = new Set<string>();

const ProviderIcon = ({
  uri,
  name,
  size = 32,
  background,
  color,
}: ProviderIconProps) => {
  const [failed, setFailed] = useState<boolean>(() =>
    Boolean(uri && failedIconUris.has(uri)),
  );
  const showImage = Boolean(uri) && !failed && !failedIconUris.has(uri!);
  const handleError = useCallback(() => {
    if (uri) {
      failedIconUris.add(uri);
      setFailed(true);
    }
  }, [uri]);

  const imageSource = useMemo(() => (uri ? {uri} : undefined), [uri]);
  const containerStyle = useMemo(
    () => ({
      alignItems: 'center' as const,
      backgroundColor: showImage ? 'transparent' : background,
      borderRadius: Math.round(size * 0.3),
      height: size,
      justifyContent: 'center' as const,
      overflow: 'hidden' as const,
      width: size,
    }),
    [background, showImage, size],
  );
  const fallbackTextStyle = useMemo(
    () => ({
      color,
      fontSize: Math.round(size * 0.45),
      fontWeight: '700' as const,
    }),
    [color, size],
  );

  return (
    <View style={containerStyle}>
      {showImage && imageSource ? (
        <Image
          source={imageSource}
          style={IMAGE_FILL_STYLE}
          resizeMode="cover"
          fadeDuration={0}
          onError={handleError}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <AppText role="labelLargeEmphasized" style={fallbackTextStyle}>
          {(name.trim()[0] || '?').toUpperCase()}
        </AppText>
      )}
    </View>
  );
};

export default memo(ProviderIcon);
