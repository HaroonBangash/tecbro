import { Suspense } from 'react';
import { getContent, block } from '../../../lib/api';
import AuthPage from '../../../components/AuthPage';
import { getT } from '../../../lib/i18n/server';

export const revalidate = 30;
export async function generateMetadata() {
  const t = await getT();
  return { title: t('Log in'), robots: { index: false } };
}

export default async function LoginPage() {
  const panel = block(await getContent(), 'auth.panel');
  // Suspense: the page reads ?next= and ?error= from the address
  return <Suspense><AuthPage mode="login" panel={panel} /></Suspense>;
}
