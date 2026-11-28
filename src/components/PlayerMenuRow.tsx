import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, {useState} from 'react';
import {Pressable, Text, TouchableOpacity, View} from 'react-native';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import {isTV} from '../lib/tv/constants';

type PlayerMenuRowProps = {
  title: string;
  detail?: string;
  quality?: string;
  tags?: string[];
  selected?: boolean;
  accentColor: string;
  isLight?: boolean;
  icon?: keyof typeof MaterialIcons.glyphMap;
  hasTVPreferredFocus?: boolean;
  onTVFocus?: () => void;
  onPress: () => void;
};

const PlayerMenuRow = React.forwardRef<View, PlayerMenuRowProps>(({
  title,
  detail,
  quality,
  tags,
  selected = false,
  accentColor,
  isLight = false,
  icon,
  hasTVPreferredFocus = false,
  onTVFocus,
  onPress,
}, ref) => {
  const focusBorderColor = useTVFocusBorderColor(accentColor);
  const [tvFocused, setTvFocused] = useState(false);
  const allTags = [
    ...(quality && quality.trim() ? [quality.trim()] : []),
    ...(tags || []),
  ];

  const primaryTextColor = isLight ? '#1D1B18' : '#F5F3EE';
  const secondaryTextColor = isLight ? 'rgba(29, 27, 24, 0.62)' : 'rgba(245, 243, 238, 0.58)';
  const chipBg = isLight ? 'rgba(29, 27, 24, 0.08)' : 'rgba(255, 255, 255, 0.12)';
  const rowBg = selected
    ? (isLight ? 'rgba(29, 27, 24, 0.10)' : 'rgba(255, 255, 255, 0.12)')
    : (isLight ? 'rgba(29, 27, 24, 0.04)' : 'rgba(255, 255, 255, 0.045)');
  const rowBorder = selected
    ? accentColor
    : (isLight ? 'rgba(29, 27, 24, 0.10)' : 'rgba(255, 255, 255, 0.08)');

  const content = (
    <>
      {icon && (
        <MaterialIcons
          name={icon}
          size={21}
          color={selected ? accentColor : secondaryTextColor}
          style={{marginRight: 12}}
        />
      )}
      <View className="min-w-0 flex-1">
        <Text
          className="text-base font-semibold"
          style={{color: primaryTextColor}}
          numberOfLines={1}>
          {title}
        </Text>
        {allTags.length > 0 && (
          <View className="flex-row items-center gap-1.5 flex-wrap mt-1">
            {allTags.map((t, idx) => (
              <View
                key={idx}
                className="rounded-md px-2 py-0.5"
                style={{backgroundColor: chipBg}}>
                <Text
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{color: primaryTextColor}}>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        )}
        {!!detail && (
          <Text
            className="mt-0.5 text-xs"
            style={{color: secondaryTextColor}}
            numberOfLines={1}>
            {detail}
          </Text>
        )}
      </View>
      {selected && (
        <MaterialIcons
          name="check-circle"
          size={22}
          color={accentColor}
          style={{marginLeft: 12}}
        />
      )}
    </>
  );

  if (!isTV) {
    return (
      <TouchableOpacity
        activeOpacity={0.72}
        accessibilityRole="button"
        accessibilityState={{selected}}
        className="mx-1 my-1 min-h-12 flex-row items-center rounded-xl px-3 py-2.5"
        style={{
          backgroundColor: rowBg,
          borderWidth: 1,
          borderColor: rowBorder,
        }}
        onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <Pressable
      ref={ref as any}
      accessibilityRole="button"
      accessibilityState={{selected}}
      focusable
      isTVSelectable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => {
        setTvFocused(true);
        onTVFocus?.();
      }}
      onBlur={() => setTvFocused(false)}
      className="mx-1 my-1 min-h-12 flex-row items-center rounded-xl px-3 py-2.5"
      style={{
        backgroundColor: rowBg,
        borderWidth: tvFocused ? 2.5 : 1,
        borderColor: tvFocused ? focusBorderColor : rowBorder,
      }}
      onPress={onPress}>
      {content}
    </Pressable>
  );
});

export default PlayerMenuRow;

