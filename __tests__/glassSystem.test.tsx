import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
jest.mock('expo-blur', () => ({BlurView: 'BlurView'}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
import {
  EmptyStateView,
  GlassBottomSheet,
  GlassButton,
  GlassCapsule,
  GlassCard,
  GlassDialog,
  GlassNavigationSurface,
  GlassSurface,
  SectionHeading,
} from '../src/components/ui/GlassSystem';

let mockIsDark = true;

jest.mock('../src/theme/M3PaletteContext', () => ({
  useM3Colors: () =>
    mockIsDark
      ? {
          background: '#111316',
          surface: '#111316',
          surfaceContainer: '#1F2127',
          surfaceContainerLow: '#181A1F',
          surfaceContainerHigh: '#262930',
          surfaceContainerHighest: '#30343D',
          onSurface: '#E3E3E6',
          onSurfaceVariant: '#9AA0A6',
          onBackground: '#E3E3E6',
          primary: '#E3E3E6',
          onPrimary: '#1A1C1E',
          secondaryContainer: '#2B2F37',
          onSecondaryContainer: '#E3E3E6',
          outlineVariant: '#2B2F37',
          error: '#FFB4AB',
          errorContainer: '#93000A',
          onErrorContainer: '#FFDAD6',
        }
      : {
          background: '#F8F9FA',
          surface: '#F8F9FA',
          surfaceContainer: '#ECEFF4',
          surfaceContainerLow: '#F2F4F8',
          surfaceContainerHigh: '#E3E7ED',
          surfaceContainerHighest: '#DCE0E8',
          onSurface: '#1A1C1E',
          onSurfaceVariant: '#5F6368',
          onBackground: '#1A1C1E',
          primary: '#1A1C1E',
          onPrimary: '#F8F9FA',
          secondaryContainer: '#E6E9F0',
          onSecondaryContainer: '#1A1C1E',
          outlineVariant: '#E0E3E7',
          error: '#B3261E',
          errorContainer: '#F9DEDC',
          onErrorContainer: '#410E0B',
        },
}));

jest.mock(
  '@expo/vector-icons/MaterialCommunityIcons',
  () => 'MaterialCommunityIcons',
);

describe('Liquid Glass UI System', () => {
  it('renders translucent Liquid Glass surfaces in dark mode and mounts BlurView when a BlurTarget is active', () => {
    mockIsDark = true;
    const {BlurTargetProvider} = require('../src/components/BlurTargetContext');
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BlurTargetProvider value={{} as any}>
          <GlassSurface intensity="medium">
            <Text>Surface</Text>
          </GlassSurface>
          <GlassCard>
            <Text>Card</Text>
          </GlassCard>
          <GlassNavigationSurface>
            <Text>Nav</Text>
          </GlassNavigationSurface>
        </BlurTargetProvider>,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('rgba(24, 30, 44');
    expect(json).toContain('BlurView');
    expect(json).toContain('LinearGradient');
    act(() => tree.unmount());
  });

  it('switches to frosted light glass tokens when theme is light', () => {
    mockIsDark = false;
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <GlassCard>
          <Text>Light Card</Text>
        </GlassCard>,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('rgba(255, 253, 249');
    act(() => tree.unmount());
  });

  it('renders buttons, capsules, centered dialogs, and bottom sheets', () => {
    mockIsDark = true;
    const onPress = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <>
          <GlassButton onPress={onPress} accessibilityLabel="Action">
            <Text>Btn</Text>
          </GlassButton>
          <GlassCapsule onPress={onPress} accessibilityLabel="Pill">
            <Text>Pill</Text>
          </GlassCapsule>
          <GlassDialog visible onDismiss={onPress}>
            <Text>Dialog</Text>
          </GlassDialog>
          <GlassBottomSheet visible onDismiss={onPress}>
            <Text>Sheet</Text>
          </GlassBottomSheet>
        </>,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Btn');
    expect(json).toContain('Pill');
    expect(json).toContain('Dialog');
    expect(json).toContain('Sheet');
    act(() => tree.unmount());
  });

  it('renders EmptyStateView (default & error) and SectionHeading', () => {
    mockIsDark = true;
    const onAction = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <>
          <SectionHeading title="Available providers" badgeText={5} />
          <EmptyStateView
            title="No providers"
            message="Add a source"
            actionLabel="Retry"
            onAction={onAction}
          />
          <EmptyStateView
            compact
            isError
            title="Load failed"
            message="Network error"
          />
        </>,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Available providers');
    expect(json).toContain('No providers');
    expect(json).toContain('Retry');
    expect(json).toContain('Load failed');
    act(() => tree.unmount());
  });
});
