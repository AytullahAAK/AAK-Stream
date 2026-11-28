import {create} from 'zustand';

interface AmbientState {
  artworkPrimary?: string;
  artworkSecondary?: string;
  sourceKey?: string;
  setAmbientArtwork: (
    primary?: string,
    secondary?: string,
    sourceKey?: string,
  ) => void;
  clearAmbientArtwork: (sourceKey?: string) => void;
}

/**
 * Coordinates subtle artwork-influenced ambient lighting across screens
 * without triggering parent React trees or FlatList cells to re-render.
 */
const useAmbientStore = create<AmbientState>(set => ({
  artworkPrimary: undefined,
  artworkSecondary: undefined,
  sourceKey: undefined,
  setAmbientArtwork: (artworkPrimary, artworkSecondary, sourceKey) =>
    set(state => {
      if (
        state.artworkPrimary === artworkPrimary &&
        state.artworkSecondary === artworkSecondary &&
        state.sourceKey === sourceKey
      ) {
        return state;
      }
      return {artworkPrimary, artworkSecondary, sourceKey};
    }),
  clearAmbientArtwork: sourceKey =>
    set(state => {
      if (sourceKey && state.sourceKey !== sourceKey) {
        return state;
      }
      if (!state.artworkPrimary && !state.artworkSecondary) {
        return state;
      }
      return {
        artworkPrimary: undefined,
        artworkSecondary: undefined,
        sourceKey: undefined,
      };
    }),
}));

export default useAmbientStore;
