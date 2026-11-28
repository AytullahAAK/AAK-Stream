import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../ui/Text';
import {TVFocusable, TVFocusGuide} from '../tv';
import {isTV} from '../../lib/tv';
import {useAAKTheme, useM3Colors} from '../../theme/M3PaletteContext';
import {AAK_DARK_GLASS, AAK_LIGHT_GLASS} from '../../theme/tokens';
import {useFloatingTabBarInset} from '../navigation/FloatingTabBarInsetContext';

interface AccountScreenLayoutProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  children: React.ReactNode;
  contentContainerStyle?: ViewStyle;
}

export default function AccountScreenLayout({
  title,
  subtitle,
  badgeText,
  children,
  contentContainerStyle,
}: AccountScreenLayoutProps) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const colors = useM3Colors();
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;

  return (
    <TVFocusGuide
      autoFocus={true}
      trapFocusRight={true}
      trapFocusDown={true}
      style={{flex: 1}}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 12, isTV ? 28 : 20),
            paddingBottom: (isTV ? 48 : 36) + floatingTabBarInset,
            paddingHorizontal: isTV ? 36 : 18,
          },
          contentContainerStyle,
        ]}>
        <View style={styles.headerRow}>
          <TVFocusable
            hasTVPreferredFocus={isTV}
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={() => navigation.goBack()}
            borderRadius={22}
            style={[
              styles.backBtn,
              {
                backgroundColor: glass.pillFill,
                borderColor: glass.border,
              },
            ]}>
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color={colors.onSurface}
            />
          </TVFocusable>

          <View style={{flex: 1, gap: 2}}>
            <View style={styles.titleLine}>
              <AppText
                role="headlineSmallEmphasized"
                numberOfLines={1}
                style={{color: colors.onSurface, flexShrink: 1}}>
                {title}
              </AppText>
              {badgeText ? (
                <View
                  style={[
                    styles.badgePill,
                    {
                      backgroundColor: glass.pillFill,
                      borderColor: glass.borderStrong,
                    },
                  ]}>
                  <AppText
                    role="labelSmall"
                    style={{color: colors.onSurfaceVariant}}>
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

export function AccountGlassCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const {isDark} = useAAKTheme();
  const glass = isDark ? AAK_DARK_GLASS : AAK_LIGHT_GLASS;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: glass.fillStrong,
          borderColor: glass.borderStrong,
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
    gap: 12,
    marginBottom: 18,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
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
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  body: {
    gap: 14,
    maxWidth: Platform.isTV ? 860 : 680,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
});
