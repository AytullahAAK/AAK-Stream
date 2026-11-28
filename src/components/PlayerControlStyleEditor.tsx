import React, {useEffect, useRef, useState} from 'react';
import {Platform, Switch, Text, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {Host, Slider} from '@expo/ui/jetpack-compose';
import {fillMaxWidth} from '@expo/ui/jetpack-compose/modifiers';
import {useM3HostTheme} from '../theme/M3PaletteContext';
import {isTV} from '../lib/tv/constants';
import {TVFocusable} from './tv';
import {PlayerControlStyle} from '../lib/player/controlStyle';
import {PlayerBottomControlBar, PlayerControl} from './PlayerControlBar';

export interface StyleEditorPalette {
  text: string;
  muted: string;
  surface: string;
  border?: string;
  activeText: string;
  track: string;
  thumbInactive: string;
}

const DEFAULT_STYLE_EDITOR_PALETTE: StyleEditorPalette = {
  text: '#bbb',
  muted: '#999',
  surface: '#292929',
  activeText: '#111',
  track: '#555',
  thumbInactive: '#bbb',
};

export function StyleSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  color,
  palette = DEFAULT_STYLE_EDITOR_PALETTE,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  color: string;
  palette?: StyleEditorPalette;
  onChange: (value: number) => void;
}) {
  const theme = useM3HostTheme();
  const [preview, setPreview] = useState(value);
  const draft = useRef(value);
  const dirtyRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    draft.current = value;
    dirtyRef.current = false;
    setPreview(value);
  }, [value]);
  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        dirtyRef.current = false;
        onChangeRef.current(draft.current);
      }
    };
  }, []);
  const change = (next: number) => {
    draft.current = Math.max(
      min,
      Math.min(max, Math.round(next / step) * step),
    );
    dirtyRef.current = true;
    setPreview(draft.current);
  };
  const adjust = (delta: number) => {
    change(draft.current + delta);
    dirtyRef.current = false;
    onChange(draft.current);
  };
  const stepButton = (delta: number) => (
    <TVFocusable registerScreenFocus={false} accessibilityRole="button"
      accessibilityLabel={`${delta < 0 ? 'Decrease' : 'Increase'} ${label}`}
      onPress={() => adjust(delta)} borderRadius={18} focusBorderColor={color}
      style={{width: 36, height: 36, borderRadius: 18, backgroundColor: '#262626', alignItems: 'center', justifyContent: 'center'}}>
      <MaterialCommunityIcons name={delta < 0 ? 'minus' : 'plus'} size={22}
        color={(delta < 0 ? preview <= min : preview >= max) ? '#777777' : 'white'} />
    </TVFocusable>
  );
  return (
    <View style={{marginTop: 12}}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 4,
        }}>
        <Text style={{color: palette.text, fontSize: 12, fontWeight: '500', flex: 1}}>
          {label}
        </Text>
        <View
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            borderWidth: palette.border ? 1 : 0,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}>
          <Text style={{color: palette.text, fontSize: 11, fontWeight: '600'}}>
            {format(preview)}
          </Text>
        </View>
      </View>
      {isTV ? (
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4}}>
          {stepButton(-step)}
          <View accessibilityRole="progressbar" accessibilityLabel={label}
            accessibilityValue={{min, max, now: preview, text: format(preview)}}
            style={{flex: 1, height: 6, borderRadius: 3, backgroundColor: palette.track, overflow: 'hidden'}}>
            <View style={{height: '100%', width: `${((preview - min) / (max - min)) * 100}%`, backgroundColor: color}} />
          </View>
          {stepButton(step)}
        </View>
      ) : (
        <Host
          matchContents={{vertical: true}}
          style={{width: '100%'}}
          {...theme}>
          <Slider
            value={preview}
            min={min}
            max={max}
            steps={Math.round((max - min) / step) - 1}
            onValueChange={change}
            onValueChangeFinished={() => {
              dirtyRef.current = false;
              onChange(draft.current);
            }}
            colors={{
              thumbColor: color,
              activeTrackColor: color,
              inactiveTrackColor: palette.track,
            }}
            modifiers={[fillMaxWidth()]}
          />
        </Host>
      )}
    </View>
  );
}

const PREVIEW: PlayerControl[] = [
  {
    id: 'audio',
    title: 'Audio',
    label: 'Japanese',
    shortLabel: 'Ja',
    icon: 'waveform',
    visible: true,
    onPress: () => {},
  },
  {
    id: 'subtitle',
    title: 'Subtitles',
    label: 'English',
    shortLabel: 'En',
    icon: 'subtitles-outline',
    visible: true,
    onPress: () => {},
  },
  {
    id: 'speed',
    title: 'Speed',
    label: '1.0x',
    icon: 'speedometer',
    visible: true,
    onPress: () => {},
  },
];
const percent = (n: number) => `${Math.round(n * 100)}%`;

export function getPlayerControlStyleRows({
  value,
  color,
  palette = DEFAULT_STYLE_EDITOR_PALETTE,
  onChange,
  ambient,
  onAmbientChange,
}: {
  ambient?: {enabled: boolean; intensity: number; spread: number; responseMs: number};
  onAmbientChange?: (value: {enabled: boolean; intensity: number; spread: number; responseMs: number}) => void;
  value: PlayerControlStyle;
  color: string;
  palette?: StyleEditorPalette;
  onChange: (style: PlayerControlStyle) => void;
}) {
  const choices = <K extends 'labels' | 'rightLabels' | 'alignment'>(
    key: K,
    title: string,
    options: [PlayerControlStyle[K], string][],
  ) => (
    <View style={{marginTop: 12}}>
      <Text style={{color: palette.text, fontSize: 12, fontWeight: '500', marginBottom: 8}}>
        {title}
      </Text>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
        {options.map(([option, label]) => (
          <TVFocusable
            key={option}
            registerScreenFocus={false}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{selected: value[key] === option}}
            onPress={() => onChange({...value, [key]: option})}
            borderRadius={18}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 18,
              borderWidth: palette.border && value[key] !== option ? 1 : 0,
              borderColor: palette.border,
              backgroundColor: value[key] === option ? color : palette.surface,
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: value[key] === option ? '600' : '400',
                color: value[key] === option ? palette.activeText : palette.text,
              }}>
              {label}
            </Text>
          </TVFocusable>
        ))}
      </View>
    </View>
  );
  const content = (
    <View>
      <View style={{padding: 12, backgroundColor: '#252B36', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'}}>
        <Text
          numberOfLines={1}
          style={{color: '#E6E9EF', fontSize: 18 * value.scale, fontWeight: '600', marginBottom: 10}}>
          Title preview
        </Text>
        {/* Split like the player so both label styles show. */}
        <PlayerBottomControlBar
          left={['audio', 'subtitle']}
          right={['speed']}
          controls={PREVIEW}
          appearance={value}
          onEdit={() => {}}
          getTVFocusProps={() => ({})}
        />
      </View>
      {Platform.OS === 'android' && ambient && onAmbientChange && (
        <View style={{marginTop: 12}}>
          <TVFocusable
            registerScreenFocus={false}
            accessibilityRole="switch"
            accessibilityLabel="Ambient lighting"
            accessibilityState={{checked: ambient.enabled}}
            onPress={() => onAmbientChange({...ambient, enabled: !ambient.enabled})}
            borderRadius={18}
            style={{padding: 12, borderRadius: 18, backgroundColor: palette.surface, flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <View style={{flex: 1}}>
              <Text style={{color: palette.text, fontSize: 12, fontWeight: '500'}}>Ambient lighting</Text>
              <Text style={{color: palette.muted, fontSize: 11, marginTop: 4}}>
                Soft video colors in the black bars around the picture
              </Text>
            </View>
            <Switch
              value={ambient.enabled}
              focusable={false}
              pointerEvents={isTV ? 'none' : 'auto'}
              importantForAccessibility={isTV ? 'no' : 'auto'}
              accessibilityElementsHidden={isTV}
              accessibilityLabel="Ambient lighting"
              onValueChange={isTV ? undefined : enabled => onAmbientChange({...ambient, enabled})}
              thumbColor={ambient.enabled ? '#fff' : palette.thumbInactive}
              trackColor={{false: palette.track, true: color}}
            />
          </TVFocusable>
          {ambient.enabled && <>
            <StyleSlider
              label="Ambient intensity" value={ambient.intensity}
              min={0} max={1} step={0.05} format={percent} color={color} palette={palette}
              onChange={intensity => onAmbientChange({...ambient, intensity})}
            />
            <StyleSlider
              label="Ambient spread" value={ambient.spread}
              min={0.1} max={3} step={0.05} format={percent} color={color} palette={palette}
              onChange={spread => onAmbientChange({...ambient, spread})}
            />
            <StyleSlider
              label="Ambient responsiveness" value={ambient.responseMs}
              min={16} max={1000} step={2} format={value => `${Math.round(value)} ms`} color={color} palette={palette}
              onChange={responseMs => onAmbientChange({...ambient, responseMs})}
            />
            <Text style={{color: palette.muted, fontSize: 11, marginTop: 4}}>
              Lower values sample more often and blend faster, using more power. Higher values are smoother and lighter.
            </Text>
          </>}
        </View>
      )}
      {choices('labels', 'Bottom left labels', [
        ['full', 'Full'],
        ['short', 'Short'],
        ['hidden', 'Hidden'],
      ])}
      {choices('rightLabels', 'Bottom right labels', [
        ['full', 'Full'],
        ['short', 'Short'],
        ['hidden', 'Hidden'],
      ])}
      {choices('alignment', 'Bottom alignment', [
        ['distributed', 'Even spacing'],
        ['center', 'Centered'],
        ['left', 'Left'],
        ['right', 'Right'],
      ])}
      <StyleSlider
        label="Row background opacity"
        value={value.backgroundOpacity}
        min={0}
        max={1}
        step={0.05}
        format={percent}
        color={color}
        palette={palette}
        onChange={backgroundOpacity => onChange({...value, backgroundOpacity})}
      />
      <TVFocusable registerScreenFocus={false} accessibilityRole="switch"
        accessibilityLabel="Title background"
        accessibilityState={{checked: value.titleBackground}}
        onPress={() => onChange({...value, titleBackground: !value.titleBackground})}
        borderRadius={18}
        style={{
          marginTop: 12, padding: 12, borderRadius: 18, backgroundColor: palette.surface,
          borderWidth: palette.border ? 1 : 0, borderColor: palette.border,
          flexDirection: 'row', alignItems: 'center', gap: 12,
        }}>
        <View style={{flex: 1}}>
          <Text style={{color: palette.text, fontSize: 12, fontWeight: '500'}}>Title background</Text>
          <Text style={{color: palette.muted, fontSize: 11, marginTop: 4}}>
            Use the same rounded background as the control rows
          </Text>
        </View>
        <Switch value={value.titleBackground} focusable={false}
          pointerEvents={isTV ? 'none' : 'auto'}
          importantForAccessibility={isTV ? 'no' : 'auto'} accessibilityElementsHidden={isTV}
          accessibilityLabel="Title background"
          onValueChange={isTV ? undefined : titleBackground => onChange({...value, titleBackground})}
          thumbColor={value.titleBackground ? '#fff' : palette.thumbInactive}
          trackColor={{false: palette.track, true: color}} />
      </TVFocusable>
      <StyleSlider
        label="Seekbar height · track, knob and markers"
        value={value.seekbarScale}
        min={0.75}
        max={2}
        step={0.25}
        format={percent}
        color={color}
        palette={palette}
        onChange={seekbarScale => onChange({...value, seekbarScale})}
      />
      <StyleSlider
        label="Player scale · icons, labels and title"
        value={value.scale}
        min={0.75}
        max={1.4}
        step={0.05}
        format={percent}
        color={color}
        palette={palette}
        onChange={scale => onChange({...value, scale})}
      />
    </View>
  );
  return React.Children.toArray(content.props.children);
}

export default function PlayerControlStyleEditor(props: Parameters<typeof getPlayerControlStyleRows>[0]) {
  return <View>{getPlayerControlStyleRows(props)}</View>;
}
