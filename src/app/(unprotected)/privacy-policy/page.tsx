import LegalPage from '@/components/legal/LegalPage';
import { privacyContent } from '@/components/legal/privacyContent';

export const metadata = { title: 'Privacy Policy | Amanah' };

export default function Page() {
  return <LegalPage doc={privacyContent} badge="Your Privacy Matters" icon="🔒" />;
}
