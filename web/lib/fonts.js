import localFont from 'next/font/local';

/**
 * Geist, the site's one typeface, by Vercel with basement.studio -- the face
 * deltacreationco.com is set in. Self-hosted: the official variable file from
 * the `geist` package (1.4.2), every weight from 100 to 900 in one file.
 * SIL Open Font License 1.1, free for commercial use; the license travels
 * with the file (fonts/Geist-LICENSE.txt).
 */
export const geist = localFont({
  src: [{ path: '../fonts/Geist-Variable.woff2', weight: '100 900', style: 'normal' }],
  variable: '--font-geist',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
