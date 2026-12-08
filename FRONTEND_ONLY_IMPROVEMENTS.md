# Frontend-only improvement backlog

## Scope

This backlog contains changes that can be completed entirely in the frontend.

- No new API endpoints.
- No API request/response contract changes.
- No database, authentication-provider, or server configuration work.
- Reuse only data already returned by the existing APIs.

## Current foundation already completed

- Unified client handling for `401`, `403`, and `404` responses.
- Shared loading, empty, error, and retry states for key admin views.
- Duplicate-submission protection for moderation actions and channel saves.
- Debounced admin search, cancellation of stale searches, and client-side table sorting.
- Mobile-safe admin navigation, dialogs, touch targets, and keyboard focus handling.
- Optional local API proxy through `API_PROXY_ORIGIN` for the shared development environment.

## Priority 1 — usability and reliability

### 1. Remove or complete non-functional Filter buttons

The admin moderation and user-management screens currently display a **Filters** button without a working UI.

- Frontend-only option: hide the button until filters are available.
- Frontend-only option: add a client-side filter popover using fields already loaded in the table (for example, priority/status).
- Acceptance: every visible control produces a clear result; no placeholder action remains clickable.

### 2. Preserve admin UI state in the URL

Keep the selected tab, search phrase, and local sort in query parameters.

- Example: `/admin?tab=videos&search=spam&sort=reportCount&direction=desc`
- Browser Back/Forward and page refresh keep the current view.
- Shared links open the same local UI state.
- Acceptance: no API parameter is added; URL state affects only the frontend display and the existing search value.

### 3. Client-side validation and clearer form feedback

Improve validation before sending existing requests.

- Validate required values, whitespace-only text, basic length limits, and file type/size before submit.
- Show an inline message beside the invalid field and focus the first invalid field.
- Keep server-side validation as the final authority; this task adds only earlier frontend feedback.
- Acceptance: invalid forms do not make a network request, and valid forms retain their current request payload.

### 4. Prevent accidental dismissal of unsaved forms

Add a reusable “Discard changes?” confirmation for dialogs/forms that already track local edits.

- Cover channel edit and post-creation flows first.
- Trigger only when form values differ from their initial values and no request is pending.
- Acceptance: closing an unchanged form works immediately; closing a changed form requires a user choice.

## Priority 2 — mobile and accessibility

### 5. Mobile card presentation for admin tables

Keep the existing desktop tables, but render each loaded item as a compact card on small screens.

- Show only the most important fields first, with actions retained.
- Continue to use the same in-memory results, search, and sort logic.
- Acceptance: no horizontal table scrolling is needed on a 360px-wide screen.

### 6. Accessible labels and keyboard audit

Audit interactive controls in the admin screens and shared dialogs.

- Add labels to icon-only controls.
- Ensure visible focus rings and logical Tab order.
- Use `aria-live` for search/loading feedback where appropriate.
- Ensure color is never the only indicator of priority or account status.
- Acceptance: core moderation and user-management actions can be completed with keyboard only.

### 7. Respect reduced-motion preferences

Reduce non-essential animations for users with `prefers-reduced-motion`.

- Apply to skeletons, spinners, sidebar transitions, and toast/dialog animation where practical.
- Acceptance: reduced-motion users receive functional status feedback without continuous animation.

## Priority 3 — productivity features using existing data

### 8. Export the visible admin data as CSV

Generate a CSV in the browser from the already loaded and locally sorted/filtered rows.

- Moderation export: content preview, reports, priority, reason, author, and date.
- User export: username, email, joined date, violation count, and moderation status.
- Acceptance: the export exactly matches the current search/sort result and makes no extra network request.

### 9. Client-side column visibility preferences

Allow admins to hide non-essential columns in desktop tables.

- Store preferences in `localStorage` only.
- Provide a “Reset table layout” action.
- Acceptance: changing a preference does not alter data fetching and persists after refresh on the same browser.

### 10. Remember non-sensitive UI preferences

Persist frontend-only preferences in `localStorage`.

- Sidebar collapsed/open preference on desktop.
- Preferred table sort direction/column.
- Dismissed non-critical hints.
- Acceptance: no user data or authentication data is stored; only interface preferences are persisted.

## Priority 4 — code quality and visual consistency

### 11. Consolidate repeated admin UI patterns

Extract the duplicated search box, empty state wrappers, and action button styling into shared frontend components.

- Use existing `AsyncState`, `AsyncActionButton`, `DataTableSkeleton`, and `SortableHeader` as the base.
- Acceptance: behavior remains unchanged while future admin screens need less duplicated code.

### 12. Remove dead imports, commented-out controls, and placeholder UI

Clean components that contain inactive buttons, commented production UI, or unused imports.

- Do not remove a feature if it is actively planned without confirming its owner; otherwise remove the inactive UI so users are not misled.
- Acceptance: lint/type checks report fewer unused-code warnings and visible UI controls are actionable.

### 13. Add frontend regression checks for shared helpers

Add lightweight tests for pure client utilities and UI state transitions.

- API error mapping (`401`/`403`/`404`).
- Debounced-value behavior.
- CSV conversion and sort comparators.
- Acceptance: tests mock network input and do not require a running backend.

## Suggested execution order

1. Complete or hide the non-functional **Filters** controls.
2. Persist admin tab/search/sort state in the URL.
3. Add discard-change protection and client-side form validation.
4. Build the mobile card representation for the two admin tables.
5. Add CSV export and preference persistence.
6. Finish the accessibility and cleanup audit.

