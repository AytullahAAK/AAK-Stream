import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..');
const read = (relPath: string) =>
  fs.readFileSync(path.join(root, relPath), 'utf8');

describe('AAK Stream branding cleanup invariants', () => {
  it('uses AAK Stream identity in Android resources and Expo config', () => {
    const stringsXml = read('android/app/src/main/res/values/strings.xml');
    expect(stringsXml).toContain('<string name="app_name">AAK Stream</string>');

    const appConfig = read('app.config.js');
    expect(appConfig).toContain("name: 'AAK Stream'");
    expect(appConfig).toContain("displayName: 'AAK Stream'");
    expect(appConfig).toContain("slug: 'aak-stream'");
    expect(appConfig).toContain("com.aak.stream");
    expect(appConfig).not.toContain('vega-org');
  });

  it('removes obsolete Vega community links from constants while keeping flags', () => {
    const constants = read('src/lib/constants.ts');
    expect(constants).toContain("name: 'AAK Stream'");
    expect(constants).toContain('export const FLAGS');
    expect(constants).not.toContain('vega-org/vega-app');
    expect(constants).not.toContain('discord.gg');
    expect(constants).not.toContain('github.com/sponsors/Zenda-Cross');
  });

  it('uses AAK Stream copy in user-facing services and screens', () => {
    const checkedFiles = [
      'src/lib/backup.ts',
      'src/lib/downloadLocation.ts',
      'src/lib/externalApps.ts',
      'src/lib/sync/mobileManifestStorage.ts',
      'src/lib/remote/dlnaService.ts',
      'src/lib/remote/remoteDeliveryService.ts',
      'src/lib/remote/remotePlaybackManager.ts',
      'src/lib/remote/vegaCastService.ts',
      'src/lib/services/startupNotice.ts',
      'src/screens/home/Player.tsx',
      'src/screens/settings/About.tsx',
      'src/screens/settings/Settings.tsx',
      'src/components/Touturial.tsx',
    ];

    const forbiddenPhrases = [
      'Vega backup',
      'version of Vega',
      "label: 'Vega app storage'",
      'Rebuild Vega',
      'Update Vega',
      'Create Vega',
      'create Vega sync',
      'Vega sync manifest',
      'Vega Playback',
      'Vega Media',
      'Vega Mobile',
      'Vega Cast playback failed',
      'Vega Cast connection failed',
      'Vega Cast receiver',
      'Vega Cast path',
      'requires Vega Cast',
      'Vega Cast is not connected',
      'vega-org/vega-app',
    ];

    for (const relPath of checkedFiles) {
      const content = read(relPath);
      for (const phrase of forbiddenPhrases) {
        expect({relPath, phrase, found: content.includes(phrase)}).toEqual({
          relPath,
          phrase,
          found: false,
        });
      }
    }
  });

  it('keeps native module UI strings in sync between native-src and android/app', () => {
    const pairs = [
      ['native-src/android/com/vega/HttpDownloadModule.kt', 'android/app/src/main/java/com/aak/stream/HttpDownloadModule.kt'],
      ['native-src/android/com/vega/RemoteDeliveryModule.kt', 'android/app/src/main/java/com/aak/stream/RemoteDeliveryModule.kt'],
      ['native-src/android/com/vega/RemoteDeliveryService.kt', 'android/app/src/main/java/com/aak/stream/RemoteDeliveryService.kt'],
      ['native-src/android/com/vega/VegaLogModule.kt', 'android/app/src/main/java/com/aak/stream/VegaLogModule.kt'],
    ];

    for (const [srcRel, appRel] of pairs) {
      const srcContent = read(srcRel);
      const appContent = read(appRel);
      for (const content of [srcContent, appContent]) {
        expect(content).not.toContain('Update Vega');
        expect(content).not.toContain('"Vega Cast Server"');
        expect(content).not.toContain('"Vega Cast"');
        expect(content).not.toContain('"Vega Media"');
        expect(content).not.toContain('val file = File(context.cacheDir, "vega-logs.txt")');
      }
      if (srcRel.endsWith('VegaLogModule.kt')) {
        expect(srcContent).toContain('"aak-stream-logs.txt"');
        expect(appContent).toContain('"aak-stream-logs.txt"');
      }
    }
  });

  it('preserves compatibility-critical technical references and upstream notices', () => {
    expect(read('LICENSE')).toContain('PolyForm Noncommercial License 1.0.0');
    expect(read('NOTICE')).toContain('Apache License 2.0');
    expect(read('src/lib/backup.ts')).toContain("app: 'vega'");
    expect(read('src/lib/downloadLocation.ts')).toContain('/Vega Downloads');
    expect(read('src/lib/sync/manifest.ts')).toContain("'.vega-sync'");
    expect(read('src/lib/utils/helpers.ts')).toContain("'vega-providers'");
    expect(read('android/app/src/main/AndroidManifest.xml')).toContain('vega-cast');
    expect(read('android/app/src/main/AndroidManifest.xml')).toContain('vega.intent.action.ADD_SOURCE');
  });
});
