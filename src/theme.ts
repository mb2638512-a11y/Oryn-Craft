/**
 * ORYN Craft — single branding source of truth.
 *
 * One design system for every platform:
 * - Android dashboard (CloudOnlyApp)
 * - Web landing, auth and dashboard shell (WebExperience)
 * - Creator/community screens (AccountHub dark palette)
 *
 * Tokens mirror docs/PREMIUM_UI.md. Do not introduce per-platform hex
 * values in components — extend this file instead so web, Android and
 * main always look like the same product.
 */
export const orynTheme = {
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
} as const;

export type OrynTheme = typeof orynTheme;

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
  const colors: Record<string, string> = {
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
