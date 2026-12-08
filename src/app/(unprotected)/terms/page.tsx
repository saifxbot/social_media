import LegalPage from '@/components/legal/LegalPage';
import { termsContent } from '@/components/legal/termsContent';

export const metadata = { title: 'Terms of Service | Amanah' };

export default function Page() {
  return <LegalPage doc={termsContent} badge="Our Agreement" icon="📜" />;
}
