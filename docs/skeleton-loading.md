# Skeleton loading for browsing pages

Implemented on `feat/skeleton-loading`, based on `origin/dev` at `d6c2373577e8cd1fe607971fa718333e69f081c5` on 1 November 2026.

## Coverage

| Page | Loading behavior |
| --- | --- |
| `/feed` | Navbar, Shorts, post cards and sidebar during route loading; Shorts and post placeholders during their own requests and pagination |
| `/discover` | Category shapes, portrait Shorts and landscape cards; separate initial, Shorts and pagination states |
| `/videos` | Featured video, Shorts carousel and category rows; landscape or portrait placeholders in the full listing and pagination |
| `/feed/channels` | Channel discovery sections while subscriptions load; card-shaped suggested and trending channel placeholders |
| `/channels` | Browse headings, categories and channel cards; initial and pagination placeholders |
| `/channels/[handle]` | Cover, avatar, channel information, tabs, featured video and grids; channel information appears while videos continue loading |

Public channel details use the same implementation for every handle, including `/channels/hassanislam`.

## Behavior and reuse

- Page loading boundaries reuse the same card and row shapes as client data-loading states.
- Landscape media uses 16:9 proportions, Shorts use 9:16, and the featured video uses its existing 21:9 layout and height bounds.
- Placeholder card counts and responsive row widths follow the rendered lists and carousels. Carousel placeholders remain horizontal on small screens.
- Placeholders use existing theme colors and CSS animation. The reduced-motion preference disables the animation.
- A translated loading status is available to screen readers. Decorative shapes are hidden from assistive technology and contain no focusable controls.
- Skeletons do not load images, videos or data. No extra dependencies or artificial loading delays were added.
- Existing loaded query data is retained during background fetching. Pagination appends its loading indicator after the loaded items.
- Channel metadata and videos load separately. Channel changes and unmounts cancel outstanding requests, and video failures have a retry action while channel information remains visible.

## Verification

- All six route placeholders rendered successfully on the server without browser globals.
- Browser fixture checks passed for all six layouts at 1365, 1024, 768 and 393 px widths, including narrower content beside the navigation. No viewport overflow, overlapping navbar placeholders, focusable placeholder controls or placeholder network requests were found.
- Verified channel metadata appearing before videos, video success, switching channel handles, cancelling stale requests, video failure and retry, empty results, missing channels and unmount cleanup.
- Verified reduced motion, and the channel detail layout in dark mode and RTL.
- New source passes scoped lint checks. Four existing React hook findings in the edited legacy pages are unchanged from `dev`.
- TypeScript reports the same 347 diagnostics before and after these changes. No additional diagnostics were introduced.
- The repository security scan passes.
- The production build succeeds with a BullMQ warning about its unavailable optional `@valkey/valkey-glide` adapter. The build configuration skips type and lint validation; those were checked separately as described above.

The browser fixture isolates channel integration dependencies and supplies controlled API responses. It does not replace a signed-in end-to-end check in the configured application.

## Checks before release

1. Open each route directly and through in-app navigation with a slow connection and empty cache.
2. Check the same routes again with cached data; ready content should appear without a forced skeleton delay.
3. Change Discover categories and use search or full-listing views. Scroll far enough to request another page.
4. On a public channel, delay the video response and confirm that its header is already usable. Check a channel with no videos, a missing channel, a failed video request and retry.
5. Navigate between two channel handles before requests finish and confirm that older responses never replace the current channel.
6. Check a phone, keyboard navigation, a screen reader, dark mode, RTL and reduced motion.
7. Complete the configured staging check before deployment. Skeletons improve loading feedback; overall speed improvements require separate measurements.
