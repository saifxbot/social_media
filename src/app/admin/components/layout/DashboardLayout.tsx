'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Shield,
  AlertCircle,
  Users,
  FileText,
  Settings as SettingsIcon,
  BarChart3,
  Menu,
  X,
  RotateCcw,
  Video,
  UserCheck,
  FileCheck2,
  KeyRound,
  LogOut,
  Building,
  Megaphone,
  Briefcase,
  Tv,
  ChevronDown,
} from 'lucide-react';
import { useState } from 'react';
import type { AdminRole } from '@prisma/client';
import { canAccessAdminView } from '@/lib/admin/rbac';

export type StaffRole =
  | 'super_admin'
  | 'moderator'
  | 'support_agent'
  | 'operations_admin'
  | 'analyst'
  | 'SUPER_ADMIN'
  | 'MODERATOR'
  | 'SUPPORT_AGENT'
  | 'OPERATIONS_ADMIN'
  | 'ANALYST_AUDITOR';

interface DashboardLayoutProps {
  children: React.ReactNode;
  currentView: string;
  onNavigate: (view: string) => void;
  userRole: StaffRole;
  onRoleChange: (role: StaffRole) => void;
  adminUser?: {
    name?: string;
    email?: string;
    username?: string;
    adminRole?: string;
  } | null;
  onLogout?: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

const analyticsDashboards = [
  { label: 'Engagement Analytics', href: '/admin/analytics/engagement' },
  { label: 'Users', href: '/admin/analytics/users' },
  { label: 'Cohort Analysis', href: '/admin/analytics/cohorts' },
  { label: 'Retention & Churn', href: '/admin/analytics/retention' },
  { label: 'Content Performance', href: '/admin/analytics/content' },
  { label: 'Creator Earnings & Reach', href: '/admin/analytics/creator' },
  { label: 'Persona Distribution', href: '/admin/analytics/persona' },
  { label: 'Advertiser Performance', href: '/admin/analytics/advertiser' },
] as const;

export function DashboardLayout({
  children,
  currentView,
  onNavigate,
  userRole,
  onRoleChange: _onRoleChange,
  adminUser,
  onLogout,
}: DashboardLayoutProps) {
  const pathname = usePathname();
  const isAnalyticsPage = pathname?.startsWith('/admin/analytics/') ?? false;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(isAnalyticsPage);

  const normalizedRole = (userRole || 'SUPER_ADMIN').toUpperCase() as AdminRole;

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard Overview',
      icon: <BarChart3 className="h-5 w-5" />,
    },
    {
      id: 'users',
      label: 'User Management',
      icon: <Users className="h-5 w-5" />,
    },
    {
      id: 'content',
      label: 'Content Management',
      icon: <FileText className="h-5 w-5" />,
    },
    {
      id: 'moderation',
      label: 'Report Queue & Cases',
      icon: <AlertCircle className="h-5 w-5" />,
      badge: 'Priority',
    },
    {
      id: 'appeals',
      label: 'Appeals Queue',
      icon: <RotateCcw className="h-5 w-5" />,
    },
    {
      id: 'media',
      label: 'Media Operations',
      icon: <Video className="h-5 w-5" />,
    },
    {
      id: 'channel-reviews',
      label: 'Channel Review',
      icon: <Tv className="h-5 w-5" />,
    },
    {
      id: 'business-pages',
      label: 'Business Pages',
      icon: <Building className="h-5 w-5" />,
    },
    {
      id: 'ads-reviews',
      label: 'Ad Reviews',
      icon: <Megaphone className="h-5 w-5" />,
    },
    {
      id: 'ads-advertisers',
      label: 'Advertisers',
      icon: <Briefcase className="h-5 w-5" />,
    },
    {
      id: 'administrators',
      label: 'Administrators & Roles',
      icon: <UserCheck className="h-5 w-5" />,
    },
    {
      id: 'sessions',
      label: 'Session Management',
      icon: <KeyRound className="h-5 w-5" />,
    },
    {
      id: 'settings',
      label: 'Settings & Feature Flags',
      icon: <SettingsIcon className="h-5 w-5" />,
    },
    {
      id: 'audit',
      label: 'Audit Logs & Export',
      icon: <FileCheck2 className="h-5 w-5" />,
    },
  ];

  const filteredNavItems = navItems.filter((item) => canAccessAdminView(normalizedRole, item.id));

  const displayName = adminUser?.name || adminUser?.username || adminUser?.email || 'Staff Administrator';
  const displayEmail = adminUser?.email || '';

  return (
    <div className="flex h-screen bg-[#0a0a0a]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform border-r border-gray-800 bg-[#111111] transition-transform duration-300 ease-in-out lg:static ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } `}>
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex items-center justify-between border-b border-gray-800 px-6 py-5">
            <div className="flex items-center gap-3">
              <Shield className="h-8 w-8 text-emerald-500" />
              <div>
                <h1 className="text-base font-bold text-white">Amanah Admin</h1>
                <p className="font-mono text-xs text-emerald-400">Authenticated Portal</p>
              </div>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="text-gray-400 hover:text-white lg:hidden">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
            {filteredNavItems.map((item) => (
              <div key={item.id}>
                <button
                  onClick={() => onNavigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-xs font-medium transition-all duration-200 ${
                    currentView === item.id
                      ? 'bg-emerald-600 font-semibold text-white shadow-lg shadow-emerald-500/20'
                      : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
                  } `}>
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                  {item.badge && (
                    <span className="ml-auto rounded border border-emerald-800/50 bg-emerald-950 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                      {item.badge}
                    </span>
                  )}
                </button>
                {item.id === 'dashboard' && (
                  <div className="mt-1">
                    <button
                      type="button"
                      aria-expanded={analyticsOpen}
                      aria-controls="analytics-dashboard-links"
                      onClick={() => setAnalyticsOpen((open) => !open)}
                      className={`flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-xs font-medium transition-colors ${
                        isAnalyticsPage
                          ? 'bg-emerald-950/50 text-emerald-300'
                          : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
                      }`}>
                      <BarChart3 className="h-5 w-5" />
                      <span className="flex-1 text-left">Analytics Dashboards</span>
                      <ChevronDown className={`h-4 w-4 transition-transform ${analyticsOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {analyticsOpen && (
                      <div id="analytics-dashboard-links" className="ml-6 space-y-1 border-l border-gray-800 pl-3">
                        {analyticsDashboards.map((dashboard) => (
                          <Link
                            key={dashboard.href}
                            href={dashboard.href}
                            aria-current={pathname === dashboard.href ? 'page' : undefined}
                            onClick={() => setSidebarOpen(false)}
                            className={`block rounded-lg px-3 py-2 text-xs transition-colors ${
                              pathname === dashboard.href
                                ? 'bg-emerald-600 font-semibold text-white'
                                : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
                            }`}>
                            {dashboard.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* User Info & Logout Button */}
          <div className="space-y-3 border-t border-gray-800 bg-[#141414] px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-xs font-bold text-white">
                {displayName[0]?.toUpperCase() || 'A'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{displayName}</p>
                <p className="truncate text-[10px] text-gray-400">{displayEmail}</p>
                <span className="py-0.2 mt-0.5 inline-block rounded border border-emerald-800/60 bg-emerald-950 px-1.5 font-mono text-[9px] font-bold uppercase text-emerald-400">
                  {normalizedRole}
                </span>
              </div>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-800/50 bg-red-950/40 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-900/60">
                <LogOut className="h-3.5 w-3.5" />
                Sign Out / Logout
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="border-b border-gray-800 bg-[#111111] px-6 py-4">
          <div className="flex items-center justify-between">
            <button onClick={() => setSidebarOpen(true)} className="text-gray-400 hover:text-white lg:hidden">
              <Menu className="h-6 w-6" />
            </button>
            <div className="hidden lg:block">
              <h2 className="text-base font-semibold text-white">
                {analyticsDashboards.find((dashboard) => dashboard.href === pathname)?.label ||
                  navItems.find((item) => item.id === currentView)?.label ||
                  'Dashboard'}
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-600/20 px-3 py-1 text-xs font-semibold text-emerald-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400"></span>
                Role: {normalizedRole}
              </span>
              {onLogout && (
                <button
                  onClick={onLogout}
                  className="flex items-center gap-1.5 rounded-lg border border-red-800/60 bg-red-950/60 px-3 py-1.5 text-xs font-bold text-red-300 transition hover:bg-red-900">
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto bg-[#0a0a0a]">{children}</div>
      </main>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
    </div>
  );
}
