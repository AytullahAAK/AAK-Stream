import {NativeModules, Platform} from 'react-native';
import BootSplash from 'react-native-bootsplash';

// Hard safety cap: 1280 ms theater ribbon reveal + exit zoom buffer.
export const SPLASH_FALLBACK_HIDE_MS = 2400;

interface AnimatedSplashNativeModule {
  hide?: (fade: boolean) => Promise<boolean>;
}

export async function hideBootSplash(options?: {fade?: boolean}): Promise<void> {
  const fade = Boolean(options?.fade);
  const animatedSplash =
    Platform.OS === 'android'
      ? (NativeModules.AnimatedSplash as AnimatedSplashNativeModule | undefined)
      : undefined;

  await Promise.all([
    BootSplash.hide(options),
    animatedSplash?.hide ? animatedSplash.hide(fade) : Promise.resolve(),
  ]);
}
