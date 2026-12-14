import {MaterialCommunityIcons} from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as ReactNativeText,
  View,
} from 'react-native';
import Markdown, {MarkdownIt} from 'react-native-markdown-display';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import {isTV} from '../lib/tv';
import {TVFocusable} from './tv/TVFocusable';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from './ui/LiquidGlassBackdrop';
import {rippleColor} from './ui/rippleColor';

const dialogMarkdown = MarkdownIt({typographer: true, linkify: true});

export type AppDialogVariant = 'info' | 'success' | 'warning' | 'error';

export interface AppDialogAction {
  label: string;
  onPress?: () => void;
  variant?: 'default' | 'primary' | 'destructive';
  testID?: string;
  disabled?: boolean;
  dismissOnPress?: boolean;
}

export interface AppDialogDismissOption {
  label: string;
  onCheckedDismiss: () => void;
}

interface AppDialogProps {
  visible: boolean;
  title: string;
  message: string;
  progress?: number | null;
  messageFormat?: 'plain' | 'markdown';
  primary: string;
  variant?: AppDialogVariant;
  actions?: AppDialogAction[];
  dismissOption?: AppDialogDismissOption;
  onDismiss: () => void;
}

const variantStyles: Record<
  AppDialogVariant,
  {
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    colorRole: 'primary' | 'tertiary' | 'secondary' | 'error';
  }
> = {
  info: {icon: 'information-outline', colorRole: 'primary'},
  success: {icon: 'check-circle-outline', colorRole: 'tertiary'},
  warning: {icon: 'alert-outline', colorRole: 'secondary'},
  error: {icon: 'alert-circle-outline', colorRole: 'error'},
};

const AppDialog = ({
  visible,
  title,
  message,
  progress,
  messageFormat = 'plain',
  variant = 'info',
  actions = [{label: 'OK', variant: 'primary'}],
  dismissOption,
  onDismiss,
}: AppDialogProps) => {
  const appearance = variantStyles[variant];
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const iconColor = colors[appearance.colorRole];
  const confirmAction = actions[actions.length - 1];
  const secondaryActions = actions.slice(0, -1);
  const [checkedOption, setCheckedOption] = React.useState<AppDialogDismissOption>();
  const checked = dismissOption !== undefined && checkedOption === dismissOption;

  const handleDismiss = () => {
    if (checked) {
      dismissOption.onCheckedDismiss();
      setCheckedOption(undefined);
    }
    onDismiss();
  };

  const handleAction = (action: AppDialogAction) => {
    action.onPress?.();
    if (action.dismissOnPress !== false) {
      handleDismiss();
    }
  };

  if (!visible) {
    return null;
  }

  const backdropColor = isDark ? 'rgba(6, 9, 15, 0.56)' : 'rgba(18, 16, 14, 0.36)';

  const dismissCheckbox = dismissOption ? (
    <TVFocusable
      onPress={() => setCheckedOption(checked ? undefined : dismissOption)}
      accessibilityLabel={dismissOption.label}
      accessibilityRole="checkbox"
      accessibilityState={{checked}}
      registerScreenFocus={false}
      style={{alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 48}}>
      <MaterialCommunityIcons
        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={checked ? colors.primary : colors.onSurfaceVariant}
      />
      <ReactNativeText style={{color: colors.onSurface, flexShrink: 1}}>
        {dismissOption.label}
      </ReactNativeText>
    </TVFocusable>
  ) : null;

  const progressBar = progress === null ? (
    <ActivityIndicator color={colors.primary} />
  ) : progress === undefined ? null : (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{min: 0, max: 100, now: Math.floor(progress * 100)}}
      style={{
        backgroundColor: colors.surfaceContainerHighest,
        borderRadius: 4,
        height: 6,
        marginTop: 12,
        overflow: 'hidden',
      }}>
      <View
        style={{
          backgroundColor: colors.primary,
          height: '100%',
          width: `${progress * 100}%`,
        }}
      />
    </View>
  );

  const renderDialogAction = (
    action: AppDialogAction,
    isConfirm: boolean,
    index: number,
  ) => {
    const bgColor = isConfirm
      ? action.variant === 'destructive'
        ? colors.error
        : colors.primary
      : isDark
        ? 'rgba(255, 255, 255, 0.08)'
        : 'rgba(18, 16, 13, 0.06)';
    const textColor = isConfirm
      ? action.variant === 'destructive'
        ? colors.onError
        : colors.onPrimary
      : colors.onSurface;

    if (isTV) {
      return (
        <TVFocusable
          key={index}
          testID={action.testID}
          hasTVPreferredFocus={
            isConfirm ? action.variant !== 'destructive' : index === 0 && confirmAction?.variant === 'destructive'
          }
          onPress={() => handleAction(action)}
          disabled={action.disabled}
          borderRadius={14}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={{
            backgroundColor: bgColor,
            borderRadius: 14,
            opacity: action.disabled ? 0.5 : 1,
            paddingHorizontal: isConfirm ? 24 : 20,
            paddingVertical: 10,
          }}>
          <ReactNativeText
            style={{
              color: textColor,
              fontSize: 15,
              fontWeight: '700',
            }}>
            {action.label}
          </ReactNativeText>
        </TVFocusable>
      );
    }

    return (
      <Pressable
        key={index}
        testID={action.testID}
        onPress={() => handleAction(action)}
        disabled={action.disabled}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        android_ripple={{color: rippleColor(textColor), borderless: false}}
        style={{
          alignItems: 'center',
          backgroundColor: bgColor,
          borderColor: isConfirm ? 'transparent' : getLiquidGlassBorderColor(isDark),
          borderRadius: 999,
          borderWidth: isConfirm ? 0 : StyleSheet.hairlineWidth,
          justifyContent: 'center',
          minHeight: 40,
          opacity: action.disabled ? 0.5 : 1,
          overflow: 'hidden',
          paddingHorizontal: isConfirm ? 22 : 18,
          paddingVertical: 9,
        }}>
        <ReactNativeText
          style={{
            color: textColor,
            fontSize: 14,
            fontWeight: '700',
          }}>
          {action.label}
        </ReactNativeText>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={handleDismiss}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: backdropColor,
          flex: 1,
          justifyContent: 'center',
          padding: isTV ? 32 : 20,
        }}>
        {!isTV ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
            style={StyleSheet.absoluteFill}
            onPress={handleDismiss}
          />
        ) : null}
        <View
          style={{
            backgroundColor: 'transparent',
            borderColor: getLiquidGlassBorderColor(isDark),
            borderRadius: 28,
            borderWidth: StyleSheet.hairlineWidth,
            elevation: 12,
            maxWidth: isTV ? 540 : 400,
            overflow: 'hidden',
            padding: 24,
            width: '100%',
          }}>
          <LiquidGlassBackdrop variant="modal" isDark={isDark} topRimInset={22} />
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              marginBottom: 14,
            }}>
            <MaterialCommunityIcons
              name={appearance.icon}
              size={24}
              color={iconColor}
            />
            <ReactNativeText
              testID="app-dialog-title"
              style={{
                color: colors.onSurface,
                flex: 1,
                fontSize: isTV ? 20 : 19,
                fontWeight: '700',
                marginLeft: 10,
              }}>
              {title}
            </ReactNativeText>
          </View>

          <ScrollView style={{marginBottom: 20, maxHeight: isTV ? 240 : 340}}>
            {messageFormat === 'markdown' ? (
              <View testID="app-dialog-message">
                <Markdown
                  markdownit={dialogMarkdown}
                  style={{
                    body: {color: colors.onSurfaceVariant, fontSize: 15, lineHeight: 22},
                    paragraph: {marginBottom: 8},
                    link: {color: colors.primary, textDecorationLine: 'underline'},
                  }}>
                  {message}
                </Markdown>
              </View>
            ) : (
              <ReactNativeText
                testID="app-dialog-message"
                style={{
                  color: colors.onSurfaceVariant,
                  fontSize: 15,
                  lineHeight: 22,
                }}>
                {message}
              </ReactNativeText>
            )}
            {progressBar}
          </ScrollView>
          {dismissCheckbox}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
              justifyContent: 'flex-end',
            }}>
            {secondaryActions.map((dismissAction, index) =>
              renderDialogAction(dismissAction, false, index),
            )}
            {confirmAction
              ? renderDialogAction(confirmAction, true, secondaryActions.length)
              : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppDialog;
