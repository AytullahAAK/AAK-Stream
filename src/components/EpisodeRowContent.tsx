import EpisodeThumbnail from './EpisodeThumbnail';
import React, {memo, useCallback, useState} from 'react';
import {Pressable, View} from 'react-native';
import Text from './ui/Text';
import {isTV} from '../lib/tv';

type EpisodeRowContentProps = {
  title: string;
  description?: string;
  image?: string;
  thumbnail?: React.ReactNode;
  accentColor: string;
  textColor: string;
  mutedTextColor: string;
  statusLabel?: string;
  onShowDetailsPressIn?: () => void;
  onShowDetails?: () => void;
};

export const getValidImageUri = (image?: string): string | undefined => {
  const value = image?.trim();
  return value && /^https?:\/\//i.test(value) ? value : undefined;
};

export const hasEpisodeMetadata = ({
  description,
  image,
}: Pick<EpisodeRowContentProps, 'description' | 'image'>): boolean =>
  Boolean(description?.trim() || getValidImageUri(image));

const EpisodeRowContent = memo(({
  title,
  description,
  image,
  thumbnail,
  accentColor,
  textColor,
  mutedTextColor,
  statusLabel,
  onShowDetailsPressIn,
  onShowDetails,
}: EpisodeRowContentProps) => {
  const imageUri = getValidImageUri(image);
  const descriptionText = description?.trim();
  const sourceEndsWithEllipsis = Boolean(
    descriptionText && /(?:\u2026|\.{3})\s*$/.test(descriptionText),
  );
  const [textTruncated, setTextTruncated] = useState(sourceEndsWithEllipsis);

  const handleTextLayout = useCallback(
    (event: any) => {
      const lines = event.nativeEvent?.lines;
      if (!Array.isArray(lines)) return;
      const truncated =
        sourceEndsWithEllipsis ||
        lines.length > 2 ||
        (lines.length === 2 &&
          Boolean(descriptionText) &&
          lines.map((l: any) => l.text).join('').trim().length <
            descriptionText!.length - 2);
      setTextTruncated(current => (current === truncated ? current : truncated));
    },
    [descriptionText, sourceEndsWithEllipsis],
  );

  return (
    <>
      {thumbnail ?? (
        <EpisodeThumbnail uri={imageUri} accentColor={accentColor} />
      )}
      <View className="min-w-0 flex-1">
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 6,
          }}>
          <Text
            role="titleMedium"
            numberOfLines={descriptionText ? 1 : 2}
            style={{color: textColor, flex: 1, fontWeight: '600'}}>
            {title}
          </Text>
          {statusLabel ? (
            <View
              style={{
                backgroundColor: `${accentColor}22`,
                borderRadius: 999,
                paddingHorizontal: 7,
                paddingVertical: 2,
              }}>
              <Text
                role="labelSmall"
                style={{
                  color: accentColor,
                  fontSize: 10,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                }}>
                {statusLabel}
              </Text>
            </View>
          ) : null}
        </View>
        {descriptionText ? (
          <View style={{marginTop: 2}}>
            <Text
              role="bodySmall"
              numberOfLines={2}
              ellipsizeMode="tail"
              onTextLayout={onShowDetails && !isTV ? handleTextLayout : undefined}
              style={{color: mutedTextColor}}>
              {descriptionText}
            </Text>
            {!isTV && textTruncated && onShowDetails ? (
              <Pressable
                accessibilityLabel={`Show full description for ${title}`}
                accessibilityRole="button"
                hitSlop={8}
                onPressIn={onShowDetailsPressIn}
                onPress={event => {
                  event.stopPropagation();
                  onShowDetails();
                }}
                style={{
                  alignSelf: 'flex-start',
                  marginTop: 2,
                }}>
                <Text
                  role="labelSmallEmphasized"
                  style={{color: accentColor}}>
                  Read more
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );
});

EpisodeRowContent.displayName = 'EpisodeRowContent';

export default EpisodeRowContent;
