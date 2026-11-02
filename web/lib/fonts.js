import localFont from 'next/font/local';

/**
 * The type scheme of carhartt.com: a compressed headline face for headings,
 * links and labels, and a plain grotesque for reading. Carhartt's own faces
 * (Tungsten, Trade Gothic Next) are commercial and licensed to them, so these
 * are the free counterparts: Oswald, which carhartt.com itself names as
 * Tungsten's fallback, and Barlow for Trade Gothic Next.
 *
 * Both self-hosted, Latin only (which covers ®, °, € and the minus sign the
 * site uses), from the @fontsource packages (5.3.0). SIL Open Font License
 * 1.1, free for commercial use; the licenses travel with the files
 * (fonts/Oswald-LICENSE.txt, fonts/Barlow-LICENSE.txt).
 */
export const oswald = localFont({
  src: [{ path: '../fonts/Oswald-Variable.woff2', weight: '200 700', style: 'normal' }],
  variable: '--font-oswald',
  display: 'swap',
  fallback: ['Arial Narrow', 'Arial', 'sans-serif'],
});

export const barlow = localFont({
  src: [
    { path: '../fonts/Barlow-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/Barlow-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/Barlow-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/Barlow-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-barlow',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
