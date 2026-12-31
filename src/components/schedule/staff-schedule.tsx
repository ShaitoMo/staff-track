import { BranchFilter } from "@/components/layout/branch-filter";
import { BranchesFailedAlert, settledOrThrow } from "@/components/layout/branches-failed-alert";
import { TodayMark } from "@/components/layout/today-mark";
import { WeekNav } from "@/components/layout/week-nav";
import { DayRoster } from "@/components/schedule/day-roster";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { getI18n } from "@/i18n/server";
import { fetchSchedule } from "@/lib/api-server";
import { formatDay, mondayOf, weekDates } from "@/lib/coverage-rows";
import { todayDateString } from "@/lib/instance-rows";
import { branchRoster, MyShift, myShifts } from "@/lib/staff-schedule";
import { cn } from "@/lib/utils";

/** The viewer's week, a row per day, so the days without a shift are as plain as the ones with. */
function MyWeek({ dates, shifts, today, showBranch, complete, t, locale }: {
    dates: string[];
    shifts: MyShift[];
    today: string;
    showBranch: boolean;
    /** False when a branch failed to load: an empty day may not be empty, so it is left out. */
    complete: boolean;
    t: Dictionary;
    locale: Locale;
}) {
    if (shifts.length === 0) {
        return <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">{t.schedule.notOnSchedule}</p>;
    }

    return (
        <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {dates.map((date) => {
                const mine = shifts.filter((shift) => shift.date === date);
                if (mine.length === 0 && !complete) return null;
                return (
                    <li
                        key={date}
                        aria-current={date === today ? "date" : undefined}
                        className={cn("flex gap-4 px-4 py-3", date === today && "bg-muted", date < today && "text-muted-foreground")}
                    >
                        <div className="flex w-24 shrink-0 flex-col items-start gap-1 text-sm font-medium">
                            {formatDay(date, locale)}
                            {date === today ? <TodayMark /> : null}
                        </div>
                        {mine.length === 0 ? <p className="text-sm text-muted-foreground">{t.schedule.noShift}</p> : (
                            <ul className="flex min-w-0 flex-1 flex-col gap-3">
                                {mine.map((shift) => {
                                    const details = [shift.registerName, showBranch ? shift.branchName : null].filter((detail) => detail !== null);
                                    return (
                                        <li key={shift.shiftId} className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium">{shift.periodName === null ? t.schedule.customHours : <bdi>{shift.periodName}</bdi>}</p>
                                                {details.length > 0 ? <p className="text-xs text-muted-foreground"><bdi>{details.join(" · ")}</bdi></p> : null}
                                            </div>
                                            <bdi dir="ltr" className="shrink-0 font-mono text-sm tabular-nums">{shift.startTime}–{shift.endTime}</bdi>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}

/**
 * The read-only schedule a staff member sees: their own week first, then who works each day at
 * one of their branches. One read per branch they belong to (in practice one or two), all together.
 */
export async function StaffSchedule({
    userId,
    branchIds,
    requestedBranchId,
    weekStart,
}: {
    userId: number;
    branchIds: number[];
    requestedBranchId?: number;
    weekStart: string;
}) {
    const { t, locale } = await getI18n();

    if (branchIds.length === 0) {
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyTitle>{t.schedule.noBranchYet}</EmptyTitle>
                    <EmptyDescription>{t.schedule.noBranchYetDescription}</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    // Settled, not all-or-nothing: one branch failing to load shouldn't hide the others, or the
    // viewer's own shifts there. Only when every branch fails does the error boundary take over.
    const results = await Promise.allSettled(
        branchIds.map((branchId) => fetchSchedule(branchId, weekStart)),
    );
    const { values: schedules, failed } = settledOrThrow(results);

    const active = schedules.find((schedule) => schedule.branch_id === requestedBranchId) ?? schedules[0];
    const today = todayDateString();
    const dates = weekDates(weekStart);
    const branchQuery: Record<string, string> = schedules.length > 1 ? { branch: String(active.branch_id) } : {};

    return (
        <div className="flex flex-col gap-6">
            <WeekNav basePath="/schedule" weekStart={weekStart} thisWeek={mondayOf(today)} query={branchQuery} />
            <BranchesFailedAlert failed={failed} consequence={t.schedule.shiftsMissingConsequence} />

            {/* side by side once there is room; on a phone the viewer's own week comes first */}
            <div className="grid items-start gap-8 lg:grid-cols-[24rem_minmax(0,1fr)]">
                <section aria-labelledby="my-shifts" className="flex flex-col gap-3">
                    <h2 id="my-shifts" className="text-base font-medium">{t.schedule.yourShifts}</h2>
                    <MyWeek dates={dates} shifts={myShifts(schedules, userId)} today={today} showBranch={schedules.length > 1} complete={failed === 0} t={t} locale={locale} />
                </section>

                <section aria-labelledby="branch-roster" className="flex flex-col gap-3">
                    <h2 id="branch-roster" className="text-base font-medium">{t.schedule.whosWorking(active.branch_name)}</h2>
                    {schedules.length > 1 ? (
                        <BranchFilter
                            basePath="/schedule"
                            branches={schedules.map((schedule) => ({ branchId: schedule.branch_id, name: schedule.branch_name }))}
                            activeBranchId={active.branch_id}
                            extraQuery={{ week: weekStart }}
                            showAll={false}
                        />
                    ) : null}
                    <DayRoster key={`${active.branch_id}-${weekStart}`} days={branchRoster(active, dates, locale)} today={today} userId={userId} />
                </section>
            </div>
        </div>
    );
}
