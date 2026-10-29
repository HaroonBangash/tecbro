import localFont from 'next/font/local';

/**
 * Satoshi, the site's one typeface, by Indian Type Foundry from Fontshare
 * (fontshare.com/fonts/satoshi), self-hosted as its license allows: the
 * official variable files, unmodified (no subsetting, no conversion), which
 * cover every weight from 300 to 900 in one file each. ITF Free Font License,
 * free for commercial use; the files may not be passed on to anyone else.
 */
export const satoshi = localFont({
  src: [
    { path: '../fonts/Satoshi-Variable.woff2', weight: '300 900', style: 'normal' },
    { path: '../fonts/Satoshi-VariableItalic.woff2', weight: '300 900', style: 'italic' },
  ],
  variable: '--font-satoshi',
  display: 'swap',
  fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});
