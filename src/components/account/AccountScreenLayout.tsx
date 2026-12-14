import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../ui/Text';
import {rippleColor} from '../ui/rippleColor';
import {TVFocusable, TVFocusGuide} from '../tv';
import {isTV} from '../../lib/tv';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isColorDark} from '../../theme/tokens';
import {useFloatingTabBarInset} from '../navigation/FloatingTabBarInsetContext';

interface AccountScreenLayoutProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  children: React.ReactNode;
  contentContainerStyle?: ViewStyle;
}

/**
 * Stock Android 15 Pixel Settings sub-screen layout for Account & Activation pages.
 * Note: SettingsStackScreen already wraps non-root screens in insets.top padding.
 */
export default function AccountScreenLayout({
  title,
  subtitle,
  badgeText,
  children,
  contentContainerStyle,
}: AccountScreenLayoutProps) {
  const navigation = useNavigation();
  const floatingTabBarInset = useFloatingTabBarInset();
  const colors = useM3Colors();

  return (
    <TVFocusGuide
      autoFocus={true}
      trapFocusRight={true}
      trapFocusDown={true}
      style={{flex: 1}}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{flex: 1, backgroundColor: colors.background}}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: isTV ? 24 : 12,
            paddingBottom: (isTV ? 48 : 36) + floatingTabBarInset,
            paddingHorizontal: isTV ? 36 : 16,
          },
          contentContainerStyle,
        ]}>
        <View style={styles.headerRow}>
          {isTV ? (
            <TVFocusable
              hasTVPreferredFocus={true}
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              borderRadius={24}
              style={styles.backBtn}>
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={colors.onSurface}
              />
            </TVFocusable>
          ) : (
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              android_ripple={{
                color: rippleColor(colors.onSurface),
                borderless: true,
                radius: 24,
              }}
              style={styles.backBtn}>
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={colors.onSurface}
              />
            </Pressable>
          )}

          <View style={{flex: 1, gap: 2}}>
            <View style={styles.titleLine}>
              <AppText
                role="headlineSmall"
                numberOfLines={1}
                style={{color: colors.onSurface, flexShrink: 1}}>
                {title}
              </AppText>
              {badgeText ? (
                <View
                  style={[
                    styles.badgePill,
                    {backgroundColor: colors.secondaryContainer},
                  ]}>
                  <AppText
                    role="labelSmall"
                    style={{color: colors.onSecondaryContainer}}>
                    {badgeText}
                  </AppText>
                </View>
              ) : null}
            </View>
            {subtitle ? (
              <AppText
                role="bodySmall"
                style={{color: colors.onSurfaceVariant}}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>{children}</View>
      </ScrollView>
    </TVFocusGuide>
  );
}

/** Opaque Material 3 tonal container for Account & Device sections. */
export function AccountGlassCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const colors = useM3Colors();
  const isDark = isColorDark(colors?.background || colors?.surface);
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark
            ? colors.surfaceContainerLow
            : colors.surfaceContainerLowest,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 18,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  body: {
    gap: 14,
    maxWidth: Platform.isTV ? 860 : 680,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
});
