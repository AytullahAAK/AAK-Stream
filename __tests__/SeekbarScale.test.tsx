import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {StyleSheet, Text, View} from 'react-native';
import {Seekbar} from '../src/components/media-console/components/Seekbar';

it.each([
  [1, 1],
  [1, 2],
  [1.2, 1.5],
])(
  'scales track and knob together at player %s and seekbar %s without scaling seek coordinates',
  (controlScale, seekbarScale) => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <Seekbar
          controlScale={controlScale}
          seekbarScale={seekbarScale}
          seekerFillWidth={150}
          seekerPosition={150}
          cachedPosition={200}
          seekColor="#abcdef"
          seekerPanHandlers={{}}
          setSeekerWidth={jest.fn()}
          time={30}
          duration={120}
          showDuration
          showHours={false}
          showTimeRemaining={false}
          toggleTimer={() => {}}
          resetControlTimeout={() => {}}
          seeking
          previewTime={30}
          thumbnailUri={null}
          thumbnailLoading={false}
          snapPosition={120}
        />,
      );
    });
    const size = controlScale * seekbarScale;
    const views = tree.root.findAllByType(View);
    const styles = views.map(
      view => StyleSheet.flatten(view.props.style) || {},
    );
    const knob = styles.find(
      style => style.backgroundColor === '#abcdef' && style.width === 15 * size,
    )!;
    expect(knob.height).toBe(15 * size);
    const halo = styles.find(
      style => style.width === 27 * size && style.height === 27 * size,
    )!;
    expect(halo.borderRadius).toBe(999);
    const handle = styles.find(style => style.marginLeft === -(28 * size) / 2)!;
    expect(handle.left).toBe(150);
    expect(handle.width).toBe(28 * size);
    const fill = styles.find(
      style => style.backgroundColor === '#abcdef' && style.width === 150,
    )!;
    expect(fill.height).toBe(7 * size);
    expect(
      styles.some(
        style => style.left === 120 - 1.25 * size && style.height === 16 * size,
      ),
    ).toBe(true);
    const container = styles.find(style => style.width === '80%')!;
    expect(container.height).toBe(28 * size);
    expect(container.alignSelf).toBe('center');
    const track = styles.find(
      style =>
        style.backgroundColor === 'rgba(255, 255, 255, 0.22)' &&
        style.height === 7 * size,
    )!;
    expect(track.borderRadius).toBe((7 * size) / 2);
    const row = styles.find(style => style.flexDirection === 'row')!;
    expect(row.alignItems).toBe('center');
    expect(row.marginBottom).toBe(20 + Math.max(44, 44 * controlScale) + controlScale);
    expect(tree.root.findAllByType(Text)[0].props.style.fontSize).toBe(
      11.5 * controlScale,
    );
    act(() => tree.unmount());
  },
);
