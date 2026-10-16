// Powered by OnSpace.AI
// AdSpyer design tokens

export const colors = {
  // Brand
  primary: '#101C36', // Deep Navy
  primaryHover: '#1B2B50',
  teal: '#19C3B1', // Electric Teal
  tealHover: '#12A999',
  royalBlue: '#2F5FE0', // Secondary
  gold: '#E6B54A', // Winning Accent
  goldSoft: '#F3DFA6',

  // Surfaces
  background: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F9',
  surfaceNavy: '#101C36',
  border: '#D8E0EC',
  borderStrong: '#C3CEE0',

  // Text
  text: '#172033',
  textSubtle: '#6B7A99',
  textInverse: '#FFFFFF',
  textOnNavy: '#E6ECF7',

  // Semantic
  success: '#19C3B1',
  danger: '#E5484D',
  warning: '#E6B54A',
  info: '#2F5FE0',

  // Platforms
  tiktok: '#010101',
  instagram: '#C13584',
  youtube: '#FF0000',
  meta: '#1877F2',

  // Score bands
  scoreHigh: '#19C3B1',
  scoreMid: '#E6B54A',
  scoreLow: '#E5484D',
};

export const fonts = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
};

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 30,
  display: 36,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
};

export const shadow = {
  card: {
    shadowColor: '#101C36',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  soft: {
    shadowColor: '#101C36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
};

export const theme = { colors, fonts, fontSize, spacing, radius, shadow };
export default theme;
