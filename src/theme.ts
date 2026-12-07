/**
 * ORYN Craft — single branding source of truth.
 *
 * One design system for every platform:
 * - Android dashboard (CloudOnlyApp)
 * - Web landing, auth and dashboard shell (WebExperience)
 * - Creator/community screens (AccountHub dark palette)
 *
 * Tokens mirror docs/PREMIUM_UI.md. Dark is the signature look; the
 * light palette mirrors it token-for-token so the web/Android theme
 * toggle works everywhere without layout changes. Do not introduce
 * per-platform hex values in components — extend this file instead.
 */
export type OrynPalette = {
  bg: string;
  surface: string;
  raised: string;
  soft: string;
  line: string;
  text: string;
  muted: string;
  dim: string;
  violet: string;
  violet2: string;
  cyan: string;
  coral: string;
  green: string;
  yellow: string;
  activeBg: string;
  activeBorder: string;
  chipActiveBg: string;
  headerBg: string;
  cardGlass: string;
  orbitLine: string;
  ghostText: string;
  violetTint: string;
  cyanTint: string;
  greenTintBg: string;
  greenTintBorder: string;
  coralTintBg: string;
  coralTintBorder: string;
  liveBg: string;
  liveBorder: string;
  auraViolet: string;
  auraCyan: string;
};

export const orynTheme: OrynPalette = {
  bg: '#07070A',
  surface: '#111116',
  raised: '#17171E',
  soft: '#1D1D25',
  line: '#292934',
  text: '#F8F7FC',
  muted: '#9B9BA8',
  dim: '#6F6F7C',
  violet: '#8B5CF6',
  violet2: '#B69AFF',
  cyan: '#62E6FF',
  coral: '#FF7597',
  green: '#B8F36B',
  yellow: '#FFD46B',
  activeBg: '#251B36',
  activeBorder: '#64479A',
  chipActiveBg: '#2A1E40',
  headerBg: '#07070AF2',
  cardGlass: '#111116E8',
  orbitLine: '#46366B',
  ghostText: '#FFFFFF08',
  violetTint: '#8B5CF61A',
  cyanTint: '#62E6FF14',
  greenTintBg: '#B8F36B14',
  greenTintBorder: '#B8F36B33',
  coralTintBg: '#FF759714',
  coralTintBorder: '#FF759755',
  liveBg: '#B8F36B18',
  liveBorder: '#B8F36B44',
  auraViolet: '#5928B8',
  auraCyan: '#087C8E',
};

/** Light counterpart — same keys, tuned for light surfaces. */
export const orynLightTheme: OrynPalette = {
  bg: '#F7F6FB',
  surface: '#FFFFFF',
  raised: '#F1EEF7',
  soft: '#ECE7F5',
  line: '#E4DEED',
  text: '#211A2B',
  muted: '#5D566A',
  dim: '#8A8396',
  violet: '#8B5CF6',
  violet2: '#7654B8',
  cyan: '#0891B2',
  coral: '#E14B72',
  green: '#2E9E63',
  yellow: '#B7791F',
  activeBg: '#EFE9FB',
  activeBorder: '#C4B2F2',
  chipActiveBg: '#EFE9FB',
  headerBg: '#FFFFFFF2',
  cardGlass: '#FFFFFFF2',
  orbitLine: '#C9BFF0',
  ghostText: '#17132208',
  violetTint: '#8B5CF614',
  cyanTint: '#0891B214',
  greenTintBg: '#2E9E6314',
  greenTintBorder: '#2E9E6340',
  coralTintBg: '#E14B7214',
  coralTintBorder: '#E14B7240',
  liveBg: '#2E9E6318',
  liveBorder: '#2E9E6340',
  auraViolet: '#5928B8',
  auraCyan: '#087C8E',
};

export type OrynTheme = OrynPalette;

/** Same token name the dashboard has always used internally. */
export const theme = orynTheme;

export const orynRadius = {
  card: 22,
  panel: 20,
  control: 14,
  chip: 18,
} as const;

export const brand = {
  name: 'ORYN CRAFT',
  tagline: 'CREATIVE INTELLIGENCE',
  cloudTagline: 'YOUR CREATIVE CLOUD',
  headline: 'Collect sparks.',
  headlineAccent: 'Build worlds.',
  workspaceTitle: 'Creative command centre',
  discoverTitle: 'Creator signal',
  profileTitle: 'Your creator profile',
} as const;

export const promptCategories: string[] = [
  'AI',
  'Coding',
  'Business',
  'Images',
  'Videos',
  'Writing',
  'Marketing',
  'Study',
  'Productivity',
  'Other',
];

export function categoryColor(category: string): string {
  return categoryColorFor(category, true);
}

export function categoryColorFor(category: string, dark: boolean): string {
  const colors: Record<string, string> = dark
    ? {
        AI: orynTheme.violet2,
        Coding: orynTheme.cyan,
        Business: orynTheme.yellow,
        Images: orynTheme.coral,
        Videos: '#FF9B72',
        Writing: '#A8B8FF',
        Marketing: '#FF88CD',
        Study: orynTheme.green,
        Productivity: '#78F0D0',
        Other: '#C2C2CC',
      }
    : {
        AI: '#7C4DFF',
        Coding: '#0891B2',
        Business: '#B7791F',
        Images: '#E14B72',
        Videos: '#EA580C',
        Writing: '#4F46E5',
        Marketing: '#DB2777',
        Study: '#2E9E63',
        Productivity: '#0F766E',
        Other: '#6B7280',
      };
  return colors[category] || colors.Other;
}

export function categoryGlyph(category: string): string {
  const glyphs: Record<string, string> = {
    AI: '✦',
    Coding: '</>',
    Business: '↗',
    Images: '◫',
    Videos: '▶',
    Writing: 'Aa',
    Marketing: '◎',
    Study: '◇',
    Productivity: '⌘',
    Other: '○',
  };
  return glyphs[category] || '○';
}
