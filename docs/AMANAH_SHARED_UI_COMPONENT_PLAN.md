# Amanah Shared UI — Focused Sprint Plan

## Document Status

This document is for team review and approval before implementation.

No component implementation or application-page integration is authorized by this document alone.

## Sprint Goal

Prepare a small, reusable set of shared UI components for tomorrow's team review by:

- replacing the placeholders created by Asad;
- preserving Asad's folder structure and naming conventions;
- implementing the four component groups required for the current review;
- supporting Post, Photo, Video, and Gallery cards;
- creating an isolated showcase page;
- matching the supplied Figma Light and Dark designs;
- keeping all components presentational and independent from application logic.

This sprint is not a full application redesign and not a complete design-system implementation.

## Explicitly Out of Scope

Do not implement or modify:

- existing application pages;
- navigation;
- sidebar;
- top bar;
- breadcrumbs;
- drawers;
- modals or a dialog system;
- dropdown framework;
- progress components;
- analytics components;
- notification system;
- admin workflows;
- API calls;
- authentication;
- routing behavior;
- business logic;
- CSV export;
- URL state;
- table preferences;
- unrelated accessibility audits or cleanup.

## Figma Sources

- File: `Amanah - Social Media Platform`
- File key: `09Yc5lfi0zl9RLerIukJXM`
- Light Mode section: `66:1132`
- Dark Mode section: `239:6114`

Figma is the source of truth for:

- spacing;
- typography;
- colors;
- border radii;
- borders;
- shadows;
- component states visible in the design;
- responsive behavior that can be derived from the supplied layouts;
- Light and Dark appearance;
- LTR and RTL presentation.

## Latest Asad Structure

Asad's structure was introduced in commit:

```text
b22adf1 — Added basic strructure for UI components for amanah
```

The architecture to preserve is:

```text
src/components/shared/amanah/
├── index.ts
├── amanah-styling.scss
├── amanah-buttons/
│   ├── AmanahButton.tsx
│   └── index.ts
├── amanah-cards/
│   ├── AmanahCard.tsx
│   └── index.ts
├── amanah-form-controls/
│   ├── AmanahFormControls.tsx
│   └── index.ts
└── amanah-tabs/
    ├── AmanahTabs.tsx
    └── index.ts
```

Rules:

- Do not rename the four existing folders.
- Do not replace this structure with a different architecture.
- Keep folder names in the `amanah-*` format.
- Keep component names in the `Amanah*` format.
- Keep a folder-level `index.ts` and the root barrel export.
- Keep `amanah-styling.scss` as the shared style entry unless the team explicitly requests otherwise.

## Current Placeholder Findings

The following files currently render placeholder paragraphs only:

- `AmanahButton.tsx`
- `AmanahCard.tsx`
- `AmanahFormControls.tsx`
- `AmanahTabs.tsx`

The existing barrel files already expect several exports that are not implemented, including:

- `AmanahButtonProps`
- `AmanahButtonVariant`
- `AmanahButtonSize`
- `AmanahCardHeader`
- `AmanahCardBody`
- `AmanahCardFooter`
- card prop interfaces;
- `AmanahInput`
- `AmanahSelect`
- `AmanahCheckbox`
- form-control prop interfaces.

The implementation should satisfy these existing contracts instead of creating parallel replacements.

## Reuse Existing Components

- Before creating a shared component, inspect the existing project for a reusable implementation.
- Prefer extending an existing reusable component when it can satisfy the Figma requirements without introducing application-specific behavior.
- Do not introduce parallel implementations of the same UI element.
- Create a new component only when the existing implementation cannot meet the required Figma appearance, states, composition, or API.
- Keep the Amanah shared components consistent with the project's established React, TypeScript, accessibility, and styling conventions.
- Reuse must not couple the shared UI library to APIs, routing, authentication, or business logic.

## Components Included in This Sprint

### 1. AmanahButton

File:

```text
src/components/shared/amanah/amanah-buttons/AmanahButton.tsx
```

Required variants:

- `primary`
- `secondary`
- `outline`
- `ghost`
- `danger`

Required sizes:

- `small`
- `medium`
- `large`

Required capabilities:

- loading state;
- disabled state;
- full-width option;
- leading icon;
- trailing icon;
- native button attributes;
- forwarded ref;
- Light/Dark support;
- LTR/RTL-safe icon placement.

### 2. AmanahCard Primitives

File:

```text
src/components/shared/amanah/amanah-cards/AmanahCard.tsx
```

Exports:

- `AmanahCard`
- `AmanahCardHeader`
- `AmanahCardBody`
- `AmanahCardFooter`

Required variants:

- `surface`
- `glass`
- `outlined`
- `interactive`

These primitives must be composable and contain no content-specific business logic.

### 3. AmanahPostCard

Presentational props:

- author name;
- avatar;
- timestamp;
- post text;
- optional media slot;
- like/comment/repost counts;
- selected action states;
- action callbacks;
- disabled action state;
- loading/skeleton state.

No API calls, routing, session state, or post mutations belong inside the component.

### 4. AmanahPhotoCard

Presentational props:

- image source;
- alt text;
- title/caption;
- optional author metadata;
- aspect ratio;
- loading state;
- optional action slot.

### 5. AmanahVideoCard

Presentational props:

- thumbnail source;
- title;
- optional author metadata;
- duration;
- view/engagement metadata;
- play indicator;
- loading state;
- disabled state;
- optional action slot.

The component must not initialize or control an application video player.

### 6. AmanahGalleryCard

Capabilities:

- one image;
- two-image layout;
- three-image layout;
- four-image layout;
- overflow count for additional items;
- image and video item indicators;
- responsive layout;
- LTR/RTL-safe ordering;
- loading state;
- item-click callbacks supplied by the consumer.

The Gallery Card must compose the same card and media primitives rather than duplicate surface markup.

Card-specific implementations for Post, Photo, Video, and Gallery should follow Asad's intended architecture.

If separate files align with the existing card structure, create them. Otherwise, implement the variants through the current card architecture without introducing unnecessary files. The final organization should favor clear composition and maintainability while keeping the sprint change set small.

### 7. AmanahFormControls

File:

```text
src/components/shared/amanah/amanah-form-controls/AmanahFormControls.tsx
```

Exports:

- `AmanahFormField`
- `AmanahInput`
- `AmanahTextarea`
- `AmanahSelect`
- `AmanahCheckbox`

Required states:

- default;
- error;
- success;
- disabled;
- loading where applicable.

Shared field capabilities:

- label;
- placeholder;
- description;
- error/success message;
- leading/trailing elements;
- native element props;
- forwarded refs;
- accessible label/message relationships;
- Light/Dark support;
- logical RTL/LTR positioning.

Radio, switch, upload, autocomplete, and date-picker systems are not included in this sprint.

### 8. AmanahTabs

File:

```text
src/components/shared/amanah/amanah-tabs/AmanahTabs.tsx
```

Exports:

- `AmanahTabs`
- `AmanahTabList`
- `AmanahTab`
- `AmanahTabPanel`

Required variants:

- `underline`
- `pill`

Required capabilities:

- controlled selection;
- uncontrolled selection;
- disabled tabs;
- keyboard navigation;
- correct tab ARIA semantics;
- responsive horizontal scrolling;
- RTL-aware left/right key behavior;
- Light/Dark support.

## Allowed Supporting Primitives

Only primitives directly required by the reviewed components will be implemented.

Typography, Avatar, AvatarGroup, Badge, Chip, Spinner, Skeleton, and Icon are candidates, not mandatory deliverables. Implement each primitive only when it is directly required by the reviewed Figma components or by a documented state in the showcase. Postpone all unnecessary primitives to a future sprint.

File:

```text
src/components/shared/amanah/AmanahPrimitives.tsx
```

### AmanahTypography

Why required:

- avoids repeating Figma font sizes, weights, line heights, and colors across buttons, fields, tabs, and cards;
- provides semantic rendering while maintaining the visual type scale.

### AmanahAvatar

Why required:

- used by Post Card and optional Photo/Video author metadata;
- provides image and initials fallback through one shared implementation.

### AmanahAvatarGroup

Why required:

- demonstrates the overlapping multi-user avatar pattern present in social UI;
- reuses `AmanahAvatar` without duplicated markup.

### AmanahBadge

Why required:

- used for counts, media labels, status indicators, and small card metadata.

### AmanahChip

Why required:

- used for category/tag examples associated with reviewed card content.

### AmanahSpinner

Why required:

- shared by loading buttons and form controls.

### AmanahSkeleton

Why required:

- shared by Post, Photo, Video, and Gallery loading states.

### AmanahIcon

Why required:

- normalizes Figma icon sizes and alignment;
- prevents intrinsic-size layout issues;
- centralizes decorative/accessibility behavior.

No larger supporting system may be added during this sprint.

## Styling Scope

File:

```text
src/components/shared/amanah/amanah-styling.scss
```

Only tokens and utilities required by the included components will be added:

- Figma colors for Light and Dark;
- type sizes, weights, and line heights;
- spacing used by the reviewed components;
- border radii;
- border colors;
- card and control shadows;
- focus styles;
- disabled styles;
- loading animation;
- logical inline/block properties for RTL/LTR;
- responsive card and gallery rules;
- `prefers-reduced-motion` handling.

Avoid creating a large future-facing token system during this sprint.

Reuse the styling solution already adopted by the project. If SCSS is already configured and supported, continue using `amanah-styling.scss`. Otherwise, do not introduce a new styling dependency without explicit team approval. Any alternative must preserve Asad's structure and remain limited to the reviewed components.

## Files to Modify

```text
src/components/shared/amanah/index.ts
src/components/shared/amanah/amanah-styling.scss

src/components/shared/amanah/amanah-buttons/AmanahButton.tsx
src/components/shared/amanah/amanah-buttons/index.ts

src/components/shared/amanah/amanah-cards/AmanahCard.tsx
src/components/shared/amanah/amanah-cards/index.ts

src/components/shared/amanah/amanah-form-controls/AmanahFormControls.tsx
src/components/shared/amanah/amanah-form-controls/index.ts

src/components/shared/amanah/amanah-tabs/AmanahTabs.tsx
src/components/shared/amanah/amanah-tabs/index.ts
```

## Files to Create

```text
src/components/shared/amanah/AmanahPrimitives.tsx

src/app/(unprotected)/ui-components/page.tsx
src/app/(unprotected)/ui-components/showcase.module.css
```

`AmanahPrimitives.tsx` is created only if at least one approved supporting primitive is directly required.

Card-specific files are conditional. If separate files fit Asad's existing card architecture, they may be created under `amanah-cards`. Otherwise, Post, Photo, Video, and Gallery are implemented through the existing card files and exports without adding unnecessary files.

No existing product-page file is included in the modification list.

## Showcase Page

Route:

```text
/ui-components
```

The showcase must render:

### Buttons

- primary;
- secondary;
- outline;
- ghost;
- danger;
- all sizes;
- leading/trailing icons;
- loading;
- disabled;
- full width.

### Cards

- base card variants;
- Post Card;
- Photo Card;
- Video Card;
- Gallery with 1, 2, 3, 4, and overflow items;
- loading states;
- disabled action states.

### Form Controls

- default;
- filled;
- error;
- success;
- disabled;
- loading;
- textarea;
- select;
- checkbox.

### Tabs

- underline;
- pill;
- disabled item;
- overflowing labels.

### Supporting Primitives

- every supporting primitive implemented because it is directly required by the reviewed components;
- its relevant variants and states;
- a short note identifying which reviewed component requires it.

### Review Modes

- Light Mode;
- Dark Mode;
- LTR;
- RTL;
- desktop-width examples;
- narrow/mobile-width examples.

The showcase uses local sample data only and performs no API calls.

## Implementation Sequence

### Step 0 — Approval and project conventions

- Team approves this focused plan.
- Confirm the styling approach already supported by the project.
- Do not add a styling dependency without explicit team approval.

### Step 1 — Styling foundation and primitives

- Add only the Figma tokens required for this sprint.
- Implement only the supporting primitives directly required by the reviewed Figma components.
- Update root exports.

### Step 2 — Button

- Replace the placeholder.
- Implement variants, sizes, loading, disabled, icon slots, refs, and native props.
- Add button examples to the showcase.

### Step 3 — Card foundation and media cards

- Replace the base card placeholder.
- Implement Card Header, Body, and Footer.
- Implement Post, Photo, Video, and Gallery cards through composition.
- Add all card and loading examples to the showcase.

### Step 4 — Form controls

- Replace the placeholder.
- Implement Input, Textarea, Select, Checkbox, and Form Field states.
- Add form examples to the showcase.

### Step 5 — Tabs

- Replace the placeholder.
- Implement controlled/uncontrolled tabs, keyboard behavior, disabled states, and RTL behavior.
- Add tab examples to the showcase.

### Step 6 — Focused verification

- Confirm every public export is demonstrated.
- Compare each reviewed component with its relevant Figma example.
- Verify Light/Dark.
- Verify LTR/RTL.
- Verify narrow and wide layouts.
- Verify loading and disabled states.
- Run safe targeted TypeScript and formatting checks.
- Confirm no API, business-logic, authentication, routing, admin, or product-page file was changed.

## Acceptance Criteria

- The four existing Asad folders remain unchanged in name and purpose.
- All four placeholders are replaced by production-ready typed components.
- Post, Photo, Video, and Gallery card components are implemented.
- Only directly required supporting primitives are added; unnecessary primitives are postponed.
- Components are presentational and contain no API, routing, authentication, or business logic.
- Components expose reusable TypeScript props and variants.
- Components support Light/Dark and LTR/RTL.
- Components include loading and disabled states where applicable.
- Components respond correctly in narrow and wide containers.
- `/ui-components` displays every implemented component, state, and variant.
- No existing application page adopts or replaces components during this sprint.
- No out-of-scope system is implemented.

## Missing or Ambiguous Design Details

- Figma does not expose local component sets or variables for these screens.
- Not every hover, pressed, disabled, loading, error, or success state is explicitly drawn.
- Dedicated mobile component frames were not identified in the supplied sections.
- Some Dark Mode layers retain Light Mode names.
- Code Connect is unavailable for the current Figma seat.

For missing states, implementation must derive the smallest consistent state change from the same Figma colors and geometry, document it in the showcase, and avoid inventing a new visual language.

## Decisions Required Before Coding

1. Approve this focused component and file list.
2. Confirm the existing project styling solution to use; adding a dependency requires separate explicit approval.
3. Approve `/ui-components` as the isolated showcase route.

Implementation begins only after these decisions are approved.
