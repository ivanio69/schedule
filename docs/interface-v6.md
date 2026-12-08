# Interface v6

## Direction

Dark-first graphite surfaces, restrained customizable accents, icon-only navigation,
and static low-contrast silhouettes inspired by contemporary event production.
No photography, promotional archive banners, or decorative animation loops.
Light mode, sky colors, event colors and reduced motion remain available.

## First implementation

- Shared tokens and surfaces for student pages and management panels.
- Narrow start/end time columns for lessons, rehearsals, individual appointments,
  personal events and assessments; the dashboard uses the same two-line hierarchy.
- Compact secondary archive entry below the muted red assessment entry.
- Decorative background excluded from accessibility and pointer interactions.
- Matching PWA browser chrome and initial theme colors.
- Release 6.0.0, major channel, starting at dev1.

## Before merging

This is the first implementation of the approved concept, not a finished migration
of every screen. Continue on this PR after reviewing the deployed interface.

- [ ] Compare dashboard, schedule, settings, seminars and individual booking on mobile.
- [ ] Review admin and headman screens at phone and desktop widths.
- [ ] Check 320px widths, long subjects, text zoom, light mode and all custom accents.
- [ ] Check event dialogs, rehearsal blocks, tasks, invitations and keyboard navigation.
- [ ] Check iOS safe areas, loading transitions and reduced motion on device.
- [ ] Verify remaining functions: subgroup/Chinese mode, attendance, drafts, private
  notes, seminars, assessments, birthday cards, announcements, notification center,
  digests, calendar subscription, archive files and private parody draw/export.

## Validation

TypeScript and ESLint on changed TypeScript files pass. The 19 performance/loading
checks and 43 archive, PWA, tasks and personal-event checks pass. Webpack production
compilation and static generation pass using a cached font response and a dummy
MongoDB URI because this local environment cannot reach Google Fonts and has no
database configuration. Neither workaround is included in application code.

Full repository ESLint reports 50 errors in existing files outside this change.
Interactive visual verification is pending: the local environment denied opening
a listening port. No claim of browser or device validation is made here.
