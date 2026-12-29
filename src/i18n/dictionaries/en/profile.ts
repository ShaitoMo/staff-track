import { isolate, plural } from "@/i18n/locales";
import { words } from "./words";

const shifts = (n: number) => plural("en", n, { one: "# shift", other: "# shifts" });

/** One person's page: their details, then a month of attendance and tasks. */
export const profile = {
    title: "Profile",
    noAccess: "You don't have access to this person's profile.",
    openFor: (name: string) => `${isolate(name)}: open profile`,
    phone: words.phone,
    roles: words.roles,
    branches: words.branches,
    // month bar
    previousMonth: "Previous month",
    nextMonth: "Next month",
    thisMonth: "This month",
    backToThisMonth: "Back to this month",
    showLabel: "What to show",
    everything: "Everything",
    problemsOnly: "Problems only",
    // figures
    figures: "Summary",
    shiftsWorked: "Shifts worked",
    timesLate: "Times late",
    leftEarly: "Left early",
    noShows: "No-shows",
    tasksOnTime: "Tasks on time",
    tasksOverdue: "Tasks overdue",
    inTotal: (time: string) => `${time} in total`,
    outOf: (due: number, declined: number) => `of ${due} due${declined > 0 ? ` · ${declined} declined` : ""}`,
    overdueHint: "missed, open or done late",
    // not settled yet
    waitingForData: (n: number) => `${shifts(n)} can't be judged until the clock data is imported.`,
    missingPunch: (n: number) => plural("en", n, { one: "# shift is missing a punch.", other: "# shifts are missing a punch." }),
    notNoShows: "None of these count as no-shows.",
    openAttendance: "Open Attendance",
    fixPunch: "Fix in Attendance",
    // attendance
    attendance: words.attendance,
    graceNote: (minutes: number) => `Arriving late and leaving early only count past the ${minutes}-minute grace period.`,
    stillAhead: "Still ahead",
    aheadCaption: (name: string, month: string) => `${isolate(name)}'s shifts still ahead, ${month}`,
    shiftsCaption: (name: string, month: string) => `${isolate(name)}'s shifts, ${month}`,
    noShifts: "No shifts this month.",
    noShiftProblems: "No attendance problems this month.",
    // tasks
    tasks: words.tasks,
    tasksCaption: (name: string, month: string) => `${isolate(name)}'s tasks, ${month}`,
    roleTasksNote: "Tasks given to this person, plus role tasks they did. A role task nobody did isn't listed, since it wasn't one person's.",
    noTasks: "No tasks this month.",
    noTaskProblems: "No task problems this month.",
    task: words.task,
    due: words.due,
    result: "Result",
    photo: "Photo",
    selfReported: "Self-reported",
    outcome: {
        on_time: "Done on time",
        done_late: "Done late",
        missed: "Missed",
        still_overdue: "Still overdue",
        declined: "Declined",
        not_done_yet: "Not done yet",
    },
    doneLate: (days: number) => `Done ${plural("en", days, { one: "# day", other: "# days" })} late`,
    sentLate: (days: number) => `sent ${plural("en", days, { one: "# day", other: "# days" })} late`,
};
