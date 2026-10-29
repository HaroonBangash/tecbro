import { Suspense } from 'react';
import { getContent, block } from '../../../lib/api';
import AuthPage from '../../../components/AuthPage';

export const revalidate = 30;
export const metadata = { title: 'Create an account', robots: { index: false } };

export default async function SignupPage() {
  const panel = block(await getContent(), 'auth.panel');
  // Suspense: the page reads ?next= and ?error= from the address
  return <Suspense><AuthPage mode="signup" panel={panel} /></Suspense>;
}
