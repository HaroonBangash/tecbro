import NotFoundBody from '../../components/NotFoundBody';
import { getT } from '../../lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Page not found') };
}

export default function NotFound() {
  return <NotFoundBody />;
}
