import { words } from "./words";

export const common = {
    appName: "StaffTrack",
    appDescription: "Scheduling, tasks, attendance, and coverage for StaffTrack's branches.",
    somethingWentWrong: "Something went wrong.",
    loading: "Loading",
    /** Beside the spinner while a page waits for the server. */
    pageLoading: words.loading,
    close: "Close",
    cancel: "Cancel",
    save: "Save",
    edit: "Edit",
    delete: "Delete",
    today: "Today",
    tomorrow: "Tomorrow",
    allBranches: "All branches",
    noBranch: "No branch",
    languageName: "English",
    /** The two labels of a text entered in both languages: "Title (English)". */
    inEnglish: (label: string) => `${label} (English)`,
    inArabic: (label: string) => `${label} (Arabic)`,
    /** Between the items of a run-on list: "Morning, Evening". */
    listSeparator: ", ",
    /** A photo whose file is gone or that the viewer may no longer see. `title` is also the fallback tile's label; `description` is for the new-tab page only. */
    photoUnavailable: {
        title: "Photo unavailable",
        description: "This photo was removed, or you no longer have access to it. Close this tab to go back.",
    },
    /** The link out of an error or not-found page; "/" is the dashboard or the staff home. */
    backToStart: "Go to the start page",
    notFound: {
        title: "Page not found",
        description: "This page doesn't exist, or the link is out of date.",
    },
    /** A page that crashed. */
    pageError: {
        title: "Something went wrong",
        description: "This page couldn't be shown. Try again, or go to the start page.",
        retry: "Try again",
    },
    /** The session couldn't be renewed because the server is down for a moment; logging in again isn't needed. */
    sessionUnavailable: {
        title: "Can't reach the server",
        description: "You're still signed in, but the server isn't answering right now. Try again in a moment.",
    },
    /** The Previous / Next pager under a long list. */
    pagination: {
        label: "Pages",
        previous: "Previous",
        next: "Next",
        pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
        pastTheEnd: "This page is past the end of the list.",
        backToFirst: "Back to page 1",
    },
    /** Asked before a form with unsaved changes is closed or left. */
    discardChanges: {
        title: "Discard your changes?",
        description: "What you entered here hasn't been saved and will be lost.",
        keepEditing: "Keep editing",
        discard: "Discard",
    },
};
