import {create} from 'zustand';
import {settingsStorage} from '../storage';

interface NavigationPreferencesState {
  glassTabBar: boolean;
  setGlassTabBar: (enabled: boolean) => void;
  hideGlassTabBarInSubpages: boolean;
  setHideGlassTabBarInSubpages: (hide: boolean) => void;
  hideDownloadsTab: boolean;
  setHideDownloadsTab: (hide: boolean) => void;
  showContinueWatching: boolean;
  setShowContinueWatching: (show: boolean) => void;
  showHeroLibraryButton: boolean;
  hideAdultProviders: boolean;
  setHideAdultProviders: (hide: boolean) => void;
  setShowHeroLibraryButton: (show: boolean) => void;
  holdPreviewEnabled: boolean;
  setHoldPreviewEnabled: (enabled: boolean) => void;
  holdPreviewOnlyWhileHolding: boolean;
  setHoldPreviewOnlyWhileHolding: (enabled: boolean) => void;
}

const useNavigationPreferencesStore = create<NavigationPreferencesState>(
  set => ({
    glassTabBar:
      typeof settingsStorage?.isGlassTabBarEnabled === 'function'
        ? settingsStorage.isGlassTabBarEnabled()
        : false,
    setGlassTabBar: enabled => {
      if (typeof settingsStorage?.setGlassTabBarEnabled === 'function') {
        settingsStorage.setGlassTabBarEnabled(enabled);
      }
      set({glassTabBar: enabled});
    },
    hideGlassTabBarInSubpages:
      typeof settingsStorage?.hideGlassTabBarInSubpages === 'function'
        ? settingsStorage.hideGlassTabBarInSubpages()
        : false,
    setHideGlassTabBarInSubpages: hide => {
      if (typeof settingsStorage?.setHideGlassTabBarInSubpages === 'function') {
        settingsStorage.setHideGlassTabBarInSubpages(hide);
      }
      set({hideGlassTabBarInSubpages: hide});
    },
    hideDownloadsTab:
      typeof settingsStorage?.hideDownloadsTab === 'function'
        ? settingsStorage.hideDownloadsTab()
        : false,
    setHideDownloadsTab: hide => {
      if (typeof settingsStorage?.setHideDownloadsTab === 'function') {
        settingsStorage.setHideDownloadsTab(hide);
      }
      set({hideDownloadsTab: hide});
    },
    showContinueWatching:
      typeof settingsStorage?.showContinueWatching === 'function'
        ? settingsStorage.showContinueWatching()
        : true,
    setShowContinueWatching: show => {
      if (typeof settingsStorage?.setShowContinueWatching === 'function') {
        settingsStorage.setShowContinueWatching(show);
      }
      set({showContinueWatching: show});
    },
    showHeroLibraryButton:
      typeof settingsStorage?.showHeroLibraryButton === 'function'
        ? settingsStorage.showHeroLibraryButton()
        : true,
    hideAdultProviders:
      typeof settingsStorage?.hideAdultProviders === 'function'
        ? settingsStorage.hideAdultProviders()
        : false,
    setHideAdultProviders: hide => {
      if (typeof settingsStorage?.setHideAdultProviders === 'function') {
        settingsStorage.setHideAdultProviders(hide);
      }
      set({hideAdultProviders: hide});
    },
    setShowHeroLibraryButton: show => {
      if (typeof settingsStorage?.setShowHeroLibraryButton === 'function') {
        settingsStorage.setShowHeroLibraryButton(show);
      }
      set({showHeroLibraryButton: show});
    },
    holdPreviewEnabled:
      typeof settingsStorage.isHoldPreviewEnabled === 'function'
        ? settingsStorage.isHoldPreviewEnabled()
        : true,
    setHoldPreviewEnabled: enabled => {
      if (typeof settingsStorage.setHoldPreviewEnabled === 'function') {
        settingsStorage.setHoldPreviewEnabled(enabled);
      }
      set({holdPreviewEnabled: enabled});
    },
    holdPreviewOnlyWhileHolding:
      typeof settingsStorage.isHoldPreviewOnlyWhileHolding === 'function'
        ? settingsStorage.isHoldPreviewOnlyWhileHolding()
        : false,
    setHoldPreviewOnlyWhileHolding: enabled => {
      if (
        typeof settingsStorage.setHoldPreviewOnlyWhileHolding === 'function'
      ) {
        settingsStorage.setHoldPreviewOnlyWhileHolding(enabled);
      }
      set({holdPreviewOnlyWhileHolding: enabled});
    },
  }),
);

export default useNavigationPreferencesStore;
