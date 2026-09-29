import '../styles/components.css';
import NotFoundBody from '../components/NotFoundBody';

export const metadata = { title: 'Page not found' };

/** Unmatched URLs land here, outside any route group. */
export default function NotFound() {
  return <NotFoundBody />;
}
