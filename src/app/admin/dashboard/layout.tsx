/**
 * Layout for leftover `/admin/dashboard/*` routes (MFA setup only).
 * Does not call `/api/admin/auth/me` — the old consumer expected a flat user
 * shape that the API no longer returns; SPA auth lives at `/admin`.
 */
export default function LegacyDashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white px-6 py-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <a href="/admin" className="text-sm font-medium text-gray-700 hover:text-gray-900">
            ← Back to Admin
          </a>
          <a href="/admin/login" className="text-sm text-gray-500 hover:text-gray-800">
            Login
          </a>
        </div>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}
