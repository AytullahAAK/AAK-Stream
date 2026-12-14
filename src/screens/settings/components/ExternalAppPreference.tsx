import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {useFocusEffect} from '@react-navigation/native';
import React, {useCallback, useState} from 'react';
import {Image, ScrollView, View} from 'react-native';
import {
  externalAppKey,
  getExternalApp,
  listExternalApps,
  type ExternalApp,
  type ExternalAppKind,
} from '../../../lib/externalApps';
import {mainStorage} from '../../../lib/storage';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import AppText from '../../../components/ui/Text';
import SettingsRow from '../../../components/ui/SettingsRow';
import MaterialDialogSurface from '../../../components/ui/MaterialDialogSurface';
import {TVFocusable} from '../../../components/tv';

export default function ExternalAppPreference({
  kind,
  divider = true,
}: {
  kind: ExternalAppKind;
  divider?: boolean;
}) {
  const colors = useM3Colors();
  const [selected, setSelected] = useState(() => getExternalApp(kind));
  const [apps, setApps] = useState<ExternalApp[]>([]);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      const saved = getExternalApp(kind);
      setSelected(saved);
      if (saved === 'ask') return;

      let active = true;
      void listExternalApps(kind)
        .then(installedApps => {
          if (active) setApps(installedApps);
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }, [kind]),
  );

  const label = kind === 'player' ? 'Preferred player app' : 'Preferred downloader app';
  const choices = [{packageName: 'ask', name: 'Ask every time'}, ...apps];
  const current = choices.find(app => app.packageName === selected);

  return (
    <>
      <SettingsRow
        title={label}
        description={current?.name || selected}
        icon={kind === 'player' ? 'play-box-outline' : 'download-box-outline'}
        divider={divider}
        trailing={
          current?.icon ? (
            <Image
              source={{uri: current.icon}}
              resizeMethod="resize"
              style={{width: 24, height: 24, borderRadius: 6}}
            />
          ) : undefined
        }
        onPress={() => {
          setVisible(true);
          setError('');
          listExternalApps(kind)
            .then(setApps)
            .catch(() => setError('Could not load installed apps.'));
        }}
      />
      <MaterialDialogSurface visible={visible} onDismiss={() => setVisible(false)}>
        <AppText role="headlineSmall" style={{color: colors.onSurface, marginBottom: 14}}>
          {label}
        </AppText>
        <ScrollView style={{maxHeight: 380}} contentContainerStyle={{gap: 6}}>
          {choices.map(app => {
            const isSelected = selected === app.packageName;
            return (
              <TVFocusable
                key={app.packageName}
                accessibilityRole="radio"
                accessibilityLabel={app.name}
                accessibilityState={{checked: isSelected}}
                hasTVPreferredFocus={isSelected}
                onPress={() => {
                  mainStorage.setString(externalAppKey(kind), app.packageName);
                  setSelected(app.packageName);
                  setVisible(false);
                }}
                borderRadius={14}
                style={{
                  minHeight: 52,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: isSelected
                    ? colors.secondaryContainer
                    : colors.surfaceContainer,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                }}>
                <MaterialIcons
                  name={isSelected ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={20}
                  color={isSelected ? colors.primary : colors.onSurfaceVariant}
                />
                {app.icon ? (
                  <Image
                    source={{uri: app.icon}}
                    resizeMethod="resize"
                    style={{width: 28, height: 28, borderRadius: 6}}
                  />
                ) : (
                  <MaterialCommunityIcons
                    name="apps"
                    size={24}
                    color={colors.onSurfaceVariant}
                  />
                )}
                <AppText
                  role={isSelected ? 'titleMedium' : 'bodyLarge'}
                  style={{
                    color: isSelected
                      ? colors.onSecondaryContainer
                      : colors.onSurface,
                    flex: 1,
                  }}>
                  {app.name}
                </AppText>
              </TVFocusable>
            );
          })}
          {!!error && (
            <AppText role="bodySmall" style={{color: colors.error, marginTop: 4}}>
              {error}
            </AppText>
          )}
        </ScrollView>
      </MaterialDialogSurface>
    </>
  );
}
