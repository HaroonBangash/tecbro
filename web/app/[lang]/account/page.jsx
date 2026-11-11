import AccountView from '../../../components/AccountView';
import { getT } from '../../../lib/i18n/server';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Your account'), robots: { index: false } };
}

export default function AccountPage() {
  return <AccountView />;
}
