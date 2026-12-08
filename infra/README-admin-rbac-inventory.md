# Admin RBAC — canonical vocabulary

**Source of truth:** `src/lib/admin/rbac.ts`  
**API gate:** `requireAdminPermission` / `hasPermission` via `middleware-auth.ts`  
**SPA nav:** `canAccessAdminView` + `ADMIN_VIEW_PERMISSION` (same action strings)

## Status (2026-10-19)

| Former dual lib | Outcome |
|-----------------|--------|
| `src/lib/permissions.ts` | **Removed.** Routes migrated to rbac vocabulary. |
| `src/lib/admin-db.ts` matrix | Still used only for legacy `AdminUser` JWT path in `lib/middleware.ts` — out of SPA `User.adminRole` scope. |

## Migrated routes (were on `permissions.ts`)

| Route | Gate |
|-------|------|
| `users/[id]/status` | `users.ban` / `users.suspend` (incl. restrict) / `users.restore` |
| `users/[id]/sessions/revoke` | `requireAdminPermission(..., 'users.revoke_sessions')` |
| `content/[type]/[id]/status` | `content.remove` (hide/restrict/remove/settings) / `content.restore` |

## SPA view → permission

See `ADMIN_VIEW_PERMISSION` in `rbac.ts`. Nav filters with `canAccessAdminView`; deep links bounce to dashboard when forbidden.
