import { isolate, plural } from "@/i18n/locales";
import { common } from "./common";
import { words } from "./words";

export const layout = {
    skipToContent: "Skip to content",
    opensInNewTab: "(opens in a new tab)",
    sections: "Sections",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    account: (who: string) => `Account: ${isolate(who)}`,
    logOut: "Log out",
    back: "Back",
    branch: words.branch,
    branchTrigger: (name: string) => `Branch: ${isolate(name)}. Change branch`,
    onlyThisBranch: "Only this branch",
    previousDay: "Previous day",
    nextDay: "Next day",
    backToToday: "Back to today",
    previousWeek: "Previous week",
    nextWeek: "Next week",
    thisWeek: "This week",
    backToThisWeek: "Back to this week",
    offline: "You're offline. Nothing can be saved until you're back online.",
    sessionEnded: {
        title: "Your session ended",
        description: "Sign in again and you'll come back to this page. Anything not saved yet is lost.",
        signIn: "Sign in again",
        notNow: "Not now",
    },
    branchesFailed: (failed: number, consequence: string) =>
        plural("en", failed, {
            one: `One of your branches couldn't be loaded, so ${consequence}. Reload the page to try again.`,
            other: `# of your branches couldn't be loaded, so ${consequence}. Reload the page to try again.`,
        }),
};

export const nav = {
    groupToday: common.today,
    groupRun: "Run",
    groupSetup: "Setup",
    dashboard: "Dashboard",
    schedule: words.schedule,
    attendance: words.attendance,
    tasks: words.tasks,
    shelfGuide: words.shelfGuide,
    users: words.users,
    branches: words.branches,
    registers: words.registers,
    periods: words.periods,
    roles: words.rolesAndCoverage,
    coverage: words.coverage,
    schedulingRules: "Scheduling rules",
    sectionTypes: words.sectionTypes,
    audit: words.audit,
    home: "Home",
    myTasks: "My tasks",
    guide: "Guide",
    cooperativeAdmin: "Cooperative admin",
};
