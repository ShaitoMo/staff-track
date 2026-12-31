---
version: 1
slug: "src-app-app-page-tsx"
primary_target: "src/app/(app)/page.tsx"
related_targets: ["src/components/dashboard/branches-today.tsx"]
---

# Owner/manager dashboard

Mode: operate. Owners and managers, at a desk, opening the app to find and fix today's problems. Keeps the StaffTrack look in DESIGN.md, the staff Home unchanged, every figure from existing /api routes. Attendance is only judged for past days.

## Direction contract

THESIS: the day is one clock shared by every branch; a hole is seen at the hour it happens. Refuses the totals strip plus one card per branch.

OWN-WORLD: DESIGN.md as is. Card panels on Paper, hairline hour ticks, Geist Mono hours, Ledger Ink seats, hollow seats with a red dot for what is short. No new color.

STORY: the manager sees which period is short, whether it is running or still ahead, and opens the schedule to fill it.

FIRST VIEWPORT: title and day nav on one row. Below, full width, the timeline: branch names in a 10rem column, one bar per period on the hour axis, a line at the current time, elapsed time tinted. Under it, two thirds "To fix", soonest first, one outline action per row; one third tasks due and attendance per branch.

FORM: the day on one clock, structure 6 of 7, seed key 4460d07b. Signature interaction: each bar opens its branch's schedule, in edit mode when it can still be filled. No entrance motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
