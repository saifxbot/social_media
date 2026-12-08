'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminRole } from '@prisma/client';
import { hasPermission } from '@/lib/admin/rbac';
import { DashboardLayout, type StaffRole } from '../components/layout/DashboardLayout';

interface AdminAccount {
  name?: string;
  username?: string;
  email?: string;
  adminRole: StaffRole;
}

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [adminUser, setAdminUser] = useState<AdminAccount | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const response = await fetch('/api/admin/auth/me', {
          cache: 'no-store',
        });
        const session = await response.json();
        if (cancelled) return;

        if (!response.ok || !session.authenticated || !session.admin?.adminRole) {
          router.replace('/admin/login');
          return;
        }

        const account = session.admin as AdminAccount;
        const role = account.adminRole.toUpperCase() as AdminRole;
        if (!hasPermission(role, 'analytics.view')) {
          setAccessDenied(true);
          return;
        }

        setAdminUser(account);
      } catch {
        if (!cancelled) router.replace('/admin/login');
      }
    }

    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (accessDenied) {
    return <div className="p-6 text-white">You do not have access to analytics dashboards.</div>;
  }

  if (!adminUser) {
    return <div className="p-6 text-gray-400">Verifying Administrative Credentials & Staff Session...</div>;
  }

  const navigateToView = (view: string) => {
    router.push(view === 'dashboard' ? '/admin' : `/admin?view=${encodeURIComponent(view)}`);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/admin/login');
    }
  };

  return (
    <DashboardLayout
      currentView="analytics"
      onNavigate={navigateToView}
      userRole={adminUser.adminRole}
      onRoleChange={() => undefined}
      adminUser={adminUser}
      onLogout={handleLogout}>
      {children}
    </DashboardLayout>
  );
}
