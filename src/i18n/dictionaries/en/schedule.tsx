import { isolate, plural } from "@/i18n/locales";
import { words } from "./words";

export const schedule = {
    title: words.schedule,
    titleFor: (branch: string) => `Schedule for ${isolate(branch)}`,
    loading: words.loading,
    noAccess: "You don't have access to the schedule.",
    noBranches: words.noBranches,
    noBranchesDescription: "The schedule is set per branch, and there are no branches to show.",
    print: "Print or save PDF",
    // section
    allCovered: "Every position this week is covered.",
    stillNeeded: (n: number) => `${plural("en", n, { one: "# person", other: "# people" })} still needed`,
    alsoPastShort: (n: number) => `${n} more ${n === 1 ? "was" : "were"} short on days already over.`,
    onlyPastShort: (n: number) => `${plural("en", n, { one: "# person was", other: "# people were" })} short on days already over.`,
    nothingScheduled: (range: string) => `Nobody is scheduled for ${range} yet. Copy the previous week, auto-fill it, or add people below.`,
    noBranchAccess: "You don't have access to this branch's schedule.",
    noPeriods: "No shift periods",
    noPeriodsDescription: (link: React.ReactNode) => (
        <>The schedule is filled per shift period, and none is active for this branch. Add or activate one on the {link}.</>
    ),
    periodsPage: "Periods page",
    weekOf: (range: string) => `Week of ${range}`,
    noRequirements: (link: React.ReactNode) => (
        <>No coverage requirements yet. Set how many people each role needs on {link} so the schedule shows who is still needed.</>
    ),
    rolesLink: words.roles,
    customHoursShifts: "Custom-hours shifts",
    customHoursNote: "Not on an active period, so not counted above",
    day: words.day,
    hours: words.hours,
    person: words.person,
    // the week's boxes and their menu
    rosterCaption: "Weekly schedule by shift period: who works each role, and the register each person is on",
    gridCaption: (period: string) => `${isolate(period)}: a row for each position, with who has it each day`,
    seatOf: (name: string, register: string | null, where: string, unsaved: boolean) =>
        `${isolate(name)}${register === null ? "" : `, ${isolate(register)}`} (${where})${unsaved ? ", not saved yet" : ""}`,
    stillShortHere: "still needed",
    wasShort: "was short",
    addLine: (role: string, period: string) => `Add a line for one more ${isolate(role)}, ${isolate(period)}`,
    freeThatDay: "Free that day",
    worksThatDay: "Already working that day",
    shiftCount: (n: number) => plural("en", n, { one: "# shift", other: "# shifts" }),
    shiftsThisWeek: (n: number) => `${plural("en", n, { one: "# shift", other: "# shifts" })} here this week`,
    goesOn: (register: string) => `Goes on ${isolate(register)}. You can change it after.`,
    replaceWith: "Replace with",
    takeOff: "Take off this shift",
    registerKey: "Register number",
    role: words.role,
    draftDirty: "Unsaved changes. Save or discard them to use the rest of the page.",
    noRegister: "No register",
    register: words.register,
    saveChanges: words.saveChanges,
    saveRefused: (reason: string) => `Nothing was saved: ${reason} Your changes are still here to fix, save again, or discard.`,
    add: "Add",
    notFilled: "Not filled",
    addTo: (where: string) => `Add a person to ${where}`,
    noneFree: (role: string) => `No ${isolate(role)} free`,
    dayGroup: words.day,
    dayButton: (day: string, isToday: boolean, needs: number) =>
        `${day}${isToday ? ", today" : ""}${needs > 0 ? `, ${plural("en", needs, { one: "# person", other: "# people" })} still needed` : ""}`,
    // copy week
    copyNothingNew: (skipped: number) => `Nothing new copied: all ${skipped} shifts are already booked here or their people left the branch.`,
    copied: (created: number, skipped: number) => {
        const copied = `Copied ${plural("en", created, { one: "# shift", other: "# shifts" })}`;
        return skipped > 0 ? `${copied}; skipped ${skipped} already booked or no longer at the branch.` : `${copied}.`;
    },
    copyPrevious: "Copy previous week",
    copyTitle: (source: string) => `Copy the week of ${source}?`,
    copyDescription:
        "Everyone scheduled that week gets the same shift seven days later. Shifts already in this week stay as they are; anyone who would be double-booked, or has left the branch, is skipped.",
    copyShifts: "Copy shifts",
    // auto-fill
    autoFill: "Auto-fill week",
    autoFillTitle: (week: string) => `Auto-fill the week of ${week}`,
    autoFillDescription: "Suggests people for this week's open coverage. Nothing is saved until you approve.",
    suggest: "Suggest shifts",
    autoFillNothingOpen: "Nothing to fill: every slot this week is covered.",
    autoFillNobody: (short: number) =>
        `No one could be placed, so ${plural("en", short, { one: "# person is", other: "# people are" })} still short. The reasons are below.`,
    proposalSummary: (n: number, short: number) =>
        `${plural("en", n, { one: "# shift", other: "# shifts" })} suggested${short > 0 ? `, ${plural("en", short, { one: "# person", other: "# people" })} still short` : ""}. Swap or remove any before approving.`,
    shortBecause: {
        noRole: (role: string) => `no one here works as ${isolate(role)}`,
        busy: (role: string) => `every ${isolate(role)} already works that day`,
        cap: "everyone free that day is at the weekly limit",
        rule: "scheduling rules keep everyone free that day out",
        capOrRule: "everyone free that day is at the weekly limit or kept out by a rule",
    },
    tryLimit: (n: number) => `Try a limit of ${n}`,
    reviewRules: "Review scheduling rules",
    startOver: "Start over",
    discardChanges: (n: number) => `Discard ${plural("en", n, { one: "# change", other: "# changes" })} to this suggestion?`,
    keepEditing: "Keep editing",
    discard: "Discard",
    proposalTitle: (week: string) => `Suggested shifts for ${week}`,
    shortHere: (n: number) => `${n} short`,
    shortCanFill: "someone is free, pick them in the week below",
    whyShort: "Why these are short",
    proposalCaption: "Suggested shifts by period and role, with the places still short",
    proposalSeat: (name: string, where: string, changed: boolean) => `${isolate(name)} (${where})${changed ? ", changed by you" : ""}`,
    weekTotals: "Shifts per person this week",
    weekTotalsHint: "With this suggestion, at every branch. Pick a name to see their days.",
    weekTotal: (name: string, n: number) => `${isolate(name)}, ${plural("en", n, { one: "# shift", other: "# shifts" })}`,
    totalAnywhere: (n: number) => `${plural("en", n, { one: "# shift", other: "# shifts" })} this week with this suggestion`,
    approveShifts: (n: number) => `Approve ${plural("en", n, { one: "# shift", other: "# shifts" })}`,
    autoFilled: (created: number, skipped: number) => {
        const added = `Added ${plural("en", created, { one: "# shift", other: "# shifts" })}`;
        return skipped > 0 ? `${added}; skipped ${plural("en", skipped, { one: "# shift", other: "# shifts" })} already booked, already filled or no longer valid.` : `${added}.`;
    },
    autoFillFailed: "Couldn't auto-fill the week. Try again.",
    // staff view
    notOnSchedule: "You're not on the schedule this week.",
    noShift: "No shift",
    staffDayButton: (day: string, isToday: boolean, working: boolean) => `${day}${isToday ? ", today" : ""}${working ? ", you work" : ""}`,
    customHours: words.customHours,
    noOneScheduled: "No one scheduled.",
    otherHours: words.otherHours,
    you: "You",
    noBranchYet: words.noBranchYet,
    noBranchYetDescription: "You'll see the schedule once a manager adds you to a branch.",
    shiftsMissingConsequence: words.shiftsMissingConsequence,
    yourShifts: words.yourShifts,
    whosWorking: (branch: string) => `Who's working at ${isolate(branch)}`,
};

export const coverage = {
    noBranchAccess: "You don't have access to this branch's coverage.",
    nothingToSet: "Nothing to set requirements for yet",
    nothingToSetDescription: "Coverage needs at least one role and one shift period for this branch.",
    perPeriod: "People required per period",
    blankHint: "Blank means not set yet. Enter 0 if the role isn't needed in that period.",
    wholeNumber: (max: number) => `Enter a whole number from 0 to ${max}.`,
    gridCaption: "People required for each role in each shift period",
    role: words.role,
    cellLabel: (role: string, period: string) => `${isolate(role)}, ${isolate(period)}: people required`,
};
