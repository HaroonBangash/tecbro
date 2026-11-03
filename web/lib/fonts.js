import localFont from 'next/font/local';

/**
 * The look of Stang, a paid "modern sans corporate" family (Envato
 * Elements), set in Parkinsans, the free face closest to it: the same
 * geometric build, one-storey a and g, hooked j, rounded y and tight
 * fit. One family does everything, as Stang would: bold capitals for
 * headings, buttons and product names, spaced capitals for the menu, labels
 * and prices, and the regular for reading.
 *
 * Stang's Regular is drawn a little heavier than Parkinsans' 400, so text
 * reads at 450 (globals.css); its Bold matches Parkinsans' 700.
 *
 * Parkinsans is by Red Stone (github.com/redstonedesign/parkinsans) under
 * the SIL Open Font License 1.1, free for commercial use. Self-hosted, Latin
 * only, from @fontsource-variable/parkinsans 5.3.0; the license travels with
 * the file (fonts/Parkinsans-LICENSE.txt). It has no italic, and neither has
 * Stang.
 */
export const parkinsans = localFont({
  src: [{ path: '../fonts/Parkinsans-Variable.woff2', weight: '300 800', style: 'normal' }],
  variable: '--font-parkinsans',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
