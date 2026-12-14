import {create} from 'zustand';

interface OverlayState {
  isProviderPopupOpen: boolean;
  setProviderPopupOpen: (open: boolean) => void;
  isHeroInViewport: boolean;
  setHeroInViewport: (inViewport: boolean) => void;
}

export const useOverlayStore = create<OverlayState>(set => ({
  isProviderPopupOpen: false,
  setProviderPopupOpen: isProviderPopupOpen => set({isProviderPopupOpen}),
  isHeroInViewport: true,
  setHeroInViewport: isHeroInViewport =>
    set(state =>
      state.isHeroInViewport === isHeroInViewport ? state : {isHeroInViewport},
    ),
}));
