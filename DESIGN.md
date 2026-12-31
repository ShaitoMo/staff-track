---
name: StaffTrack
description: Internal ops console for a multi-branch market chain — scheduling, tasks, attendance, and coverage.
colors:
  market-blue: "#0066CC"
  ledger-ink: "#16191B"
  slate: "#5B6368"
  paper: "#F8FAFA"
  card: "#FFFFFF"
  hairline: "#E2E5E4"
typography:
  display:
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "normal"
  body:
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.02em"
  mono:
    fontFamily: "var(--font-geist-mono), ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  sm: "0.27rem"
  md: "0.36rem"
  lg: "0.45rem"
  xl: "0.63rem"
components:
  button-primary:
    backgroundColor: "{colors.market-blue}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    padding: "0 0.625rem"
    height: "2rem"
  button-primary-hover:
    backgroundColor: "{colors.market-blue}"
    textColor: "#FFFFFF"
---

# Design System: StaffTrack

## Overview

**Creative North Star: "The Back-Office Ledger"**

StaffTrack is the room behind the counter, not the storefront: an owner or manager's working surface for scheduling, task oversight, attendance, and coverage across branches of a market chain. The system is quiet and dense rather than expressive — closer to a well-run ledger or a register terminal than a marketing product. Its job is to make status legible at a glance across many rows (shifts, tasks, staff, branches) and to get a manager in and out of a task fast, not to hold attention.

One deliberate exception carries the brand: a single confident blue accent, used sparingly for primary actions and interactive state. Everything else is neutral. Staff-facing screens (viewed on a phone, on shift) get the same restraint but larger touch targets and less information density per screen than manager/owner screens.

**Key Characteristics:**
- Restrained: neutral slate ground, one committed accent, no decorative color
- Dense and scannable for manager/owner screens; simplified and touch-first for staff screens
- Flat by default — structure comes from borders and spacing, not shadows
- A workhorse UI typeface, not a display face; nothing here performs personality through type

## Colors

Restrained strategy: a neutral slate palette carries the whole system; one accent is spent deliberately, not scattered.

### Primary
- **Market Blue** (`#0066CC`): the one committed accent. One job: it marks what you can act on — primary buttons, links, focus rings. It never marks where you are (the nav's active item is neutral) or what's chosen in a page (Ledger Ink, below). Used on a small minority of any given screen — its rarity is what makes it read as the thing to act on. (Darkened from an earlier `#1E90FF` to clear WCAG AA 4.5:1 contrast with white button text — `/impeccable audit` flagged the original at 3.2:1.)

### Neutral
- **Ledger Ink** (`#16191B`): primary text.
- **Slate** (`#5B6368`): secondary/muted text, placeholder text.
- **Paper** (`#F8FAFA`): app background.
- **Card** (`#FFFFFF`): surface background (cards, table rows, panels) against Paper.
- **Hairline** (`#E2E5E4`): borders, dividers, table rules.
- **Ledger Ink, as a surface** (`#16191B`, the `--sidebar-*` tokens): the owner/manager left bar, the app's one dark region — text `#E6E9E8`, group labels and icons `#949C9F` (6.3:1), hover `#23282B`. It frames every manager screen so the app is recognisable at a glance, and lets the Market Blue active item read as the only color on it. The one other dark surface is the band naming the person on their Profile, in the same tokens.

### Semantic (functional, not brand)
Destructive, warning, success/verified, and informational states use shadcn's default semantic palette (e.g. destructive `oklch(0.577 0.245 27.325)`, used on the login page's error `Alert`) rather than custom values — these communicate system status, not brand character, and don't count against the one-accent restraint. (Success/verified reads as green per convention — distinct from the Market Blue brand accent, not a competitor to it.)

One adjustment: the destructive `Badge` (e.g. "Overdue", "Declined") sets its text in `color-mix(in oklch, var(--destructive) 85%, black)`, because the plain token on its own 10% tint measured 4.0:1 at 12px on a white card; the darker shade clears AA's 4.5:1 at 5.7:1 on a card and 5.4:1 on the `#f8fafa` page background. Dark mode keeps the plain token.

Status color marks, it doesn't fill. In the schedule grid a position still needing someone is an empty box with a dashed destructive outline and "Add" in ink, not a tinted cell; once its day is over it turns to a Hairline outline and "Not filled" in muted text, and in a week nobody is on yet every box is outlined in Slate, since red everywhere marks nothing. The week's count and the phone day strip use a small destructive dot (`NEEDS_DOT`, `src/lib/schedule-grid.ts`) before the number: when most of a week is short, filled cells turned the grid pink and stopped reading as a signal. Red text is kept for real conflicts (a register with two people on it) and errors; an unstaffed register is muted, since the week's summary line already counts it.

**What gets red.** Red means a manager must act: a slot short, a no-show, a missing punch, a declined task, an error. A state that only describes something stays quiet — an inactive user is a dashed muted outline badge, not red — and approved/verified gets `--success` (`#15803d`, 5.0:1 on white) as a green outline badge (`variant="success"`), so it reads apart from Completed, which still waits on review. The dashboard follows the schedule's mark: a dot on each period's "Short: …" line and a hollow red-outlined seat per missing person while the period can still be filled; once it is over both turn neutral. On a past day the dot moves to its no-shows and missing punches. Nothing else is red. Attendance's badges (`attendance-status.tsx`) are the reference for how loud each state is.

**What gets amber.** `--warning` (`#7a4a00` on a 16% amber tint, `variant="warning"`) marks a slip on the Profile's Issues and task results: late, left early, done late. It happened and is worth noticing, but asks for nothing, so it sits a step below red. Attendance pages keep the plain outline for these.

**Links.** A link inside a sentence or standing alone as text is Market Blue (`text-primary`). A heading or section label that opens the page behind it (a dashboard branch name, "Attendance ›") stays in its text color with a chevron and turns blue on hover — the chevron is the affordance, so a card isn't covered in blue.

**Chosen vs. current.** Market Blue marks only what you can act on: the page's one main action, links, focus. Where you are in the app is neutral — a lighter surface and a heavier weight in the nav (below). An option chosen *inside* a page — a day in the phone day strip, a branch button, the Tasks / Instances toggle — is solid Ledger Ink on an outline control (`CHOSEN`, `src/lib/selection.ts`), so a picker never puts a second blue fill beside the main action. Active/Inactive badges are one style everywhere: plain outline for active, dashed muted outline for inactive. A ticked checkbox follows the same rule: Ledger Ink fill, not blue; an unticked one has a Slate border (`border-muted-foreground/80`, about 3.9:1 on white), since the Hairline border measured 1.25:1, under WCAG 1.4.11's 3:1.

### Named Rules
**The One Accent Rule.** Market Blue appears only on what can be acted on: the primary action per view, links, and focus rings — not on navigation state, selection, or status. Never as a background fill for large regions, never as a second competing accent elsewhere on the same screen, and never doing double duty as a status color.

## Typography

**UI Font:** Geist Sans (`next/font/google`, wired in `src/app/layout.tsx` as `--font-geist-sans`), system-ui fallback.
**Tabular/Mono Font:** Geist Mono (`--font-geist-mono`), for IDs, phone numbers, timestamps, and anything meant to align in a column.
**Arabic:** IBM Plex Sans Arabic, self-hosted from `src/app/fonts/` via `next/font/local` (family `plexArabic`, `--font-arabic`), placed after Geist in every font stack in `globals.css`. Geist has no Arabic glyphs, so Latin text stays in Geist and only Arabic falls through to Plex; one stack serves both languages. At Geist's size and weight Plex reads smaller and fainter than the Latin beside it, so Arabic is set one step heavier and a little larger: the faces are mapped up a weight (Plex 500 serves 400, 600 serves 500, 700 serves 600) and carry `size-adjust: 108%`, with a `unicode-range` so none of it touches Latin. The stacks name the families directly (`"Geist", plexArabic, "Geist Fallback", …`) rather than using the next/font vars, because each var ends in a local-Arial fallback face that has Arabic glyphs and would catch the Arabic before Plex (Turbopack ignores `adjustFontFallback: false`). An Arabic date runs about twice the length of the English one, so the week grid's day headers stack the weekday over the date. Arabic text takes no letter-spacing (it breaks the joins), so tracking utilities are `ltr:`-only. Arabic mode keeps Western digits (0–9) and Lebanese month names (أيلول, تشرين الأول: `ar-LB`).

**Character:** A plain, highly legible grotesque built for interfaces, not editorial display — chosen because it's already the project's font and because Operate-mode surfaces are better served by a workhorse face than an expressive one.

### Hierarchy
- **Display** (600, 20px, 1.25 line-height): card titles and every page's `h1` (`text-xl font-semibold`), e.g. the login card's "StaffTrack" title.
- **Body** (400, 14px, 1.5 line-height): default UI text, form labels, descriptions, table cells.
- **Label** (500, 12px, 1.35 line-height, 0.02em tracking): table headers, field labels, status chips.

### Named Rules
**The No-Display-Face Rule.** Nothing on an Operate screen is set in a font chosen for personality. If a heading wants more presence, that's a weight/size change, never a new typeface.

**The Logical-Sides Rule.** The app runs right to left in Arabic (the default) and left to right in English, so spacing and position use logical classes — `ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `border-s`/`border-e` — never `ml-`/`pr-`/`left-`/`text-right`. An icon that points along the reading direction (chevrons, arrows) gets `rtl:rotate-180`. A phone number is `<bdi dir="ltr">` inside a block that keeps the page's alignment. Text people type (task titles, descriptions, photo titles) is wrapped in `<bdi>`, and a name interpolated into a sentence goes through `isolate()` (`src/i18n/locales.ts`), so an English name inside Arabic keeps its punctuation in place. No UI string is written inline: it lives in `src/i18n/dictionaries/{en,ar}/*`.

## Layout

The shell (`src/app/(app)/layout.tsx`) answers two questions at a glance — which branch, and where in the app — and otherwise stays out of the page's way. Content density is high: compact row heights, minimal padding between related fields, generous padding only around page-level containers.

- **Top bar** (everyone; sticky, 56px, on Card white with a Hairline bottom border, a step up from the Paper page so it reads as its own band; the staff tab bar matches): StaffTrack, then for owners and managers the **branch switcher**, and the account menu (name and role; Log out) at the right. On a wide screen the brand sits in a 14rem cell over the left bar, with the same right border, so the switcher starts where the page area does (on a very wide screen the centred page column starts further in).
- **Left bar** (owners and managers, `lg` up): fixed 14rem, labels always shown, grouped — *Today* (Dashboard), *Run* (Schedule, Attendance, Tasks), *Setup* (Users, Branches, Registers, Periods, Roles & coverage, Scheduling rules; for the owner also Section types and Audit) — then, last and outside the groups, a link to the cooperative's own admin site, which opens in a new tab. The bar is Ledger Ink, and on wide screens the StaffTrack cell tops it, so the dark column runs unbroken from top to bottom. Each item is a lucide icon plus label; the active one sits on a lighter Ledger Ink step (`--sidebar-accent`, `#2A3034`) in white at weight 500, the rest at 400 — a quiet "you are here", not a colored pill. The whole menu shows without scrolling: rows (36px down to 24px) and the gaps between groups shrink with the window's height, which fits the owner's 14 links from about 530px tall; a shorter window, or a touch screen with its 44px rows, still scrolls. Below `lg` it becomes a slide-out sheet on the same dark surface behind a menu button in the top bar, which closes once the chosen page arrives.
- **Branch switcher** (`branch-switcher.tsx`): one choice every owner/manager page follows, kept in the `stafftrack_branch` cookie; a `?branch=` link still wins and counts as choosing that branch. "All branches" plus each branch the API scopes to the viewer; someone with one branch sees its name as plain text, not a menu. The rule lives in `src/lib/branch-selection.ts` and is shared by the pages and the switcher, so the label always names what the page shows. It is a preference, never a gate — the routes' RBAC checks are.
- **Page column**: every page sits in one centred column, `max-w-7xl` (1280px), set once in the shell; Back, the title, tables, cards and forms all share its two edges, and only running text and short inline add forms are narrower. For staff the shell keeps the column phone-shaped (`max-w-2xl`, still centred) below `lg`. A page never sets its own width. The one exception is the owner/manager weekly schedule, whose seven days need the room: its root sets `data-page-width="full"`.
- **Scrollbars**: `html` keeps the scrollbar's space (`scrollbar-gutter: stable`) so pages don't shift sideways, and in Arabic, where that space is beside the dark left bar, it and the page's scrollbar take the bar's colors; the dark left bar and its phone sheet use `sidebar-scrollbar`, thin and in its own colors.
- **Back** (`back-button.tsx`, everyone; first thing in the page column, above the title): a small ghost link, arrow and "Back" in muted text, 44px tall on a touch screen. It goes to the page the viewer was just on, or one level up when there is none, and is absent on the start page when nothing came before it. Weeks, dates and tabs count as one page, and a form that was left is never gone back to. The rules live in `src/lib/page-trail.ts`; a page never adds a Back of its own.
- **"All branches" on a per-branch page** (Schedule, Attendance, Roles & coverage): one week nav, then every branch's view stacked under its name (`branch-stack.tsx`), each foldable and with an "Only this branch" link. Pages that already list across branches (Dashboard, Users, Registers, Periods, Tasks, Audit) follow the switcher too, showing only the selected branch's rows; under "All branches" they show one combined list rather than a stack. Audit says so above its table, since entries that belong to no branch (sign-ins, roles, user accounts) are then left out.

The login page is a single centered `Card` (`max-w-sm`) on the bare `Paper` background — deliberately the simplest possible surface, since it's the one screen with no navigation and no session yet.

Staff-facing screens drop the sidebar for a single-column, mobile-first layout with larger touch targets and one primary action per screen — these are used standing up, on a phone, mid-shift, not at a desk. Their five sections (Home, My tasks, Schedule, Attendance, Guide) are top-bar links from `md` up (the active one on a soft ink tint, `bg-foreground/8`) and a **bottom tab bar** on a phone: icon over label, 64px tall cells, the active tab's icon on the same soft ink pill, its label in semibold, clear of the home indicator, with page content padded so nothing hides behind it. Staff get no branch switcher; their pages already cover all their branches.

The staff Home (`src/components/dashboard/staff-today.tsx`) is the reference, and it is about right now:
- **Now block** first: where today's shift stands — "On shift · 1 h 27 min left" (the one status mark, a small `--success` dot), "Starts at 15:00", or "Done for today" — then the period name large with its hours in Geist Mono, the register (and branch, with two), and a "Then …" line for a second shift that day. Worked out at page load (`shiftNow`, Beirut wall clock); no ticking timer.
- **Tasks today**, the branch of the current or next shift first; with two branches each sits under a small "At Hamra" label. An empty day says "Nothing due today." on one line.
- **Missed**: a recurring task's missed days fold into one quiet line per task ("Missed 21 days, since Mon 19 Oct") — muted, not red, no photo buttons, with a note that the manager sees them. Only today's copy of a recurring task can be done; a one-off past its day keeps its buttons and an Overdue badge (`splitMissed`, `src/lib/staff-home.ts`).
- **Tomorrow** and **Attendance** are quiet link rows (label, one line of what's there, a chevron) on Card; the full figures live on their own pages.

At `lg` the rows move to a 20–22rem side column (same DOM order, so focus order is unchanged), and task cards go two-up once the main column clears `@3xl` — only when a group has more than one card, so a lone card keeps the full width. My tasks is the full list: Today, Missed, Tomorrow (view only, no photo buttons), Recently done. A completed task leaves the list on refresh, so "Sent for review" is announced from an always-mounted live region above the list (`completion-notice.tsx`).

## Elevation & Depth

Flat by default. Structure comes from the Hairline border and background-color steps (Paper vs. Card), not shadows. Shadows are reserved for genuinely elevated, temporary surfaces — dropdown menus, dialogs, toasts (the staff "Sent for review" notice floating above the tab bar is one) — never for resting cards or table rows. (shadcn's `Card` primitive ships a `ring-1 ring-foreground/10` rather than a shadow, which fits this system's flat-by-default rule.)

### Named Rules
**The Flat-By-Default Rule.** A card or table row sitting in its normal place never has a shadow. A shadow means "this is floating above the page right now" (a menu, a modal), not "this is a card." A dialog's backdrop is a plain 10% black tint with no blur, so the page behind it stays readable; the Auto-fill review depends on it.

## Shapes

Modest, slightly restrained corner rounding — `--radius: 0.45rem` (~7px) as the base, yielding `sm` 0.27rem (~4px), `md` 0.36rem (~6px, buttons/inputs), `lg` 0.45rem (~7px, cards), `xl` 0.63rem (~10px). Enough to feel current, not soft or playful. Table containers and dense data regions may use `sm` or no rounding to reinforce the ledger/ops feel. Borders are 1px Hairline; no heavy or double borders.

## Components

### Buttons
- **Shape:** `rounded-lg` at the button-group level, `md` radius (0.36rem) at most individual sizes.
- **Primary** (`variant="default"`): `bg-primary` / `text-primary-foreground` — Market Blue fill, white text. Used for exactly one action per view (e.g. "Sign in").
- **Hover / Focus:** hover fades to `bg-primary/80`; focus shows a `--ring` (Market Blue) 3px ring via `focus-visible:ring-3 focus-visible:ring-ring/50`.
- **Everything else's focus:** text links and plain buttons with no focus style of their own get a solid 2px Market Blue outline with a 2px offset (`:focus-visible` in `globals.css`'s base layer, `outline-ring` at full opacity). The former half-opacity default measured ~2.4:1, under WCAG 1.4.11's 3:1; the solid outline is 5.3:1 on Paper. Components that set `outline-none` keep their own ring. On the dark left bar the outline turns light (`outline-sidebar-foreground`, 14:1), since blue on Ledger Ink is only 3.2:1.
- **Repeated actions:** when a list repeats the same button per item (e.g. "Take photo" on each task card), its `aria-label` starts with the visible text and adds the item ("Take photo for Restock shelves, due Sun 4 Oct").
- **Outline / Secondary / Ghost / Destructive:** available (`src/components/ui/button.tsx`) for lower-emphasis and dangerous actions; not yet used in shipped UI beyond `Logout` (`variant="outline"`).
- **Pending state:** no built-in loading prop — compose `Spinner` (`data-icon="inline-start"`) + `disabled`, as done on the login button.

### Cards
- **Corner Style:** `rounded-xl` (0.63rem).
- **Background:** `Card` (`#FFFFFF`) against the `Paper` page background.
- **Shadow Strategy:** none — `ring-1 ring-foreground/10` instead, per Elevation & Depth.
- **Composition:** `CardHeader` (`CardTitle` + `CardDescription`) then `CardContent`; used on the login page exactly this way, nothing added to `CardContent` beyond the form.

### Inputs / Fields
- **Style:** `Input` is a plain bordered field (`Hairline` border, `Paper`-adjacent background); always wrapped in `Field` + `FieldLabel` from `src/components/ui/field.tsx`, never a raw `<label>`/`<input>` pair.
- **Focus:** border shifts to `--ring` with a soft 3px ring, matching Button's focus treatment for consistency.
- **Error state:** field-level errors use `data-invalid` on `Field` + `aria-invalid` on the control (per the shadcn convention); the login page instead uses a form-level `Alert` since a credential rejection isn't attributable to one specific field.

### Pages and tables
- **Every page names itself.** A page exports `metadata.title` (the root layout's template adds " · StaffTrack"); the title matches the page's `h1`, and Home is "Dashboard" or "Home" by role. Nothing above the `h1` is a heading — the left bar's group labels are plain text naming their lists.
- **Skip link.** "Skip to content" is the first Tab stop on every signed-in page and moves focus to `<main id="main">`.
- **One blue per screen holds when branches stack.** A per-branch action that's primary on one branch's page (Import file) goes outline when "All branches" stacks several, so the screen never shows a row of blue buttons.
- **Tables sit on Card**, like every other panel: `rounded-lg border border-border bg-card`. Row actions are outline buttons (`cn(buttonVariants({ variant: "outline", size: "sm" }))` — without `cn` the base `border-transparent` wins and the outline disappears), a secondary action beside them ghost.
- **Audit rows** (`audit-table.tsx`) wrap instead of truncating: who or what on one line, its day and hours unbroken on the next, so a clipped cell never shows half a time. The action name ends in a muted chevron and its button covers the whole cell (the whole card on a phone). An empty result names the filters behind it and offers a way out of each.
- **Profile** (`/users/[userId]`, `src/components/profile/`) is an overview of one person: a Ledger Ink band (initials, name, status, role, branches, phone, Edit), a month bar, the month's figures in an Attendance card and a Tasks card, then Issues (every problem shift and task, newest first) beside Recent tasks, and a table of the past six months, each opening on a press. "View all" opens the month's full shifts or tasks in place (`?show=attendance|tasks`). A dash in the table is a month with nothing to judge, never a clean one. The grace period is stated above the full shifts, and a shift missing a punch links to its day on Attendance. No score or ranking, and the figures stay neutral: color is only on the rows. A name in the Users list opens it, in text color with a muted chevron.
- **Role names** are stored lowercase and shown capitalized wherever they stand alone (table row headers, pickers, badges); inside a sentence ("Short: 1 cashier") they stay lowercase.

### Weekly schedule
`src/components/schedule/` has no separate edit mode: the week is read and filled in the same grid, and edits stay a draft until Save.
- **A line for every position.** One table per shift period, roles down, seven days across; three cashiers needed is three lines, and a person keeps one line across the week where it fits.
- **From today on leads.** Days already over are muted, names and gaps alike, so ink and red are only on what can still change. Today's column is the one tint.
- **Quiet until pointed at.** The plus for an extra line, and for a spare box, appears on hover or keyboard focus; a screen without hover always shows it. A role nobody works that day is a dash.
- **Registers** are a small number chip in the wide grid (keyed above it) and "Register 2" in full in the day view.
- **Below `xl`** it is one day at a time: a day strip that stays under the top bar, each day with how many people it still needs, then that day's shifts, side by side from `md`.
- **The Auto-fill review** (`proposal-review.tsx`) is the same grid in a wide dialog, holding only what would change: a solid box per suggested person, a dashed destructive "2 short" where nobody fits, and a darker border on a box the manager changed. Any box opens the schedule's own menu. Why places are short comes above it, one line per cause with its way out beside it; each person's shifts for the week come below, and picking a name lights up their days. The count and Approve stay in view while it scrolls. Below `lg` it lists day after day.

### Page forms
Every create/edit page (tasks, users, branches, registers, periods) is one `FormCard` (`src/components/layout/form-card.tsx`) on Card: `FormAlerts` on top for form-level messages, then `FormSection`s under Hairline rules — the section name in a 10rem left column from `md` up, the fields to its right — and `FormFooter` with the one primary button at the right. An edit page puts an outline Discard (`DiscardLink`) before it: off until something changes, it asks first, then goes back to the list. Scheduling rules has no list, so its Discard restores the saved rules in place.
- **The card fills the page column** (see Layout), like the tables on the list pages, so moving from a list to its edit page keeps the same edges. Short pickers share a row (`lg:grid-cols-3` on the section) instead of each stretching to 500px+. A date or a three-word select never takes a full row; free text (Title, Name) may.
- **Order reads left to right as it's filled in** — Branch, then Assign to, then Person — so a field another depends on comes first in the row.
- **Touch:** on a coarse pointer the card's inputs, select triggers and footer buttons grow to 44px; a mouse keeps the dense 32px.
- **New credentials:** a form that creates someone else's login sets `autoComplete="off"` on the phone and `new-password` on the password, so the browser doesn't fill in the signed-in manager's own.
- The roles page's "New role" stays an inline form: it adds one row to the table above it, not a page.
- **Text in both languages** (role, branch, period, task and shelf-guide names) is two fields side by side, English then Arabic, through `BilingualFields` (`src/components/layout/bilingual-fields.tsx`); each keeps its own language's direction whatever the site's.

### Alerts
- **Style:** `variant="destructive"` — `Card`-colored background, destructive-red icon and text, used for the login page's "Invalid phone or password" message. No decorative border color beyond the default.

## Do's and Don'ts

### Do:
- **Do** spend Market Blue on exactly one primary action per view.
- **Do** default to borders and spacing for structure, not shadows.
- **Do** keep staff-facing (phone) screens to one primary action and larger touch targets than manager/owner screens.
- **Do** use Geist Mono for anything meant to align in a column (times, IDs, phone numbers).
- **Do** wrap every form control in `Field` + `FieldLabel`, never a raw `div`/`label`.

### Don't:
- **Don't** introduce a second decorative accent color alongside Market Blue.
- **Don't** use a display/serif/expressive typeface anywhere in this system — this is an Operate surface, not a marketing one.
- **Don't** add shadows to resting cards, table rows, or sidebar items.
- **Don't** reduce information density on manager/owner screens to chase a "cleaner" look at the cost of scanability.
- **Don't** attach a credential/login error to one field when it isn't attributable to it — use a form-level `Alert` instead.
