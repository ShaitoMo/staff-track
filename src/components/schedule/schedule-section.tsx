import Link from "next/link";
import { AlertCircleIcon } from "lucide-react";
import { AutoFillButton, AutoFillNotice } from "@/components/schedule/auto-fill-button";
import { CopyWeekButton } from "@/components/schedule/copy-week-button";
import { PrintButton } from "@/components/schedule/print-button";
import { ScheduleEditor } from "@/components/schedule/schedule-editor";
import { PrintedWeek } from "@/components/schedule/printed-week";
import { WeekNav } from "@/components/layout/week-nav";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { getI18n } from "@/i18n/server";
import { ApiError } from "@/lib/api-client";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { addDays, formatDay, formatWeekRange, mondayOf, sortPeriods, weekDates } from "@/lib/coverage-rows";
import { todayDateString } from "@/lib/instance-rows";
import { buildRoleRows, indexWeek, OtherShift, summarizeWeek, toOtherShifts } from "@/lib/schedule-grid";
import { CoverageRequirementView } from "@/types/coverage-requirement";
import { Register } from "@/types/register";
import { Role } from "@/types/role";
import { ShiftView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";
import { SafeUser } from "@/types/user";

/**
 * One branch's week. Five reads, all fired together, each a single query on the server — nothing
 * here fetches per row, per day or per person.
 */
export async function ScheduleSection({
    branchId,
    weekStart,
    roles,
    showWeekNav = true,
    openSlot,
}: {
    branchId: number;
    weekStart: string;
    roles: Role[];
    /** False when the page shows one week nav over several stacked branches. */
    showWeekNav?: boolean;
    /** The 'date:period:role' the grid opens on: the dashboard's "Fill shift". One the week doesn't have is ignored. */
    openSlot?: string;
}) {
    const { t, locale } = await getI18n();
    const weekEnd = addDays(weekStart, 6);

    let periods: ShiftPeriodView[];
    let requirements: CoverageRequirementView[];
    let registers: Register[];
    let users: SafeUser[];
    let shifts: ShiftView[];

    try {
        [periods, requirements, registers, users, shifts] = await Promise.all([
            fetchLocalized<ShiftPeriodView>(`/api/periods?branchId=${branchId}`),
            fetchApi<CoverageRequirementView[]>(`/api/coverage-requirements?branchId=${branchId}`),
            fetchApi<Register[]>(`/api/branches/${branchId}/registers`),
            fetchApi<SafeUser[]>(`/api/users?branch_id=${branchId}`),
            fetchApi<ShiftView[]>(`/api/shifts?branch_id=${branchId}&from=${weekStart}&to=${weekEnd}`),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return (
                <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{t.schedule.noBranchAccess}</AlertDescription>
                </Alert>
            );
        }
        throw error;
    }

    const sortedPeriods = sortPeriods(periods);
    // One pass over the week, shared by every builder below.
    const week = indexWeek(shifts, users, registers);
    // the printed week's; the grid works its own out from the draft
    const roleRows = buildRoleRows(shifts, week, roles, sortedPeriods, requirements, weekStart);
    const otherShifts = toOtherShifts(shifts, week, sortedPeriods);
    const today = todayDateString();
    const { stillNeeded } = summarizeWeek(roleRows, today);
    const requirementsNote = requirements.length === 0 ? (
        <p className="text-sm text-muted-foreground print:hidden">
            {t.schedule.noRequirements(
                <Link href={`/roles?branch=${branchId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {t.schedule.rolesLink}
                </Link>,
            )}
        </p>
    ) : null;
    const toolbar = (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 print:hidden">
            {showWeekNav ? (
                <WeekNav
                    basePath="/schedule"
                    weekStart={weekStart}
                    thisWeek={mondayOf(today)}
                    query={{ branch: String(branchId) }}
                />
            ) : null}
            {/* outside the button, which goes when the week is over */}
            <AutoFillNotice key={weekStart} branchId={branchId} weekStart={weekStart} />
            <div className="flex flex-wrap items-center gap-1.5 sm:ms-auto sm:gap-2">
                <CopyWeekButton branchId={branchId} weekStart={weekStart} />
                {showWeekNav ? <PrintButton /> : null}
                {/* auto-fill only fills days not yet over, so a past week doesn't offer it */}
                {weekEnd >= today ? (
                    <AutoFillButton
                        key={weekStart}
                        branchId={branchId}
                        weekStart={weekStart}
                        periods={sortedPeriods}
                        roles={roles}
                        primary={showWeekNav && stillNeeded > 0}
                    />
                ) : null}
            </div>
        </div>
    );

    // with every period off there's no grid, but the week's shifts (now custom hours) and copy week still apply
    if (sortedPeriods.length === 0) {
        return (
            <div className="flex flex-col gap-4">
                {toolbar}
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>{t.schedule.noPeriods}</EmptyTitle>
                        <EmptyDescription>
                            {t.schedule.noPeriodsDescription(
                                <Link href="/periods" className="text-primary underline-offset-4 hover:underline">
                                    {t.schedule.periodsPage}
                                </Link>,
                            )}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
                <OtherShiftsTable shifts={otherShifts} t={t} locale={locale} />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            {toolbar}
            {/* paper carries no week nav, so it says which week it is */}
            <p className="hidden text-sm font-medium print:-mt-2 print:block">{t.schedule.weekOf(formatWeekRange(weekStart, locale))}</p>
            <ScheduleEditor
                branchId={branchId}
                weekStart={weekStart}
                today={today}
                periods={sortedPeriods}
                roles={roles}
                requirements={requirements}
                registers={registers}
                users={users}
                shifts={shifts}
                openSlot={openSlot}
            >
                {shifts.length === 0 ? <p className="text-sm text-muted-foreground">{t.schedule.nothingScheduled(formatWeekRange(weekStart, locale))}</p> : null}
                {requirementsNote}
            </ScheduleEditor>
            <PrintedWeek dates={weekDates(weekStart)} roleRows={roleRows} periods={sortedPeriods} />
            <OtherShiftsTable shifts={otherShifts} t={t} locale={locale} />
        </div>
    );
}

function OtherShiftsTable({ shifts, t, locale }: { shifts: OtherShift[]; t: Dictionary; locale: Locale }) {
    if (shifts.length === 0) return null;

    return (
        <section aria-labelledby="custom-hours" className="flex flex-col gap-2 pt-2">
            <h3 id="custom-hours" className="text-sm font-medium">
                {t.schedule.customHoursShifts}
                <span className="ms-2 text-xs font-normal text-muted-foreground">{t.schedule.customHoursNote}</span>
            </h3>
            <div className="overflow-x-auto rounded-lg border border-border bg-card sm:max-w-xl">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead scope="col">{t.schedule.day}</TableHead>
                            <TableHead scope="col">{t.schedule.hours}</TableHead>
                            <TableHead scope="col">{t.schedule.person}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {shifts.map((shift) => (
                            <TableRow key={shift.shiftId}>
                                <TableCell>{formatDay(shift.date, locale)}</TableCell>
                                <TableCell className="font-mono tabular-nums">
                                    <bdi dir="ltr">{shift.startTime}–{shift.endTime}</bdi>
                                </TableCell>
                                <TableCell><bdi>{shift.name}</bdi></TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </section>
    );
}
