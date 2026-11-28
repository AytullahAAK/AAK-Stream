import {View, Text, StatusBar, TouchableOpacity, UIManager, findNodeHandle} from 'react-native';
import React from 'react';
import {useState} from 'react';
import useContentStore from '../lib/zustand/contentStore';
import Animated, {FadeInRight} from 'react-native-reanimated';
import {
  NavigationProp,
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {settingsStorage} from '../lib/storage';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {RootStackParamList} from '../App';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import AakBrandMark from './AakBrandMark';
import AppText from './ui/Text';
import * as DocumentPicker from 'expo-document-picker';
import {TVFocusable} from './tv';
import {isTV} from '../lib/tv/constants';

const Tutorial = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const colors = useM3Colors();
  const {isDark, glass} = getThemeFromColors(colors);
  const {provider: currentProvider, installedProviders} = useContentStore(
    state => state,
  );
  const hasNoProvider =
    !currentProvider ||
    !currentProvider.value ||
    !installedProviders ||
    installedProviders.length === 0;
  const [showTutorial, setShowTutorial] = useState<boolean>(hasNoProvider);
  const installButtonRef = React.useRef<View>(null);

  // A fresh TV install can leave native focus on the full-screen React root.
  // Request focus after the tutorial button has mounted so the first D-pad
  // press starts from a real control.
  useFocusEffect(
    React.useCallback(() => {
      if (!isTV || !showTutorial) return;
      const timer = setTimeout(() => {
        const handle = findNodeHandle(installButtonRef.current);
        if (handle) {
          UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
        }
      }, 450);
      return () => clearTimeout(timer);
    }, [showTutorial]),
  );

  // Handle default provider setup
  React.useEffect(() => {
    if (
      !currentProvider ||
      !currentProvider.value ||
      !installedProviders ||
      installedProviders.length === 0
    ) {
      setShowTutorial(true);
    } else {
      setShowTutorial(false);
    }
  }, [installedProviders, currentProvider]);

  // Handle status bar color
  useFocusEffect(
    React.useCallback(() => {
      StatusBar.setBackgroundColor(colors.background);
      StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');

      return () => {
        StatusBar.setBackgroundColor(colors.background);
        StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');
      };
    }, [colors.background, isDark]),
  );

  const handleGoToExtensions = () => {
    // Add haptic feedback
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }

    const parentNav = navigation.getParent();
    if (parentNav) {
      (parentNav as any).navigate('SettingsStack', {
        screen: 'Extensions',
      });
    } else {
      (navigation as any).navigate('SettingsStack', {
        screen: 'Extensions',
      });
    }
  };

  const handlePlayLocalFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'video/*',
      multiple: false,
      copyToCacheDirectory: false,
    });

    if (result.canceled || !result.assets?.[0]) {
      return;
    }

    const video = result.assets[0];
    navigation.navigate('Player', {
      linkIndex: 0,
      episodeList: [
        {
          id: video.uri,
          title: video.name || 'Local video',
          link: video.uri,
        },
      ],
      directUrl: video.uri,
      type: 'mp4',
      primaryTitle: video.name || 'Local video',
      poster: {},
    });
  };

  return showTutorial ? (
    <View
      style={{
        flex: 1,
        width: '100%',
        height: '100%',
        backgroundColor: colors.background,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
      }}
      className="z-50">
      <Animated.View
        entering={FadeInRight.duration(420)}
        style={{
          width: '100%',
          maxWidth: 400,
          borderRadius: 28,
          padding: 28,
          alignItems: 'center',
          backgroundColor: colors.surfaceContainerLow,
          borderWidth: 1,
          borderColor: glass.border,
        }}>
        <View style={{marginBottom: 18}}>
          <AakBrandMark size="xl" showWordmark={false} />
        </View>
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: glass.pillFill,
            borderWidth: 1,
            borderColor: glass.border,
            marginBottom: 14,
          }}>
          <AppText
            role="labelSmall"
            style={{
              color: colors.onSurfaceVariant,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
            }}>
            AAK Stream
          </AppText>
        </View>
        <AppText
          role="headlineSmall"
          style={{
            color: colors.onSurface,
            textAlign: 'center',
            marginBottom: 10,
            fontWeight: '700',
          }}>
          No Provider Installed
        </AppText>
        <AppText
          role="bodyMedium"
          style={{
            color: colors.onSurfaceVariant,
            textAlign: 'center',
            marginBottom: 24,
            lineHeight: 22,
          }}>
          Connect a streaming provider to browse catalogs, or play a video stored on your device.
        </AppText>
        <TVFocusable
          ref={installButtonRef}
          onPress={handleGoToExtensions}
          hasTVPreferredFocus={true}
          accessibilityLabel="Install Cloud Providers"
          accessibilityRole="button"
          borderRadius={16}
          focusBorderColor={colors.onPrimary}
          style={{width: '100%'}}>
          <View
            style={{
              backgroundColor: colors.primary,
              borderRadius: 16,
              paddingHorizontal: 20,
              paddingVertical: 14,
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="download"
              size={20}
              color={colors.onPrimary}
            />
            <Text
              style={{
                color: colors.onPrimary,
                fontSize: 15,
                fontWeight: '700',
                marginLeft: 8,
                letterSpacing: 0.2,
              }}>
              Install Cloud Providers
            </Text>
          </View>
        </TVFocusable>
        <TVFocusable
          onPress={handlePlayLocalFile}
          accessibilityLabel="Play local file"
          accessibilityRole="button"
          borderRadius={16}
          style={{width: '100%', marginTop: 12}}>
          <View
            style={{
              backgroundColor: colors.surfaceContainerHigh,
              borderColor: colors.outlineVariant,
              borderWidth: 1,
              borderRadius: 16,
              paddingHorizontal: 20,
              paddingVertical: 13,
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="play-circle-outline"
              size={20}
              color={colors.onSurface}
            />
            <Text
              style={{
                color: colors.onSurface,
                fontSize: 15,
                fontWeight: '600',
                marginLeft: 8,
              }}>
              Play local file
            </Text>
          </View>
        </TVFocusable>
      </Animated.View>
    </View>
  ) : null;
};

export default Tutorial;
