import localFont from 'next/font/local';

/**
 * The template's display face: Mona Sans Narrow, bundled with the Peakzy theme
 * and licensed under SIL OFL 1.1. Body text uses the variable Mona Sans,
 * self-hosted through @fontsource-variable (imported in globals.css).
 */
export const display = localFont({
  src: [
    { path: '../fonts/Mona-Sans-MediumNarrow.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/Mona-Sans-SemiBoldNarrow.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/Mona-Sans-BoldNarrow.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-display-local',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
