import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {AppState, BackHandler} from 'react-native';

const mockBackHandlerRemove = jest.fn();
let capturedBackHandler: (() => boolean) | undefined;

jest.mock('@react-navigation/native', () => ({
  NavigationRouteContext: require('react').createContext(undefined),
  useFocusEffect: (effect: any) => require('react').useEffect(effect, [effect]),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 24, bottom: 20, left: 0, right: 0}),
}));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '5.5.0',
  nativeBuildVersion: '221',
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {version: '5.5.0', extra: {isPlayStore: false}}},
}));

jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/components/ui/Text', () => require('react-native').Text);
jest.mock('../src/components/AakBrandMark', () => 'AakBrandMark');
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
}));
jest.mock('../src/lib/utils/bootSplash', () => ({
  hideBootSplash: jest.fn(async () => {}),
}));
jest.mock('../src/lib/storage', () => ({
  settingsStorage: {
    getUpdateChannel: () => 'stable',
  },
}));
jest.mock('../src/lib/services/Notification', () => ({
  notificationService: {
    hasUnknownAppSourcesPermission: jest.fn(async () => true),
  },
}));
jest.mock('../src/lib/services/appUpdateService', () => ({
  cancelActiveUpdateDownload: jest.fn(),
  checkForAppUpdate: jest.fn(async () => ({status: 'available'})),
  downloadAndInstallUpdate: jest.fn(async () => {}),
  getInstalledAppVersion: () => ({versionName: '5.5.0', versionCode: 221}),
  installVerifiedUpdateFromStore: jest.fn(async () => 'launched'),
  recheckUpdateEnforcementOnResume: jest.fn(async () => null),
  skipUpdateVersion: jest.fn(),
}));
jest.mock('../src/theme/M3PaletteContext', () => ({
  useAAKTheme: () => ({isDark: true}),
  useM3Colors: () => ({
    onSurface: '#F4F1EA',
    onSurfaceVariant: '#ADB4C4',
    primary: '#F4F2ED',
    onPrimary: '#0F131C',
    background: '#090D14',
    primaryContainer: '#272F42',
    onPrimaryContainer: '#F4F1EA',
  }),
}));

import MandatoryUpdateScreen from '../src/screens/update/MandatoryUpdateScreen';
import AppUpdateExperienceCard from '../src/components/settings/AppUpdateExperienceCard';
import {useAppUpdateStore} from '../src/lib/zustand/appUpdateStore';
import {PINNED_RELEASE_CERT_SHA256} from '../src/lib/services/apkVerification';

const collectText = (tree: renderer.ReactTestRenderer): string =>
  tree.root
    .findAllByType(require('react-native').Text)
    .map(node => {
      const ch = node.props.children;
      return Array.isArray(ch) ? ch.join('') : String(ch ?? '');
    })
    .join('\n');

const mandatoryUpdatePayload = {
  tagName: 'v5.6.0',
  version: '5.6.0',
  releaseVersionCode: 222,
  title: 'AAK Stream v5.6.0',
  changelog: '• Critical playback & security upgrade',
  publishedAt: '2026-12-01T12:00:00Z',
  htmlUrl: 'https://github.com/AytullahAAK/AAK-Stream/releases/tag/v5.6.0',
  prerelease: false,
  assetName: 'aak-stream-v5.6.0.apk',
  downloadUrl:
    'https://github.com/AytullahAAK/AAK-Stream/releases/download/v5.6.0/aak-stream-v5.6.0.apk',
  sizeBytes: 66 * 1024 * 1024,
  isMandatory: true,
  mandatoryReason: 'min_version' as const,
  minSupportedVersion: '5.6.0',
};

describe('MandatoryUpdateScreen & AppUpdateExperienceCard Enforcement UI', () => {
  let backSpy: jest.SpyInstance;
  let appStateSpy: jest.SpyInstance;

  beforeEach(() => {
    capturedBackHandler = undefined;
    jest.clearAllMocks();
    backSpy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event: any, cb: () => boolean) => {
        capturedBackHandler = cb;
        return {remove: mockBackHandlerRemove} as any;
      });
    appStateSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation(() => ({remove: jest.fn()} as any));
    useAppUpdateStore.getState().setUpToDate(0);
  });

  afterEach(() => {
    backSpy.mockRestore();
    appStateSpy.mockRestore();
  });

  it('renders MandatoryUpdateScreen without skip/close buttons and traps hardware Back press', () => {
    useAppUpdateStore.getState().setMandatoryPolicy({
      update: mandatoryUpdatePayload,
      mandatoryReason: 'min_version',
      minSupportedVersion: '5.6.0',
      channel: 'stable',
      recordedAt: Date.now(),
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<MandatoryUpdateScreen />);
    });

    const text = collectText(tree);
    expect(text).toContain('MANDATORY APP UPDATE');
    expect(text).toContain('Update Required to Continue');
    expect(text).toContain('minimum supported version (v5.6.0)');
    expect(text).toContain('Update Now');
    expect(text).not.toContain('Skip');
    expect(text).not.toContain('Later');
    expect(text).not.toContain('Close');
    expect(capturedBackHandler?.()).toBe(true);

    // Offline outage refresh error banner keeps mandatory lock UI visible.
    act(() => {
      useAppUpdateStore.getState().setRefreshError('Network offline');
    });
    expect(collectText(tree)).toContain('Cached required update remains active');

    // Ready to install renders native verification checklist.
    act(() => {
      useAppUpdateStore.getState().setReadyToInstall(
        '/cache/update-5.6.0.apk',
        {
          verified: true,
          packageName: 'com.aak.stream',
          versionCode: 222,
          versionName: '5.6.0',
          sha256: 'abc123def456'.padEnd(64, '0'),
          signerSha256: PINNED_RELEASE_CERT_SHA256,
          isDebugBuild: false,
        },
        'abc123def456'.padEnd(64, '0'),
      );
    });
    const readyText = collectText(tree);
    expect(readyText).toContain('Install Verified Update');
    expect(readyText).toContain('Matched Pinned AAK Release Key');

    act(() => tree.unmount());
    expect(mockBackHandlerRemove).toHaveBeenCalled();
  });

  it('hides Skip button on AppUpdateExperienceCard when update is mandatory', () => {
    useAppUpdateStore.getState().setAvailable(mandatoryUpdatePayload, Date.now());
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AppUpdateExperienceCard
          updateChannel="stable"
          autoDownloadEnabled={true}
          onSelectChannel={jest.fn()}
        />,
      );
    });
    const text = collectText(tree);
    expect(text).toContain('Required');
    expect(text).toContain('Download & Verify');
    expect(text).not.toContain('Skip');
    act(() => tree.unmount());
  });
});
