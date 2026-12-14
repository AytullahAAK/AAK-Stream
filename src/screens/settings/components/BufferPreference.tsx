import React, {useMemo, useState} from 'react';
import {NativeModules} from 'react-native';
import SettingsSection from '../../../components/ui/SettingsSection';
import SettingsSliderRow from '../../../components/ui/SettingsSliderRow';
import SettingsSwitchRow from '../../../components/ui/SettingsSwitchRow';
import {syncParallelStreaming} from '../../../lib/parallelStreaming';
import {getSafeBufferTotalMB} from '../../../lib/deviceMemory';
import {
  BUFFER_LIMITS,
  PRE_BUFFER_LIMIT_BOUNDS,
  settingsStorage,
} from '../../../lib/storage';

const formatSize = (mb: number) => (mb === 0 ? 'Off' : `${mb} MB`);

const formatPreBufferLimit = (sliderValue: number) => {
  if (sliderValue >= PRE_BUFFER_LIMIT_BOUNDS.unlimitedSliderValue) {
    return 'Full movie';
  }
  if (sliderValue <= 0) {
    return 'Off';
  }
  return sliderValue >= 1024
    ? `${(sliderValue / 1024).toFixed(sliderValue % 1024 === 0 ? 0 : 1)} GB`
    : `${sliderValue} MB`;
};

const syncNativeBufferPolicy = () => {
  NativeModules.VegaRemoteDelivery?.setPreBufferPolicy?.(
    settingsStorage.getEffectiveBufferLimitBytes(),
  );
};

/**
 * Player pre-buffer, forward and back buffer sizes. Disk pre-buffering (full
 * movie by default, or user limit) powers both Main VideoPlayer and Cast;
 * RAM forward/back caps protect ExoPlayer heap memory.
 */
const BufferPreference = () => {
  const safeTotal = useMemo(getSafeBufferTotalMB, []);
  const [fullMovieBuffer, setFullMovieBuffer] = useState(() =>
    settingsStorage.isFullMovieBufferEnabled(),
  );
  const [preBufferSlider, setPreBufferSlider] = useState(() =>
    settingsStorage.isFullMovieBufferEnabled()
      ? PRE_BUFFER_LIMIT_BOUNDS.unlimitedSliderValue
      : settingsStorage.getPreBufferLimitMB(),
  );
  const [parallelStreaming, setParallelStreaming] = useState(() =>
    settingsStorage.getParallelStreaming(),
  );
  const [back, setBack] = useState(() =>
    Math.min(
      settingsStorage.getBackBufferMB(),
      safeTotal - BUFFER_LIMITS.forwardMin,
    ),
  );
  // Forward always leaves one step for the back slider, so neither slider
  // ever collapses to an empty range.
  const forwardLimit = (backMB: number) =>
    Math.min(
      BUFFER_LIMITS.forwardMax,
      safeTotal - Math.max(backMB, BUFFER_LIMITS.step),
    );
  const [forward, setForward] = useState(() =>
    Math.min(settingsStorage.getForwardBufferMB(), forwardLimit(back)),
  );

  const forwardMax = forwardLimit(back);
  const backMax = Math.min(BUFFER_LIMITS.backMax, safeTotal - forward);

  return (
    <SettingsSection title="Buffering">
      <SettingsSwitchRow
        title="Full movie pre-buffering"
        description="Buffers the entire movie ahead onto disk (like Stremio) in both Main Player and Cast Player"
        value={fullMovieBuffer}
        onValueChange={enabled => {
          setFullMovieBuffer(enabled);
          settingsStorage.setFullMovieBufferEnabled(enabled);
          setPreBufferSlider(
            enabled
              ? PRE_BUFFER_LIMIT_BOUNDS.unlimitedSliderValue
              : settingsStorage.getPreBufferLimitMB(),
          );
          syncNativeBufferPolicy();
        }}
      />
      <SettingsSliderRow
        title="Movie pre-buffer limit"
        description={
          fullMovieBuffer
            ? 'Unlimited ahead of playback (slide left to set a custom cap in MB / GB)'
            : `Disk cache limit ahead of playback for Main Player & Cast (${formatPreBufferLimit(preBufferSlider)})`
        }
        icon="database-arrow-down-outline"
        value={preBufferSlider}
        min={PRE_BUFFER_LIMIT_BOUNDS.min}
        max={PRE_BUFFER_LIMIT_BOUNDS.unlimitedSliderValue}
        step={PRE_BUFFER_LIMIT_BOUNDS.step}
        valueDisplay={formatPreBufferLimit(preBufferSlider)}
        widestValue="Full movie"
        onValueChange={next => {
          setPreBufferSlider(next);
        }}
        onValueChangeFinished={next => {
          if (next >= PRE_BUFFER_LIMIT_BOUNDS.unlimitedSliderValue) {
            setFullMovieBuffer(true);
            settingsStorage.setFullMovieBufferEnabled(true);
          } else {
            setFullMovieBuffer(false);
            settingsStorage.setFullMovieBufferEnabled(false);
            settingsStorage.setPreBufferLimitMB(next);
          }
          syncNativeBufferPolicy();
        }}
      />
      <SettingsSliderRow
        title="Forward buffer"
        description={`RAM memory for video loaded ahead of playback. This device: up to ${safeTotal} MB for both buffers`}
        icon="fast-forward"
        value={forward}
        min={BUFFER_LIMITS.forwardMin}
        max={forwardMax}
        step={BUFFER_LIMITS.step}
        valueDisplay={formatSize(forward)}
        widestValue={formatSize(BUFFER_LIMITS.forwardMax)}
        onValueChange={next => {
          setForward(next);
        }}
        onValueChangeFinished={next => settingsStorage.setForwardBufferMB(next)}
      />
      <SettingsSliderRow
        title="Back buffer"
        description="Memory for already-played video, for instant rewind"
        icon="rewind"
        value={back}
        min={0}
        max={backMax}
        step={BUFFER_LIMITS.step}
        valueDisplay={formatSize(back)}
        widestValue={formatSize(BUFFER_LIMITS.backMax)}
        onValueChange={next => {
          setBack(next);
        }}
        onValueChangeFinished={next => settingsStorage.setBackBufferMB(next)}
      />
      <SettingsSwitchRow
        title="Faster playback on slow servers"
        description="When one connection is slower than 1.5 MB/s, loads the next part of the video over up to 4 connections. Direct video links only, not HLS"
        value={parallelStreaming}
        divider={false}
        onValueChange={enabled => {
          setParallelStreaming(enabled);
          settingsStorage.setParallelStreaming(enabled);
          syncParallelStreaming(enabled);
        }}
      />
    </SettingsSection>
  );
};

export default BufferPreference;
