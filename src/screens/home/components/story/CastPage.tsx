import React from 'react';
import { Image, Linking, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AppText from '../../../../components/ui/Text';
import { useM3Colors } from '../../../../theme/M3PaletteContext';
import type { TmdbStoryData } from '../../../../lib/hooks/useTmdbStory';
import { TVFocusable } from '../../../../components/tv';
import { getTmdbImage, SectionHeading } from './storyUtils';
import {isTV} from '../../../../lib/tv/constants';

interface CastPageProps {
  data: TmdbStoryData;
  onInteract?: () => void;
}

const getInitials = (name: string): string => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const openPersonProfile = (id: number | string | undefined, name: string) => {
  if (typeof id === 'string' && id.startsWith('nm')) {
    Linking.openURL(`https://www.imdb.com/name/${id}/`);
    return;
  }
  if (
    typeof id === 'number' ||
    (typeof id === 'string' && /^\d+$/.test(id.trim()))
  ) {
    Linking.openURL(`https://www.themoviedb.org/person/${id}`);
    return;
  }
  if (name.trim()) {
    Linking.openURL(
      `https://www.imdb.com/find/?q=${encodeURIComponent(name.trim())}&s=nm`,
    );
  }
};

export const CastPage: React.FC<CastPageProps> = ({ data, onInteract }) => {
  const colors = useM3Colors();
  const crew = data.crew ?? [];
  const hasAnyPortrait = data.cast.some(person =>
    Boolean(getTmdbImage(person.profilePath, 'w342')),
  );

  return (
    <>
      {data.cast.length > 0 ? (
        <>
          <SectionHeading
            icon="account-group-outline"
            title={`Cast (${data.cast.length})`}
          />
          <View
            style={
              !hasAnyPortrait && !isTV
                ? { gap: 10 }
                : { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }
            }>
            {data.cast.map((person, index) => {
              const image = getTmdbImage(person.profilePath, 'w342');
              const initials = getInitials(person.name);

              if (!hasAnyPortrait && !isTV) {
                return (
                  <TVFocusable
                    key={`${person.id}-${index}`}
                    borderRadius={18}
                    focusScale={1.02}
                    onPress={() => {
                      onInteract?.();
                      openPersonProfile(person.id, person.name);
                    }}
                    style={{
                      alignItems: 'center',
                      backgroundColor: colors.surfaceContainerLow,
                      borderColor: colors.outlineVariant,
                      borderRadius: 18,
                      borderWidth: 1,
                      flexDirection: 'row',
                      gap: 14,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      width: '100%',
                    }}>
                    <View
                      style={{
                        alignItems: 'center',
                        backgroundColor: colors.primaryContainer,
                        borderColor: colors.outlineVariant,
                        borderRadius: 23,
                        borderWidth: 1,
                        height: 46,
                        justifyContent: 'center',
                        width: 46,
                      }}>
                      <AppText
                        role="titleMediumEmphasized"
                        style={{ color: colors.onPrimaryContainer }}>
                        {initials}
                      </AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText
                        role="titleMediumEmphasized"
                        numberOfLines={1}
                        style={{ color: colors.onSurface }}>
                        {person.name}
                      </AppText>
                      {person.character ? (
                        <AppText
                          role="bodySmall"
                          numberOfLines={1}
                          style={{ color: colors.onSurfaceVariant, marginTop: 2 }}>
                          {person.character}
                        </AppText>
                      ) : null}
                    </View>
                    <MaterialCommunityIcons
                      name="arrow-top-right"
                      size={18}
                      color={colors.onSurfaceVariant}
                    />
                  </TVFocusable>
                );
              }

              return (
                <TVFocusable
                  key={`${person.id}-${index}`}
                  borderRadius={22}
                  focusScale={1.03}
                  onPress={() => {
                    onInteract?.();
                    openPersonProfile(person.id, person.name);
                  }}
                  style={{
                    backgroundColor: colors.surfaceContainerLow,
                    borderColor: colors.outlineVariant,
                    borderRadius: 22,
                    borderWidth: 1,
                    flexGrow: 0,
                    overflow: 'hidden',
                    width: isTV ? 170 : '48%',
                  }}>
                  {image ? (
                    <Image
                      source={{ uri: image }}
                      resizeMode="cover"
                      resizeMethod="resize"
                      style={{
                        aspectRatio: 0.78,
                        backgroundColor: colors.surfaceContainer,
                        width: '100%',
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        alignItems: 'center',
                        aspectRatio: 0.78,
                        backgroundColor: colors.surfaceContainer,
                        justifyContent: 'center',
                        width: '100%',
                      }}>
                      <View
                        style={{
                          alignItems: 'center',
                          backgroundColor: colors.primaryContainer,
                          borderRadius: 34,
                          height: 68,
                          justifyContent: 'center',
                          width: 68,
                        }}>
                        <AppText
                          role="titleLargeEmphasized"
                          style={{ color: colors.onPrimaryContainer }}>
                          {initials}
                        </AppText>
                      </View>
                    </View>
                  )}
                  <View style={{ padding: 12 }}>
                    <AppText
                      role="labelLargeEmphasized"
                      numberOfLines={2}
                      style={{ color: colors.onSurface }}>
                      {person.name}
                    </AppText>
                    {person.character ? (
                      <AppText
                        role="bodySmall"
                        numberOfLines={2}
                        style={{ color: colors.onSurfaceVariant, marginTop: 3 }}>
                        {person.character}
                      </AppText>
                    ) : null}
                  </View>
                </TVFocusable>
              );
            })}
          </View>
        </>
      ) : null}

      {crew.length > 0 ? (
        <View style={{ marginTop: data.cast.length > 0 ? 28 : 0 }}>
          <SectionHeading
            icon="movie-edit-outline"
            title={`Crew & filmmakers (${crew.length})`}
          />
          <View style={{ gap: 10 }}>
            {crew.map((person, index) => {
              const image = getTmdbImage(person.profilePath, 'w342');
              const initials = getInitials(person.name);
              const roleLabel =
                person.job && person.department && person.job !== person.department
                  ? `${person.job} · ${person.department}`
                  : person.job || person.department;
              return (
                <TVFocusable
                  key={`crew-${person.id}-${index}`}
                  borderRadius={18}
                  focusScale={1.02}
                  onPress={() => {
                    onInteract?.();
                    openPersonProfile(person.id, person.name);
                  }}
                  style={{
                    alignItems: 'center',
                    backgroundColor: colors.surfaceContainerLow,
                    borderColor: colors.outlineVariant,
                    borderRadius: 18,
                    borderWidth: 1,
                    flexDirection: 'row',
                    gap: 14,
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    width: '100%',
                  }}>
                  {image ? (
                    <Image
                      source={{ uri: image }}
                      resizeMode="cover"
                      resizeMethod="resize"
                      style={{
                        backgroundColor: colors.surfaceContainer,
                        borderRadius: 22,
                        height: 44,
                        width: 44,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        alignItems: 'center',
                        backgroundColor: colors.secondaryContainer,
                        borderColor: colors.outlineVariant,
                        borderRadius: 22,
                        borderWidth: 1,
                        height: 44,
                        justifyContent: 'center',
                        width: 44,
                      }}>
                      <AppText
                        role="labelLargeEmphasized"
                        style={{ color: colors.onSecondaryContainer }}>
                        {initials}
                      </AppText>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <AppText
                      role="titleMediumEmphasized"
                      numberOfLines={1}
                      style={{ color: colors.onSurface }}>
                      {person.name}
                    </AppText>
                    {roleLabel ? (
                      <AppText
                        role="bodySmall"
                        numberOfLines={1}
                        style={{ color: colors.onSurfaceVariant, marginTop: 2 }}>
                        {roleLabel}
                      </AppText>
                    ) : null}
                  </View>
                  <MaterialCommunityIcons
                    name="arrow-top-right"
                    size={18}
                    color={colors.onSurfaceVariant}
                  />
                </TVFocusable>
              );
            })}
          </View>
        </View>
      ) : null}
    </>
  );
};

export default CastPage;
