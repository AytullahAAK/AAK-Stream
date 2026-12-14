import type {WithSpringConfig} from 'react-native-reanimated';

export type M3MotionSpeed = 'fast' | 'default' | 'slow';

const spring = (dampingRatio: number, stiffness: number): WithSpringConfig => ({
  damping: Math.round(2 * dampingRatio * Math.sqrt(stiffness)),
  stiffness,
  mass: 1,
});

export const M3_MOTION = {
  spatial: {
    fast: spring(0.85, 800),
    default: spring(0.9, 380),
    slow: spring(0.9, 200),
  },
  effects: {
    fast: spring(1, 1600),
    default: spring(1, 900),
    slow: spring(1, 450),
  },
} as const satisfies Record<
  'spatial' | 'effects',
  Record<M3MotionSpeed, WithSpringConfig>
>;
