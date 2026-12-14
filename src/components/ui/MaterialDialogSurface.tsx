import React, {useEffect, useRef} from 'react';
import {
  BackHandler,
  Modal,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {getThemeFromColors} from '../../theme/tokens';
import {isTV} from '../../lib/tv';
import {getAdaptiveModalSize} from '../../lib/layout/responsive';
import {
  LiquidGlassBackdrop,
  getLiquidGlassBorderColor,
} from './LiquidGlassBackdrop';

interface MaterialDialogSurfaceProps {
  visible: boolean;
  children: React.ReactNode;
  dismissible?: boolean;
  onDismiss: () => void;
  style?: ViewStyle;
}

/** Liquid Glass modal dialog wrapper matching AAK Stream navigation glass across Phone & TV. */
const MaterialDialogSurface = ({
  visible,
  children,
  dismissible = true,
  onDismiss,
  style,
}: MaterialDialogSurfaceProps) => {
  const colors = useM3Colors();
  const {isDark} = getThemeFromColors(colors);
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const dialogFocusRef = useRef<React.ElementRef<typeof TVFocusGuideView>>(null);

  useEffect(() => {
    if (!isTV || !visible || !dismissible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => sub.remove();
  }, [visible, dismissible, onDismiss]);

  if (!visible) {
    return null;
  }

  const backdropColor = isDark ? 'rgba(6, 9, 15, 0.56)' : 'rgba(18, 16, 14, 0.36)';

  if (isTV) {
    return (
      <Modal
        visible={visible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onShow={() => dialogFocusRef.current?.requestTVFocus()}
        onRequestClose={() => {
          if (dismissible) onDismiss();
        }}>
        <View
          style={{
            flex: 1,
            backgroundColor: backdropColor,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}>
          {dismissible && (
            <Pressable
              focusable={false}
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={onDismiss}
            />
          )}
          <TVFocusGuideView
            ref={dialogFocusRef}
            autoFocus
            trapFocusUp
            trapFocusDown
            trapFocusLeft
            trapFocusRight
            style={[
              {
                backgroundColor: 'transparent',
                borderRadius: 28,
                maxWidth: 480,
                width: '90%',
                overflow: 'hidden',
                padding: 24,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: getLiquidGlassBorderColor(isDark),
                zIndex: 10,
              },
              style,
            ]}>
            <LiquidGlassBackdrop variant="modal" isDark={isDark} topRimInset={22} />
            {children}
          </TVFocusGuideView>
        </View>
      </Modal>
    );
  }

  const {width: dialogWidth, maxHeight: dialogMaxHeight} = getAdaptiveModalSize(
    windowWidth,
    windowHeight,
    404,
    680,
    40,
    64,
  );

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (dismissible) {
          onDismiss();
        }
      }}>
      <View
        style={{
          flex: 1,
          backgroundColor: backdropColor,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
        }}>
        {dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
            style={StyleSheet.absoluteFill}
            onPress={onDismiss}
          />
        ) : null}
        <View
          style={[
            {
              backgroundColor: 'transparent',
              borderRadius: 28,
              maxHeight: dialogMaxHeight,
              maxWidth: 420,
              overflow: 'hidden',
              padding: 24,
              width: dialogWidth,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: getLiquidGlassBorderColor(isDark),
              elevation: 10,
            },
            style,
          ]}>
          <LiquidGlassBackdrop variant="modal" isDark={isDark} topRimInset={22} />
          {children}
        </View>
      </View>
    </Modal>
  );
};

export default MaterialDialogSurface;
