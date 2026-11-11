import '../../styles/globals.css';
import { parkinsans } from '../../lib/fonts';
import { baseMetadata } from '../../lib/site-meta';
import AdminShell from './AdminShell';

/**
 * The admin's own root layout. The shop's is app/[lang]/layout.jsx -- the two
 * are separate documents since the shop's language moved into its URL.
 */
export const metadata = {
  ...baseMetadata,
  title: { default: 'Tecbro admin', template: '%s | Tecbro admin' },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }) {
  return (
    <html lang="en" className={parkinsans.variable}>
      <body><AdminShell>{children}</AdminShell></body>
    </html>
  );
}
