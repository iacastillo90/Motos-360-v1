/**
 * Design Tokens for Dark Racing / Automotive High-Performance
 */

export const THEME_TOKENS = {
  colors: {
    primary: '#f05212',
    primaryAccent: '#ff6900',
    darkBg: '#0f0f0f',
    darkSurface: '#140B06',
    darkCard: '#1d1d22',
    textMain: '#ffffff',
    textMuted: '#8a8aa3',
  },
  shadows: {
    neonGlow: '0 0 20px rgba(240, 82, 18, 0.6)',
    neonGlowLg: '0 0 35px rgba(240, 82, 18, 0.85)',
    subtleCard: '0 10px 30px -10px rgba(0, 0, 0, 0.7)',
  },
  typography: {
    fontDisplay: "'Barlow Condensed', sans-serif",
    fontBody: "'Plus Jakarta Sans', sans-serif",
  },
} as const;
