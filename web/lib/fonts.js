import localFont from 'next/font/local';

/**
 * The type scheme of myclublab.com: Cooper Hewitt Heavy Italic, in capitals,
 * for headings, buttons, product names and big numbers; DM Sans for reading,
 * and in spaced capitals for the menu, labels and prices.
 *
 * Both are the real faces that site uses, not stand-ins: Cooper Hewitt is
 * the Cooper Hewitt museum's own typeface and DM Sans is Google's, both under
 * the SIL Open Font License 1.1, free for commercial use. Self-hosted, Latin
 * only, from the @fontsource packages (5.3.0); the licenses travel with the
 * files (fonts/CooperHewitt-LICENSE.txt, fonts/DMSans-LICENSE.txt).
 *
 * myclublab.com sets every Cooper Hewitt word in the one face, Heavy Italic,
 * whatever weight a rule asks for, so that is the only face here. It has no
 * minus sign (U+2212); the fallback draws that one.
 */
export const cooper = localFont({
  src: [{ path: '../fonts/CooperHewitt-HeavyItalic.woff2', weight: '800', style: 'italic' }],
  variable: '--font-cooper',
  display: 'swap',
  fallback: ['Impact', 'Arial Narrow', 'Arial', 'sans-serif'],
});

export const dmSans = localFont({
  src: [
    { path: '../fonts/DMSans-Variable.woff2', weight: '100 1000', style: 'normal' },
    { path: '../fonts/DMSans-Variable-Italic.woff2', weight: '100 1000', style: 'italic' },
  ],
  variable: '--font-dmsans',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
