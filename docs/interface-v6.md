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

## Second implementation (dev2)

- Profile header with initials, role, archive and parody links.
- Native keyboard-accessible settings disclosure groups, with appearance first;
  all 23 existing settings event handlers remain unchanged.
- Dashboard profile shortcut, clear Today heading and adjacent assessment/archive links.
- Rehearsal tabs for blocks, participants and description, including arrow-key,
  Home/End navigation, associated panels and per-rehearsal selection.
- Consistent modal, task and rehearsal block surfaces; narrow two-line gap times.
- Cancellation titles are struck through on the dashboard as well as the schedule.

Server-rendered checks cover rehearsal variants, tab/panel associations, participant
names, lesson cancellation, profile links and settings disclosure. TypeScript
passes; changed components have no new ESLint errors. Settings retains its three
pre-existing hook lint errors (verified against dev1).

## Third implementation (dev3)

- Seminar summaries, topic rows, empty states and controls use the shared list rhythm.
- Individual booking has readable date/time rails, larger actions and corrected
  mobile placement; booking/cancellation handlers are unchanged.
- Archive search, filters and cover cards use calmer surfaces without changing
  poster aspect ratios, whole-card links, sorting or file previews.
- Admin and headman navigation use opaque surfaces and readable labels. Mobile
  bars account for iOS safe areas and the DEV banner.
- The headman desktop workspace now subtracts sidebar width from its available
  width instead of extending past the viewport.
- Login has simpler wording and calmer surfaces; both authentication methods
  and every existing login handler are preserved.
- Vercel and all five dev2 workflows passed, including iOS and private tasks.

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

TypeScript passes and changed components introduce no ESLint errors. The 19 performance/loading
checks and 43 archive, PWA, tasks and personal-event checks pass. Webpack production
compilation and static generation pass using a cached font response and a dummy
MongoDB URI because this local environment cannot reach Google Fonts and has no
database configuration. Neither workaround is included in application code.

Full repository ESLint reports 50 pre-existing errors; three are in settings, whose
existing effects have not been changed by this presentation update.
Interactive visual verification is pending: the local environment denied opening
a listening port. No claim of browser or device validation is made here.
The deployed dev1 build and Versioning, Archive and Assessments workflows passed.
Its preview was opened in the browser and confirmed to require login; authenticated
screen validation is still pending.
