---
version: 1
slug: "src-app-app-schedule-page-tsx"
primary_target: "src/app/(app)/schedule/page.tsx"
related_targets: ["src/components/schedule/schedule-grid.tsx","src/components/schedule/staff-schedule.tsx"]
---

# Weekly schedule

Mode: operate. Owners and managers at a desk or on a phone, building and reading one branch's week; staff on a phone, checking their own shifts and who is on. Must stay: the one-page landscape print by period and role; saving as one draft; every existing API and rule. User's words: improve it "overall", cover "everything, staff too", and "keep the same structure separating the shifts".

## Direction contract

THESIS: a line for every position. Three cashiers needed is three lines, and an empty box is the gap, so the week is filled in like a form. Refuses the read page plus separate edit page.

OWN-WORLD: DESIGN.md as is. Card tables with Hairline rules, names in Ledger Ink, dashed boxes for empty positions (destructive while they can still be filled, neutral once the day is over), Geist Mono hours. No new color.

STORY: the manager sees how many people are still needed from today on, clicks an empty box, sees who is free and how many shifts each has, picks one, saves.

FIRST VIEWPORT: title; week nav with Copy, Print and Auto-fill on one row; the needed count; then one table per shift, Morning above Evening, its name and hours in the corner cell, roles down, seven days across, today tinted.

FORM: a line for every position, structure 2 of 7 in the second hand, seed:9e691eadaaab670a, chosen by the user in chat with the shifts kept separate. Signature interaction: moving through the people in the menu lights up each one's week in the grid.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
