'use client';

import { ReactQueryProvider } from '@/contexts/ReactQueryProvider';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ReactQueryProvider>
      <div className="min-h-screen bg-[#0a0a0a]">{children}</div>
    </ReactQueryProvider>
  );
}
