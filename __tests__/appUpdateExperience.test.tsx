import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({
  NavigationRouteContext: require('react').createContext(undefined),
  useFocusEffect: (effect: any) => require('react').useEffect(effect, [effect]),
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
jest.mock('../src/components/tv', () => ({
  TVFocusable: (props: any) =>
    require('react').createElement(
      require('react-native').TouchableOpacity,
      props,
      props.children,
    ),
}));
jest.mock('../src/lib/tv', () => ({isTV: false}));
jest.mock('../src/theme/M3PaletteContext', () => ({
  useAAKTheme: () => ({isDark: true}),
  useM3Colors: () => ({
    onSurface: '#F4F1EA',
    onSurfaceVariant: '#ADB4C4',
    primary: '#F4F2ED',
    onPrimary: '#0F131C',
    primaryContainer: '#272F42',
    onPrimaryContainer: '#F4F1EA',
  }),
}));

jest.mock('../src/lib/services/appUpdateService', () => ({
  cancelActiveUpdateDownload: jest.fn(),
  checkForAppUpdate: jest.fn(async () => ({status: 'up_to_date'})),
  downloadAndInstallUpdate: jest.fn(async () => {}),
  getInstalledAppVersion: () => ({versionName: '5.5.0', versionCode: 221}),
  installVerifiedUpdateFromStore: jest.fn(async () => 'launched'),
  skipUpdateVersion: jest.fn(),
}));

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

describe('Update Phase 3 — AppUpdateExperienceCard UI States', () => {
  beforeEach(() => {
    useAppUpdateStore.getState().setUpToDate(0);
  });

  it('renders You are up to date state accurately', () => {
    useAppUpdateStore.getState().setUpToDate(Date.now());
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
    expect(text).toContain("You're up to date");
    expect(text).toContain('v5.5.0 (221)');
    expect(text).toContain('Stable');
    expect(text).toContain('Beta');
    act(() => tree.unmount());
  });

  it('renders Update Available details (versions, changelog, size, date, channel)', () => {
    useAppUpdateStore.getState().setAvailable(
      {
        tagName: 'v5.6.0',
        version: '5.6.0',
        releaseVersionCode: 222,
        title: 'AAK Stream v5.6.0',
        changelog: '• Smooth HDR rendering\n• Faster source switching',
        publishedAt: '2026-11-28T12:00:00Z',
        htmlUrl: 'https://github.com/AytullahAAK/AAK-Stream/releases/tag/v5.6.0',
        prerelease: false,
        assetName: 'aak-stream-v5.6.0.apk',
        downloadUrl:
          'https://github.com/AytullahAAK/AAK-Stream/releases/download/v5.6.0/aak-stream-v5.6.0.apk',
        sizeBytes: 68 * 1024 * 1024,
      },
      Date.now(),
    );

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
    expect(text).toContain('v5.6.0');
    expect(text).toContain('68.0 MB');
    expect(text).toContain('Smooth HDR rendering');
    expect(text).toContain('Download & Verify');
    expect(text).toContain('From v5.5.0');
    act(() => tree.unmount());
  });

  it('renders live download progress and real verification status checklist when ready', () => {
    useAppUpdateStore.getState().setDownloading(32 * 1024 * 1024, 64 * 1024 * 1024);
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
    expect(collectText(tree)).toContain('50% · 32.0 MB of 64.0 MB');
    expect(collectText(tree)).toContain('Cancel Download');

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
    const verifiedText = collectText(tree);
    expect(verifiedText).toContain('APK Integrity');
    expect(verifiedText).toContain('SHA-256 Digest');
    expect(verifiedText).toContain('Matched (abc123def456…)');
    expect(verifiedText).toContain('com.aak.stream · Code 222');
    expect(verifiedText).toContain('Matched Pinned AAK Release Key');
    expect(verifiedText).toContain('Install Update');
    act(() => tree.unmount());
  });

  it('renders specific error categorization for cert mismatch & missing releases', () => {
    useAppUpdateStore
      .getState()
      .setError('No public AAK Stream releases found yet on GitHub.');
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
    expect(collectText(tree)).toContain('No Public Releases Yet');

    act(() => {
      useAppUpdateStore
        .getState()
        .setError('Update APK failed trusted Release Certificate verification.');
    });
    expect(collectText(tree)).toContain('Certificate Verification Failed');
    act(() => tree.unmount());
  });
});
