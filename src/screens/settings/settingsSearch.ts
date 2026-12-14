import type {SettingsStackParamList} from '../../App';

type SearchEntry = {
  label: string;
  page: string;
  route: Exclude<keyof SettingsStackParamList, 'Info'>;
  target?: string;
  keywords?: string;
  standalone?: boolean;
  phoneOnly?: boolean;
};

const entries: SearchEntry[] = [
  {label: 'DNS', page: 'Network', route: 'Settings', keywords: 'dns over https doh network'},
  {label: 'Provider Manager', page: 'Provider tools', route: 'Extensions', keywords: 'extensions install sources repositories zenda-cross content sources'},
  {label: 'Profile & Account', page: 'Account & Membership', route: 'AccountProfile', keywords: 'account sign in login google profile avatar'},
  {label: 'Sign In / Create Account', page: 'Account & Membership', route: 'AccountAuth', keywords: 'login register forgot password google email'},
  {label: 'AAK Premium', page: 'Account & Membership', route: 'AAKPremium', keywords: 'membership subscription plans payment billing'},
  {label: 'My Devices', page: 'Account & Membership', route: 'MyDevices', keywords: 'devices activation hardware code request'},
  {label: 'Privacy & Security', page: 'Account & Membership', route: 'PrivacySecurity', keywords: 'activation keystore privacy security'},
  {label: 'Downloads', page: 'Downloads', route: 'DownloadsStack', keywords: 'offline saved videos'},
  ...['Appearance', 'Theme mode', 'Light', 'Dark', 'System default', 'Wallpaper colors', 'Accent color', 'Dynamic info accent'].map(
    (label): SearchEntry => ({label, page: 'Appearance', route: 'Appearance', keywords: 'theme light dark system wallpaper color matte'}),
  ),
  ...['Preferences', 'Auto update providers', 'Hide 18+ providers', 'Provider verification windows', 'Haptic feedback',
    'Hold to preview', 'Hero Add to Library', 'External downloader', 'Preferred downloader app', 'Skip in-app webview', 'Usage and crash reports', 'Excluded qualities',
    'TMDB API key', 'Download location', 'Reset download location', 'Concurrent Downloads', 'Connections per download',
    'Automatically try next server'].map(
    (label): SearchEntry => ({
      label,
      page: 'Preferences',
      route: 'Preferences',
      target: label === 'TMDB API key' ? 'Custom TMDB API key' : undefined,
      keywords:
        label === 'Hold to preview'
          ? 'preview trailer gif video hold long press'
          : undefined,
    }),
  ),
  {label: 'Only show preview while holding', page: 'Preferences', route: 'Preferences', keywords: 'preview hold release trailer gif video', phoneOnly: true},
  ...['Player settings', 'Open videos from other apps', 'Playback speed', 'Default video fit', 'Ambient lighting',
    'Ambient intensity', 'Ambient spread', 'Ambient responsiveness', 'External player', 'Preferred player app',
    'Notification media controls', 'Seek interval', 'Auto play next episode',
    'Show remaining time', 'Swipe gestures', 'Volume boost', 'Download full torrent',
    'Full movie pre-buffering', 'Movie pre-buffer limit',
    'Forward buffer', 'Back buffer', 'Faster playback on slow servers'].map(
    (label): SearchEntry => ({label, page: 'Player settings', route: 'PlayerSettings'}),
  ),
  {label: 'Auto-rotate', page: 'Player settings', route: 'PlayerSettings', keywords: 'auto rotate orientation portrait landscape', phoneOnly: true},
  ...['Ask for local file first', 'Always cast mode'].map(
    (label): SearchEntry => ({label, page: 'Player settings', route: 'PlayerSettings', phoneOnly: true}),
  ),
  {label: 'Control layout', page: 'Player settings', route: 'PlayerControlSettings', keywords: 'rearrange buttons player controls'},
  ...['Subtitle style', 'Font size', 'Font style', 'Text color', 'Edge & shadow effect',
    'Outline & shadow color', 'Outline & shadow size', 'Text opacity', 'Background opacity',
    'Bottom elevation', 'Reset to defaults'].map(
    (label): SearchEntry => ({label, page: 'Subtitle style', route: 'SubTitlesPreferences', keywords: 'captions'}),
  ),
  ...['Data management', 'Sync', 'Clear watch progress', 'Clear cache', 'Clear WebView data',
    'Export backup', 'Import backup', 'Erase all local data'].map(
    (label): SearchEntry => ({label, page: 'Data management', route: 'DataManagement'}),
  ),
  {label: 'About & updates', page: 'AAK Stream', route: 'About', keywords: 'app information version aak'},
  ...['Version', 'Download updates in AAK Stream', 'Check on startup', 'Update channel', 'Check for updates',
    'Detailed logging', 'Export logs', 'Clear logs'].map(
    (label): SearchEntry => ({
      label,
      page: 'About & updates',
      route: 'About',
      standalone: ['Download updates in AAK Stream', 'Check on startup', 'Update channel', 'Check for updates'].includes(label),
      phoneOnly: ['Detailed logging', 'Export logs', 'Clear logs'].includes(label),
      keywords: label === 'Update channel' ? 'stable beta prerelease nightly' : undefined,
    }),
  ),
];

export function searchSettings(query: string, platform: {isTV: boolean; isPlayStore: boolean}) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];

  return entries
    .filter(entry => !(entry.phoneOnly && platform.isTV) && !(entry.standalone && platform.isPlayStore))
    .map(entry => {
      if (!platform.isPlayStore || entry.route !== 'About') return entry;
      return {
        ...entry,
        label: entry.label === 'About & updates' ? 'About AAK Stream' : entry.label,
        page: entry.page === 'About & updates' ? 'About AAK Stream' : entry.page,
      };
    })
    .filter(entry => {

      const searchable = `${entry.label} ${entry.keywords ?? ''}`.toLowerCase();
      return terms.every(term => searchable.includes(term));
    });
}
