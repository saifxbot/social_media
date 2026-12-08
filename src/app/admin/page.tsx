'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardLayout, StaffRole } from './components/layout/DashboardLayout';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { UserManagement } from './components/users/UserManagement';
import { ContentManagement } from './components/content/ContentManagement';
import { ModerationQueue } from './components/moderation/ModerationQueue';
import { ReviewPanel } from './components/moderation/ReviewPanel';
import { AppealsManagement } from './components/appeals/AppealsManagement';
import { MediaOperations } from './components/media/MediaOperations';
import { AdminManagement } from './components/administrators/AdminManagement';
import { AdminSessions } from './components/sessions/AdminSessions';
import { PlatformSettings } from './components/settings/PlatformSettings';
import { AuditLogsViewer } from './components/audit/AuditLogsViewer';
import AdReviewsQueue from './components/ads/AdReviewsQueue';
import AdminAdvertisersPage from './components/ads/AdminAdvertisersPage';
import BusinessPagesReviewPage from './components/pages/BusinessPagesReviewPage';
import { ChannelRequests } from './components/channels/ChannelRequests';
import { canAccessAdminView } from '@/lib/admin/rbac';
import type { AdminRole } from '@prisma/client';

export const dynamic = 'force-dynamic';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 15,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

const SPA_VIEWS = new Set([
  'dashboard',
  'users',
  'content',
  'moderation',
  'review',
  'appeals',
  'media',
  'channel-reviews',
  'business-pages',
  'ads-reviews',
  'ads-advertisers',
  'administrators',
  'sessions',
  'settings',
  'audit',
]);

function viewFromLocation(): string {
  if (typeof window === 'undefined') return 'dashboard';
  const v = new URLSearchParams(window.location.search).get('view');
  return v && SPA_VIEWS.has(v) ? v : 'dashboard';
}

function syncViewToUrl(view: string) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (view === 'dashboard') url.searchParams.delete('view');
  else url.searchParams.set('view', view);
  if (view !== 'ads-reviews') url.searchParams.delete('tab');
  const next = url.pathname + url.search;
  if (next !== window.location.pathname + window.location.search) {
    window.history.replaceState({}, '', next);
  }
}

function App() {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<string>('dashboard');
  const [userRole, setUserRole] = useState<StaffRole>('SUPER_ADMIN');
  const [adminUser, setAdminUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedItemForReview, setSelectedItemForReview] = useState<any>(null);

  // Honor ?view= from legacy redirects (e.g. /admin/dashboard/ads-analytics → ?view=ads-reviews&tab=analytics).
  useEffect(() => {
    setCurrentView(viewFromLocation());
  }, []);

  const roleKey = (userRole || 'SUPER_ADMIN').toUpperCase() as AdminRole;

  const navigateToView = (view: string) => {
    if (!canAccessAdminView(roleKey, view)) return;
    setCurrentView(view);
    syncViewToUrl(view);
  };

  // Fetch current authenticated staff session details on mount
  useEffect(() => {
    async function checkAuthSession() {
      try {
        const res = await fetch('/api/admin/auth/me');
        const json = await res.json();

        if (res.ok && json.authenticated && json.admin) {
          setAdminUser(json.admin);
          if (json.admin.adminRole) {
            setUserRole(json.admin.adminRole as StaffRole);
          }
        } else {
          router.push('/admin/login');
        }
      } catch (err) {
        console.error('Failed to verify admin session:', err);
        router.push('/admin/login');
      } finally {
        setLoading(false);
      }
    }

    checkAuthSession();
  }, [router]);

  // Deep-link / role change: bounce off views the role cannot open.
  useEffect(() => {
    if (loading) return;
    if (!canAccessAdminView(roleKey, currentView)) {
      setCurrentView('dashboard');
      syncViewToUrl('dashboard');
    }
  }, [loading, roleKey, currentView]);

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      router.push('/admin/login');
    }
  };

  const handleViewContent = (item: any) => {
    setSelectedItemForReview(item);
    navigateToView('review');
  };

  const handleBackToQueue = () => {
    setSelectedItemForReview(null);
    navigateToView('moderation');
  };

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard':
        return <ExecutiveDashboard userRole={userRole} onNavigate={navigateToView} />;
      case 'users':
        return <UserManagement userRole={userRole} />;
      case 'content':
        return <ContentManagement userRole={userRole} />;
      case 'moderation':
        return <ModerationQueue userRole={userRole} onViewContent={handleViewContent} />;
      case 'review':
        return <ReviewPanel item={selectedItemForReview} onBack={handleBackToQueue} />;
      case 'appeals':
        return <AppealsManagement userRole={userRole} />;
      case 'media':
        return <MediaOperations userRole={userRole} />;
      case 'channel-reviews':
        return <ChannelRequests />;
      case 'business-pages':
        return <BusinessPagesReviewPage />;
      case 'ads-reviews':
        return (
          <div className="space-y-6 p-6">
            <div className="border-b border-gray-800 pb-4">
              <h1 className="text-xl font-bold text-white">Ad Reviews</h1>
              <p className="mt-1 text-xs text-gray-400">
                Review and approve or reject ad submissions before they go live. Use History for past
                decisions and Ad Analytics for platform spend and delivery health.
              </p>
            </div>
            <AdReviewsQueue />
          </div>
        );
      case 'ads-advertisers':
        return <AdminAdvertisersPage />;
      case 'administrators':
        return <AdminManagement userRole={userRole} />;
      case 'sessions':
        return <AdminSessions userRole={userRole} />;
      case 'settings':
        return <PlatformSettings userRole={userRole} />;
      case 'audit':
        return <AuditLogsViewer userRole={userRole} />;
      default:
        return <ExecutiveDashboard userRole={userRole} onNavigate={navigateToView} />;
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a] text-emerald-400 font-mono text-xs">
        Verifying Administrative Credentials & Staff Session...
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-[#0a0a0a]">
        <DashboardLayout
          currentView={currentView}
          onNavigate={navigateToView}
          userRole={userRole}
          onRoleChange={setUserRole}
          adminUser={adminUser}
          onLogout={handleLogout}
        >
          {renderContent()}
        </DashboardLayout>
      </div>
    </QueryClientProvider>
  );
}

export default App;
