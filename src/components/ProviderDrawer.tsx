import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  View,
  BackHandler,
  StyleSheet,
  TouchableOpacity,
  findNodeHandle,
} from 'react-native';
import AppText from './ui/Text';
// The gesture handler ScrollView lets a held row take over from scrolling.
import {ScrollView} from 'react-native-gesture-handler';
import React, {memo, useCallback, useEffect} from 'react';
import useContentStore from '../lib/zustand/contentStore';
import {
  extensionStorage,
  type ProviderExtension,
} from '../lib/storage/extensionStorage';
import {showAppDialog} from '../lib/zustand/appDialogStore';
import {MaterialIcons} from '@expo/vector-icons';
import {useM3Colors} from '../theme/M3PaletteContext';
import {getThemeFromColors} from '../theme/tokens';
import AakBrandMark from './AakBrandMark';
import {isTV} from '../lib/tv';
import {TVFocusable, TVFocusGuide} from './tv';
import {useTVFocusBorderColor} from '../lib/tv/useTVFocusBorderColor';
import ProviderIcon from './ProviderIcon';
import ProviderAdultBadge from './ProviderAdultBadge';
import {
  useBrowsingProvider,
  useVisibleInstalledProviders,
} from '../lib/hooks/useVisibleProviders';
import ReorderableProviderList from './ReorderableProviderList';
import {useFloatingTabBarInset} from './navigation/FloatingTabBarInsetContext';

interface ProviderDrawerProps {
  onClose: () => void;
  /** Controls hardware back interception while visible. */
  isOpen?: boolean;
  /** Floating translucent popup styling removes drawer side-border & top status bar padding. */
  floating?: boolean;
  onSelectProvider?: (provider: ProviderExtension) => void;
}

const ProviderDrawer = ({
  onClose,
  isOpen = true,
  floating = false,
  onSelectProvider,
}: ProviderDrawerProps) => {
  const provider = useBrowsingProvider();
  const setProvider = useContentStore(state => state.setProvider);
  const installedProviders = useVisibleInstalledProviders();
  const hasSelectedProvider = installedProviders.some(
    item => item.value === provider.value,
  );
  const colors = useM3Colors();
  const {surfaces, glass, isDark} = getThemeFromColors(colors);
  const primary = colors.primary;
  const insets = useSafeAreaInsets();
  const floatingTabBarInset = useFloatingTabBarInset();
  const focusBorderColor = useTVFocusBorderColor(primary);
  const closeRef = React.useRef<View>(null);
  const firstProviderRef = React.useRef<View>(null);
  const [closeNode, setCloseNode] = React.useState<number | null>(null);
  const [firstProviderNode, setFirstProviderNode] = React.useState<number | null>(
    null,
  );

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleSelectProvider = useCallback(
    (item: ProviderExtension) => {
      if (onSelectProvider) onSelectProvider(item);
      else {
        setProvider(item);
        onClose();
      }
    },
    [setProvider, onClose, onSelectProvider],
  );

  const handleRemoveProvider = useCallback((item: ProviderExtension) => {
    const label = item.display_name || 'this source';
    showAppDialog({
      title: `Remove "${label}"?`,
      message:
        'This will uninstall the content source from AAK Stream. Your Watchlist, Downloads, and Watch History stay untouched.',
      variant: 'warning',
      actions: [
        {label: 'Cancel'},
        {
          label: 'Remove',
          variant: 'destructive',
          onPress: () => {
            extensionStorage.uninstallProvider(item.value, item.source?.author);
            const remaining = extensionStorage.getInstalledProviders() || [];
            const store = useContentStore.getState();
            store.setInstalledProviders(remaining);
            if (
              store.provider?.value === item.value &&
              (store.provider?.source?.author ?? '') ===
                (item.source?.author ?? '')
            ) {
              store.setProvider(
                remaining[0] || {
                  value: '',
                  display_name: '',
                  source: {author: '', url: ''},
                  type: '',
                  version: '',
                },
              );
            }
          },
        },
      ],
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => sub.remove();
  }, [handleClose, isOpen]);

  return (
    <TVFocusGuide
      trapFocusLeft={true}
      trapFocusRight={true}
      trapFocusUp={true}
      trapFocusDown={true}
      style={{
        flex: 1,
        backgroundColor: floating
          ? 'transparent'
          : isTV
            ? surfaces.base
            : glass.fillStrong,
        borderRightColor: floating ? 'transparent' : glass.border,
        borderRightWidth: floating ? 0 : StyleSheet.hairlineWidth,
      }}>
      <View
        style={{
          borderBottomColor: glass.border,
          borderBottomWidth: StyleSheet.hairlineWidth,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: floating ? 14 : 16,
          paddingHorizontal: floating ? 18 : 16,
          paddingTop: floating ? 18 : isTV ? 28 : insets.top + 14,
        }}>
        <AakBrandMark size="sm" compact subtitle="Content sources" />
        {isTV ? (
          <TVFocusable
            ref={closeRef}
            onLayout={() => setCloseNode(findNodeHandle(closeRef.current))}
            nextFocusDown={firstProviderNode}
            accessibilityRole="button"
            accessibilityLabel="Close sources popup"
            hasTVPreferredFocus={false}
            onPress={handleClose}
            borderRadius={20}
            focusScale={1.1}
            focusBorderColor={focusBorderColor}
            style={{
              alignItems: 'center',
              backgroundColor: colors.surfaceContainerHigh,
              borderColor: glass.border,
              borderRadius: 20,
              borderWidth: 1,
              height: 40,
              justifyContent: 'center',
              width: 40,
            }}>
            <MaterialIcons name="close" size={22} color={colors.onSurface} />
          </TVFocusable>
        ) : floating ? (
          <TouchableOpacity
            activeOpacity={0.75}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
            accessibilityRole="button"
            accessibilityLabel="Close sources popup"
            onPress={handleClose}
            style={{
              alignItems: 'center',
              backgroundColor: glass.pillFill,
              borderColor: glass.border,
              borderRadius: 18,
              borderWidth: StyleSheet.hairlineWidth,
              height: 36,
              justifyContent: 'center',
              width: 36,
            }}>
            <MaterialIcons name="close" size={18} color={colors.onSurface} />
          </TouchableOpacity>
        ) : null}
      </View>

      <TVFocusGuide
        autoFocus={true}
        trapFocusLeft={true}
        trapFocusRight={true}
        trapFocusUp={false}
        trapFocusDown={true}
        style={{flex: 1}}>
        {isTV ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            className="flex-1 px-2"
            contentContainerStyle={{
              paddingTop: floating ? 8 : 4,
              paddingBottom: floating
                ? 14
                : Math.max(64, floatingTabBarInset),
            }}>
            {/* TV keeps a plain list: rows are picked with the remote. */}
            {installedProviders.map((item, index) => {
              const isSelected = provider.value === item.value;
              // One preferred item only: the selected provider, else the first.
              const isPreferred = hasSelectedProvider
                ? isSelected
                : index === 0;

              return (
                <View
                  key={item.value}
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: 8,
                    marginVertical: 3,
                  }}>
                  <TVFocusable
                    ref={index === 0 ? firstProviderRef : undefined}
                    onLayout={
                      index === 0
                        ? () =>
                            setFirstProviderNode(
                              findNodeHandle(firstProviderRef.current),
                            )
                        : undefined
                    }
                    nextFocusUp={index === 0 ? closeNode : undefined}
                    hasTVPreferredFocus={isPreferred}
                    onPress={() => handleSelectProvider(item)}
                    borderRadius={12}
                    focusScale={1.03}
                    focusBorderColor={focusBorderColor}
                    style={{
                      alignItems: 'center',
                      backgroundColor: isSelected
                        ? colors.secondaryContainer
                        : isDark
                          ? 'rgba(255, 255, 255, 0.04)'
                          : colors.surfaceContainerLow,
                      borderColor: isSelected ? colors.primary : glass.border,
                      borderWidth: 1,
                      borderRadius: 14,
                      flex: 1,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingHorizontal: 16,
                      paddingVertical: 13,
                    }}>
                    {({focused}) => (
                      <>
                        <View
                          style={{
                            alignItems: 'center',
                            flex: 1,
                            flexDirection: 'row',
                            marginRight: 8,
                            minWidth: 0,
                          }}>
                          <ProviderIcon
                            uri={item.icon}
                            name={item.display_name}
                            size={24}
                            background={colors.surfaceContainerHighest}
                            color={
                              focused || isSelected
                                ? primary
                                : colors.onSurfaceVariant
                            }
                          />
                          <AppText
                            role={focused || isSelected ? 'titleMediumEmphasized' : 'titleMedium'}
                            numberOfLines={1}
                            style={{
                              color:
                                focused || isSelected
                                  ? colors.onSurface
                                  : colors.onSurfaceVariant,
                              flexShrink: 1,
                              marginLeft: 10,
                            }}>
                            {item.display_name}
                          </AppText>
                          {item.adult === true && <ProviderAdultBadge />}
                        </View>
                        {isSelected && (
                          <MaterialIcons name="check" size={22} color={primary} />
                        )}
                      </>
                    )}
                  </TVFocusable>
                  <TVFocusable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.display_name}`}
                    onPress={() => handleRemoveProvider(item)}
                    borderRadius={12}
                    focusScale={1.06}
                    focusBorderColor={focusBorderColor}
                    style={{
                      alignItems: 'center',
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.04)'
                        : colors.surfaceContainerLow,
                      borderColor: glass.border,
                      borderRadius: 12,
                      borderWidth: 1,
                      height: 44,
                      justifyContent: 'center',
                      width: 44,
                    }}>
                    <MaterialIcons
                      name="close"
                      size={18}
                      color={colors.onSurfaceVariant}
                    />
                  </TVFocusable>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <ReorderableProviderList
            providers={installedProviders}
            selectedValue={provider.value}
            primary={primary}
            contentPaddingTop={floating ? 8 : 4}
            contentPaddingBottom={floating ? 14 : Math.max(64, floatingTabBarInset)}
            onSelect={handleSelectProvider}
            onRemove={handleRemoveProvider}
          />
        )}
      </TVFocusGuide>
    </TVFocusGuide>
  );
};

export default memo(ProviderDrawer);
