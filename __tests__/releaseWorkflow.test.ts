import fs from 'fs';
import path from 'path';
import {
  extractSha256FromText,
  extractVersionCodeFromBody,
  selectAakReleaseAsset,
} from '../src/lib/services/appUpdateReleases';
import {parseReleasePolicyMetadata} from '../src/lib/services/appUpdatePolicy';

const root = path.resolve(__dirname, '..');
const read = (relPath: string) =>
  fs.readFileSync(path.join(root, relPath), 'utf8');

describe('Objective 4 release automation workflow', () => {
  it('ships persistent GEMINI.md instructions with locked repository and signing rules', () => {
    const geminiDoc = read('GEMINI.md');
    expect(geminiDoc).toContain('AytullahAAK/AAK-Stream');
    expect(geminiDoc).toContain('aak-premium-redesign');
    expect(geminiDoc).toContain('com.aak.stream');
    expect(geminiDoc).toContain(
      '8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c',
    );
    expect(geminiDoc).toContain('Upload and release the APK');
    expect(geminiDoc).toContain('tools\\release\\publish-release.ps1');
    expect(geminiDoc).toContain('tools\\release\\build-release.ps1');
    expect(geminiDoc).toContain('expo prebuild --clean');
  });

  it('includes release scripts enforcing remote, branch, signing, and dry-run safety', () => {
    const lib = read('tools/release/release-lib.ps1');
    const build = read('tools/release/build-release.ps1');
    const publish = read('tools/release/publish-release.ps1');
    const setup = read('tools/release/setup-signing-credentials.ps1');

    expect(lib).toContain('https://github.com/AytullahAAK/AAK-Stream.git');
    expect(lib).toContain('aak-premium-redesign');
    expect(lib).toContain('C:\\Users\\User\\.android\\aak-stream-release.jks');
    expect(lib).toContain('aak-stream-upload');
    expect(lib).toContain(
      '8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c',
    );

    expect(build).toContain(':app:assembleRelease');
    expect(build).toContain('Test-KeystoreCertificate');
    expect(build).toContain('Test-ReleaseApk');
    expect(build).toContain('$DryRun');

    expect(publish).toContain('Test-GitRepositorySafety');
    expect(publish).toContain('Get-GitHubAuthContext');
    expect(publish).toContain('Set-AppVersionMetadata');
    expect(publish).toContain('$DryRun');
    expect(publish).toContain('draft            = $true');

    expect(setup).toContain('Save-DpapiSigningCredentials');
  });

  it('produces optional release notes and assets compatible with Objective 1 updater parser', () => {
    const fakeSha =
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const sampleBody = [
      '# AAK Stream v5.5.1',
      '',
      '### Changes',
      '- Fixed playback buffer regression',
      '',
      '### Android Build Information',
      '- App: AAK Stream',
      '- Package: com.aak.stream',
      '- Version: 5.5.1',
      '- Version Code: 222',
      '- APK Asset: aak-stream-v5.5.1.apk',
      `- SHA-256: ${fakeSha}`,
    ].join('\n');

    expect(extractVersionCodeFromBody(sampleBody)).toBe(222);
    expect(extractSha256FromText(sampleBody, 'aak-stream-v5.5.1.apk')).toBe(
      fakeSha,
    );
    expect(parseReleasePolicyMetadata(sampleBody)).toEqual({});

    const asset = selectAakReleaseAsset(
      {
        tag_name: 'v5.5.1',
        name: 'AAK Stream v5.5.1',
        html_url: 'https://github.com/AytullahAAK/AAK-Stream/releases/tag/v5.5.1',
        body: sampleBody,
        assets: [
          {
            name: 'aak-stream-v5.5.1.apk',
            browser_download_url:
              'https://github.com/AytullahAAK/AAK-Stream/releases/download/v5.5.1/aak-stream-v5.5.1.apk',
            size: 70000000,
          },
          {
            name: 'aak-stream-v5.5.1.apk.sha256',
            browser_download_url:
              'https://github.com/AytullahAAK/AAK-Stream/releases/download/v5.5.1/aak-stream-v5.5.1.apk.sha256',
            size: 89,
          },
        ],
      },
      false,
    );

    expect(asset?.assetName).toBe('aak-stream-v5.5.1.apk');
    expect(asset?.expectedSha256).toBe(fakeSha);
    expect(asset?.checksumAssetUrl).toContain('aak-stream-v5.5.1.apk.sha256');
  });
});
