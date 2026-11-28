import React, {memo, useEffect, useRef, useState} from 'react';
import {BackHandler, Modal, Pressable, ScrollView, Text, View, findNodeHandle, useWindowDimensions} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {isTV} from '../lib/tv/constants';
import {settingsStorage} from '../lib/storage';
import {TVFocusable, TVFocusGuide} from './tv';
import PlayerControlArrangement from './PlayerControlArrangement';
import PlayerControlStyleEditor from './PlayerControlStyleEditor';
import PlayerSubtitleStyleEditor, {readSubtitleQuickStyle, SubtitleQuickStyle} from './PlayerSubtitleStyleEditor';
import {defaultPlayerControlStyle, PlayerControlStyle} from '../lib/player/controlStyle';
import {DEFAULT_HIDDEN_PLAYER_CONTROLS, defaultPlayerControlLayout, getTopControlLimit, PlayerControlId, PlayerControlLayout} from '../lib/player/controlLayout';
import type {PlayerControl} from './PlayerControlBar';

type Ambient = {enabled: boolean; intensity: number; spread: number; responseMs: number};
const resolveDarkSurfaceAccent = (color: string): string => {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return '#E5B567';
  const int = parseInt(match[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.35 ? '#E5B567' : color;
};
type Props = {
  layout: PlayerControlLayout;
  controls: PlayerControl[];
  color: string;
  hiddenControls?: PlayerControlId[];
  appearance?: PlayerControlStyle;
  onClose: () => void;
  onHaptic?: () => void;
  onSave: (layout: PlayerControlLayout, hidden: PlayerControlId[], style: PlayerControlStyle,
    ambient?: Ambient, subtitle?: SubtitleQuickStyle) => void;
};
function PlayerControlEditor({layout, controls, color, hiddenControls, appearance,
  onClose, onSave, onHaptic}: Props) {
  const accentColor = resolveDarkSurfaceAccent(color);
  const {width, height} = useWindowDimensions();
  const arrangeTabRef = useRef<View>(null);
  const [arrangeTabHandle, setArrangeTabHandle] = useState<number>();
  const [entryHandle, setEntryHandle] = useState<number>();
  const [tab, setTab] = useState<'arrange' | 'style' | 'subtitles'>('arrange');
  const [draft, setDraft] = useState(layout);
  const [hidden, setHidden] = useState(() => hiddenControls ?? [...DEFAULT_HIDDEN_PLAYER_CONTROLS]);
  const [style, setStyle] = useState(appearance || defaultPlayerControlStyle());
  const [subtitle, setSubtitle] = useState(readSubtitleQuickStyle);
  const [ambient, setAmbient] = useState<Ambient>(() => ({
    enabled: settingsStorage.isAmbientVideoEnabled(), intensity: settingsStorage.getAmbientIntensity(),
    spread: settingsStorage.getAmbientSpread(), responseMs: settingsStorage.getAmbientResponseMs(),
  }));
  const snapshot = JSON.stringify([draft, hidden, style, ambient, subtitle]);
  const saved = useRef(snapshot);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => {
    if (saved.current === snapshot) return;
    saved.current = snapshot;
    save.current(draft, hidden, style, ambient, subtitle);
  }, [snapshot, draft, hidden, style, ambient, subtitle]);
  useEffect(() => {
    if (isTV) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  const editorBody = (
      <GestureHandlerRootView style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.62)',
        alignItems: 'center', justifyContent: 'center', paddingVertical: 8}}>
        <Pressable
          onPress={onClose}
          style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
        />
        <TVFocusGuide trapFocusLeft trapFocusRight trapFocusUp trapFocusDown
          style={{width: '92%', maxWidth: 600, maxHeight: height - 24, padding: 14,
            borderRadius: 22, backgroundColor: '#151515', borderWidth: 1, borderColor: '#333'}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10}}>
            <Text style={{flex: 1, color: '#eee', fontSize: 16}}>Player controls</Text>
            <TVFocusable accessibilityLabel="Reset" onPress={() => {
              if (tab === 'arrange') {setDraft(defaultPlayerControlLayout()); setHidden([...DEFAULT_HIDDEN_PLAYER_CONTROLS]);}
              else if (tab === 'style') {
                setStyle(defaultPlayerControlStyle());
                setAmbient({enabled: true, intensity: 1, spread: 1.5, responseMs: 16});
              } else setSubtitle({fontSize: 16, textOpacity: 1, opacity: 0, paddingBottom: 10});
            }} style={{padding: 8}}><Text style={{color: '#bbb'}}>Reset</Text></TVFocusable>
            <TVFocusable hasTVPreferredFocus accessibilityLabel="Close" onPress={onClose}
              style={{padding: 8}}><Text style={{color: accentColor}}>Close</Text></TVFocusable>
          </View>
          <View style={{flexDirection: 'row', gap: 8, marginBottom: 10}}>
            {(['arrange', 'style', 'subtitles'] as const).map(item => (
              <TVFocusable key={item} ref={item === 'arrange' ? arrangeTabRef : undefined}
                onLayout={item === 'arrange' ? () => { const handle = findNodeHandle(arrangeTabRef.current); if (handle) setArrangeTabHandle(handle); } : undefined}
                nextFocusDown={tab === 'arrange' ? entryHandle : undefined}
                registerScreenFocus={false} accessibilityRole="tab"
                accessibilityLabel={item === 'arrange' ? 'Arrange' : item === 'style' ? 'Style' : 'Subtitles'}
                accessibilityState={{selected: tab === item}} onPress={() => setTab(item)}
                style={{paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16,
                  backgroundColor: tab === item ? '#353535' : '#202020'}}>
                <Text style={{color: tab === item ? 'white' : '#999'}}>
                  {item === 'arrange' ? 'Arrange' : item === 'style' ? 'Style' : 'Subtitles'}
                </Text>
              </TVFocusable>
            ))}
          </View>
          {tab === 'arrange' ? (
            <PlayerControlArrangement exitUpHandle={arrangeTabHandle} onEntryHandle={setEntryHandle} layout={draft} hiddenControls={hidden} controls={controls}
              color={accentColor} limit={getTopControlLimit(width / style.scale)} onHaptic={onHaptic}
              onChange={(next, nextHidden) => {setDraft(next); setHidden(nextHidden);}} />
          ) : (
            <ScrollView style={{flexShrink: 1}} showsVerticalScrollIndicator={false}>
              {tab === 'style' ? <PlayerControlStyleEditor value={style} color={accentColor}
                ambient={ambient} onAmbientChange={setAmbient} onChange={setStyle} />
                : <PlayerSubtitleStyleEditor value={subtitle} color={accentColor} onChange={setSubtitle} />}
            </ScrollView>
          )}
        </TVFocusGuide>
      </GestureHandlerRootView>
  );
  if (!isTV) {
    return (
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 120,
          elevation: 120,
        }}>
        {editorBody}
      </View>
    );
  }
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent
      onRequestClose={onClose} animationType="fade">
      {editorBody}
    </Modal>
  );
}
export default memo(PlayerControlEditor);
