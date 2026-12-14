import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useState} from 'react';
import {reconcileCompletedDownloadOutputs} from '../../../lib/downloadReconciliation';
import {View} from 'react-native';
import {TVFocusable} from '../../../components/tv';
import AppText from '../../../components/ui/Text';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';
import useDownloadsStore, {
  selectMissingDownloads,
} from '../../../lib/zustand/downloadsStore';
import {useShallow} from 'zustand/react/shallow';
import {useM3Colors} from '../../../theme/M3PaletteContext';

const MissingDownloadsSection = ({primary: _primary}: {primary: string}) => {
  const colors = useM3Colors();
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const focusBorderColor = useTVFocusBorderColor();
  const missing = useDownloadsStore(useShallow(selectMissingDownloads));
  const removeDownload = useDownloadsStore(state => state.removeDownload);

  if (missing.length === 0) {
    return null;
  }

  return (
    <View className="mb-5">
      <View className="mb-3 flex-row items-center justify-between" style={{gap: 12}}>
        <AppText
          role="titleLargeEmphasized"
          className="flex-1"
          style={{color: colors.onBackground}}>
          Missing Downloads
        </AppText>
        <TVFocusable
          accessibilityRole="button"
          accessibilityLabel="Remove all missing downloads"
          disabled={checkingId !== null}
          onPress={() => {
            // One store update/persistence write, even for a large missing list.
            useDownloadsStore.setState(state => ({
              downloads: Object.fromEntries(
                Object.entries(state.downloads).filter(([, item]) => item.status !== 'missing'),
              ),
            }));
          }}
          borderRadius={14}
          focusScale={1.05}
          focusBorderColor={focusBorderColor}
          style={{
            backgroundColor: colors.surfaceContainerHighest,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}>
          <AppText role="labelLargeEmphasized" style={{color: colors.onSurface}}>
            Remove all
          </AppText>
        </TVFocusable>
      </View>
      {missing.map(item => (
        <View
          key={item.id}
          className="mb-3 flex-row items-center p-3"
          style={{
            backgroundColor: colors.errorContainer,
            borderRadius: 20,
          }}>
          <View
            className="h-11 w-11 items-center justify-center"
            style={{
              backgroundColor: colors.error,
              borderRadius: 16,
            }}>
            <MaterialCommunityIcons
              name="file-alert-outline"
              size={24}
              color={colors.onError}
            />
          </View>
          <View className="ml-3 flex-1">
            <AppText
              role="bodyMediumEmphasized"
              style={{color: colors.onErrorContainer}}
              numberOfLines={1}>
              {item.title}
            </AppText>
            <AppText
              role="bodySmall"
              className="mt-1"
              style={{color: colors.onErrorContainer}}
              numberOfLines={2}>
              {item.errorMessage}
            </AppText>
          </View>
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel={'Recheck download ' + item.title}
            disabled={checkingId !== null}
            onPress={() => {
              setCheckingId(item.id);
              reconcileCompletedDownloadOutputs(undefined, new Set([item.id]))
                .finally(() => setCheckingId(null));
            }}
            borderRadius={14}
            focusBorderColor={focusBorderColor}
            style={{paddingHorizontal: 8, paddingVertical: 8}}>
            <AppText role="labelMediumEmphasized" style={{color: colors.onErrorContainer}}>
              {checkingId === item.id ? 'Checking…' : 'Recheck'}
            </AppText>
          </TVFocusable>
          <TVFocusable
            accessibilityRole="button"
            accessibilityLabel={`Remove missing download ${item.title}`}
            onPress={() => removeDownload(item.id)}
            borderRadius={14}
            focusScale={1.05}
            focusBorderColor={focusBorderColor}
            style={{
              backgroundColor: colors.surfaceContainerHighest,
              borderRadius: 14,
              marginLeft: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}>
            <AppText
              role="labelLargeEmphasized"
              style={{color: colors.onSurface}}>
              Remove
            </AppText>
          </TVFocusable>
        </View>
      ))}
    </View>
  );
};

export default MissingDownloadsSection;
