import fs from 'fs';
import path from 'path';
import {
  FONT_FAMILIES,
  M3_TYPE,
  SEMANTIC_TYPOGRAPHY,
} from '../src/theme/typography';

describe('Global Typography System', () => {
  it('bundles ConcertOne-Regular.ttf in both Expo assets and Android assets/fonts', () => {
    const expoFont = path.resolve(__dirname, '../assets/fonts/ConcertOne-Regular.ttf');
    const androidFont = path.resolve(
      __dirname,
      '../android/app/src/main/assets/fonts/ConcertOne-Regular.ttf',
    );
    expect(fs.existsSync(expoFont)).toBe(true);
    expect(fs.existsSync(androidFont)).toBe(true);
    expect(fs.statSync(expoFont).size).toBeGreaterThan(50_000);
  });

  it('applies Concert One across global display, screen, and section typography tokens', () => {
    expect(FONT_FAMILIES.brand).toBe('ConcertOne-Regular');
    const brandDisplayTokens = [
      M3_TYPE.displayLarge,
      M3_TYPE.headlineLarge,
      M3_TYPE.titleLarge,
      SEMANTIC_TYPOGRAPHY.displayHero,
      SEMANTIC_TYPOGRAPHY.screenTitle,
      SEMANTIC_TYPOGRAPHY.sectionTitle,
      SEMANTIC_TYPOGRAPHY.playerTitle,
    ];
    for (const token of brandDisplayTokens) {
      expect(['ConcertOne-Regular', 'ConcertOne-Bold']).toContain(token.fontFamily);
      expect(token.lineHeight).toBeGreaterThan(token.fontSize ?? 0);
    }
  });

  it('uses Concert One with readable scale and spacing across body, metadata, and subtitles', () => {
    const readableTokens = [
      SEMANTIC_TYPOGRAPHY.cardTitle,
      SEMANTIC_TYPOGRAPHY.body,
      SEMANTIC_TYPOGRAPHY.secondaryBody,
      SEMANTIC_TYPOGRAPHY.caption,
      SEMANTIC_TYPOGRAPHY.label,
      SEMANTIC_TYPOGRAPHY.button,
      SEMANTIC_TYPOGRAPHY.metadata,
      SEMANTIC_TYPOGRAPHY.playerSubtitle,
    ];
    for (const token of readableTokens) {
      expect(['ConcertOne-Regular', 'ConcertOne-Bold']).toContain(token.fontFamily);
      expect(token.fontSize).toBeGreaterThanOrEqual(12);
      expect(token.lineHeight).toBeGreaterThan(token.fontSize ?? 0);
    }
  });
});
