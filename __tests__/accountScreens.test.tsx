import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
  }),
  NavigationRouteContext: require('react').createContext(undefined),
  useFocusEffect: (effect: any) => require('react').useEffect(effect, [effect]),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 24, bottom: 20, left: 0, right: 0}),
}));

jest.mock('react-native-reanimated', () => {
  const ReactLib = require('react');
  const {View} = require('react-native');
  return {
    __esModule: true,
    default: {View},
    Easing: {bezier: () => () => 0},
    Extrapolation: {CLAMP: 'clamp'},
    interpolate: (v: number) => v,
    runOnJS: (fn: any) => fn,
    useAnimatedStyle: (fn: any) => fn(),
    useReducedMotion: () => false,
    useSharedValue: (init: number) => ({value: init}),
    withTiming: (val: number) => val,
  };
});

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {version: '5.5.0', extra: {}}},
}));

jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/components/ui/Text', () => require('react-native').Text);
jest.mock('../src/components/AakBrandMark', () => 'AakBrandMark');
jest.mock('../src/components/BlurTargetContext', () => ({
  useBlurTarget: () => null,
}));
jest.mock('../src/components/ui/LiquidGlassBackdrop', () => ({
  LiquidGlassBackdrop: () => null,
  getLiquidGlassBorderColor: () => 'rgba(255,255,255,0.18)',
}));
jest.mock('../src/components/navigation/FloatingTabBarInsetContext', () => ({
  useFloatingTabBarInset: () => 84,
}));
jest.mock('../src/components/tv', () => ({
  TVFocusable: (props: any) =>
    require('react').createElement(
      require('react-native').TouchableOpacity,
      props,
      props.children,
    ),
  TVFocusGuide: (props: any) =>
    require('react').createElement(
      require('react-native').View,
      props,
      props.children,
    ),
}));
jest.mock('../src/lib/tv', () => ({isTV: false}));
jest.mock('../src/lib/layout/responsive', () => ({
  useResponsiveLayout: () => ({
    isLandscape: false,
    isCompactPhone: false,
    isTablet: false,
    contentMaxWidth: 420,
    uiScale: 1,
    width: 412,
    height: 915,
  }),
  scaleValue: (v: number) => v,
  getAdaptiveModalSize: () => ({width: 340, maxHeight: 580}),
}));
jest.mock('../src/lib/activation/deviceActivation', () => ({
  useActivationStore: (selector: any) =>
    selector({
      activated: true,
      shortDeviceId: 'DEV9988',
      deviceLabel: 'Pixel 8',
      issuedDateIso: '2026-12-01',
    }),
}));
jest.mock('../src/lib/storage/StorageService', () => ({
  mainStorage: {
    getString: () => '',
    setString: jest.fn(),
    delete: jest.fn(),
  },
}));
jest.mock('../src/theme/M3PaletteContext', () => {
  const palette = {
    background: '#090D14',
    surface: '#111622',
    surfaceContainer: '#151B2B',
    surfaceContainerHigh: '#1B2235',
    onSurface: '#F4F1EA',
    onSurfaceVariant: '#ADB4C4',
    primary: '#F4F2ED',
    onPrimary: '#0F131C',
    primaryContainer: '#272F42',
    onPrimaryContainer: '#F4F1EA',
    secondaryContainer: '#212A3E',
    onSecondaryContainer: '#F4F1EA',
    outlineVariant: '#2A3348',
  };
  return {
    useAAKTheme: () => ({isDark: true}),
    useM3Colors: () => palette,
  };
});

import AccountAuthScreen from '../src/screens/account/AccountAuthScreen';
import AccountProfileScreen from '../src/screens/account/AccountProfileScreen';
import AccountPopup from '../src/components/AccountPopup';
import {useAccountStore} from '../src/lib/zustand/accountStore';

const collectText = (tree: renderer.ReactTestRenderer): string =>
  tree.root
    .findAllByType(require('react-native').Text)
    .map(node => {
      const ch = node.props.children;
      return Array.isArray(ch) ? ch.join('') : String(ch ?? '');
    })
    .join('\n');

describe('Hybrid Account UI Screens & Popup Integration', () => {
  beforeEach(() => {
    useAccountStore.setState({
      profile: {
        id: 'AAK-7F3K-9P2M-4W8Q',
        accountId: 'AAK-7F3K-9P2M-4W8Q',
        authMode: 'offline_local',
        displayName: 'Ayesha',
        username: 'ayesha_cinema',
        email: 'ayesha@example.com',
        avatarPresetId: 'emerald_studio',
        joinedLabel: 'Offline Account · Created Dec 13, 2026',
        syncStatus: 'local_only',
        isCloudBacked: false,
      },
      localAccounts: [
        {
          accountId: 'AAK-7F3K-9P2M-4W8Q',
          displayName: 'Ayesha',
          username: 'ayesha_cinema',
          email: 'ayesha@example.com',
          avatarPresetId: 'emerald_studio',
        },
      ],
    });
  });

  it('displays Account ID separately from Hardware Activation in AccountProfileScreen', () => {
    const navMock: any = {
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: jest.fn(),
    };
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AccountProfileScreen
          navigation={navMock}
          route={{key: 'AccountProfile', name: 'AccountProfile'}}
        />,
      );
    });

    const text = collectText(tree);
    expect(text).toContain('AAK-7F3K-9P2M-4W8Q');
    expect(text).toContain('Offline Local Account');
    expect(text).toContain('Local Device Only');
    expect(text).toContain('Hardware Sealed (DEV9988)');
    expect(text).not.toContain('Demo');
    act(() => tree.unmount());
  });

  it('displays Offline Account badge & Account ID inside AccountPopup', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AccountPopup visible={true} onClose={jest.fn()} onNavigate={jest.fn()} />,
      );
    });

    const text = collectText(tree);
    expect(text).toContain('Ayesha');
    expect(text).toContain('AAK-7F3K-9P2M-4W8Q');
    expect(text).toContain('Offline Account');
    expect(text).toContain('Log Out to Guest Mode');
    expect(text).not.toContain('Demo');
    act(() => tree.unmount());
  });

  it('renders Create Offline Account, Sign In, and saved account chips in AccountAuthScreen', () => {
    const navMock: any = {
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: jest.fn(),
    };
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AccountAuthScreen
          navigation={navMock}
          route={{key: 'AccountAuth', name: 'AccountAuth'}}
        />,
      );
    });

    const text = collectText(tree);
    expect(text).toContain('Offline Account');
    expect(text).toContain('Online Account');
    expect(text).toContain('Sign In Offline');
    expect(text).toContain('Saved Accounts on This Device');
    expect(text).toContain('AAK-7F3K-9P2M-4W8Q');
    expect(text).toContain('Continue in Guest Mode');
    act(() => tree.unmount());
  });
});
