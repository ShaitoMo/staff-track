import Link from "next/link";
import { LinkPending } from "@/components/profile/link-pending";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getI18n } from "@/i18n/server";
import { formatMonth, formatMonthShort } from "@/lib/coverage-rows";
import type { MonthSummary } from "@/lib/profile-record";
import { cn } from "@/lib/utils";

/** On a phone only the month, late, no-shows and overdue fit; the rest is one press away. */
const WIDE = "hidden md:table-cell";

/** A line per month, newest first, each opening that month. A dash is a month with nothing to judge, so it never reads as a clean one. */
export async function PastMonths({ months, month, href }: { months: { month: string; summary: MonthSummary }[]; month: string; href: (month: string) => string }) {
    const { t, locale } = await getI18n();
    const columns: { label: string; value: (summary: MonthSummary) => number | string | null; wide?: boolean }[] = [
        { label: t.profile.shiftsWorked, value: ({ shifts, attendance }) => (shifts > 0 ? attendance.worked : null), wide: true },
        { label: t.profile.timesLate, value: ({ judged, attendance }) => (judged ? attendance.late : null) },
        { label: t.profile.leftEarly, value: ({ judged, attendance }) => (judged ? attendance.leftEarly : null), wide: true },
        { label: t.profile.noShows, value: ({ judged, attendance }) => (judged ? attendance.noShows : null) },
        { label: t.profile.notSettled, value: ({ shifts, attendance }) => (shifts > 0 ? attendance.missingPunch + attendance.notImported : null), wide: true },
        { label: t.profile.tasksOnTime, value: ({ work }) => (work.due > 0 ? `${work.onTime}/${work.due}` : null), wide: true },
        { label: t.profile.tasksOverdue, value: ({ work }) => (work.due + work.overdue > 0 ? work.overdue : null) },
    ];

    return (
        <div className="border-t border-border">
            <Table>
                <TableCaption className="sr-only">{t.profile.pastMonths}</TableCaption>
                <TableHeader>
                    <TableRow>
                        <TableHead scope="col" className="ps-4">{t.profile.month}</TableHead>
                        {columns.map(({ label, wide }) => (
                            <TableHead key={label} scope="col" className={cn("text-end whitespace-normal last:pe-4", wide && WIDE)}>{label}</TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {months.toReversed().map((entry) => (
                        <TableRow key={entry.month} className={cn(entry.month === month && "bg-muted")}>
                            <TableCell className="ps-4">
                                <Link
                                    href={href(entry.month)}
                                    scroll={false}
                                    aria-current={entry.month === month ? "page" : undefined}
                                    aria-label={formatMonth(entry.month, locale)}
                                    className="inline-flex items-center text-primary underline-offset-4 hover:underline [@media(pointer:coarse)]:min-h-11"
                                >
                                    <LinkPending>
                                        <span className="md:hidden">{formatMonthShort(entry.month, locale)}</span>
                                        <span className="hidden md:inline">{formatMonth(entry.month, locale)}</span>
                                    </LinkPending>
                                </Link>
                            </TableCell>
                            {columns.map(({ label, value, wide }) => {
                                const shown = value(entry.summary);
                                return (
                                    <TableCell key={label} className={cn("text-end tabular-nums last:pe-4", wide && WIDE, !shown && "text-muted-foreground")}>
                                        {shown === null ? "—" : <bdi dir="ltr">{shown}</bdi>}
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
