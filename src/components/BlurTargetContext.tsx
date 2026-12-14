import React, {createContext, useContext} from 'react';
import type {View} from 'react-native';

export const BlurTargetContext = createContext<View | undefined>(undefined);

export const BlurTargetProvider = BlurTargetContext.Provider;

export const useBlurTarget = (): View | undefined =>
  useContext(BlurTargetContext);
