"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { DayHeading } from "@/components/schedule/day-heading";
import { PeriodHours } from "@/components/schedule/period-hours";
import { Candidate, OpenSeat, SeatMenu } from "@/components/schedule/seat-menu";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { useLocale, useT } from "@/i18n/client";
import { isolate } from "@/i18n/locales";
import { fillSlot, groupByDay, isChanged, openCandidates, openSlots, ProposalRow, sameSlot, ShortReason, shortReason, swapCandidates } from "@/lib/auto-fill-rows";
import { formatDay, weekDates } from "@/lib/coverage-rows";
import { NEEDS_DOT } from "@/lib/schedule-grid";
import { CHOSEN } from "@/lib/selection";
import { cn } from "@/lib/utils";
import { Role } from "@/types/role";
import { MAX_SHIFTS_PER_WEEK, ProposalEmployee, ScheduleProposal, UnfilledSlot } from "@/types/schedule-builder";
import { ShiftPeriodView } from "@/types/shift-period";

/** Tailwind's `lg`: from here up the week fits the dialog as a table; below it, day after day. */
const WIDE_QUERY = "(min-width: 64rem)";

function subscribeToWidth(onChange: () => void): () => void {
    const query = window.matchMedia(WIDE_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

type Slot = Omit<UnfilledSlot, "missing">;

function reasonText(t: Dictionary, reason: ShortReason | null, role: string): string {
    switch (reason) {
        case null:
            return t.schedule.shortCanFill;
        case "noRole":
        case "busy":
            return t.schedule.shortBecause[reason](role);
        default:
            return t.schedule.shortBecause[reason];
    }
}

/**
 * The suggestion before it is saved, drawn like the schedule it will become: the periods and their
 * roles down, the days across, a box for each person and a dashed one where a place is still short.
 * Selecting a box swaps, removes or adds someone. Why places are short comes first, and how many
 * shifts each person ends up with comes last. Scrolls on its own inside the dialog.
 */
export function ProposalReview({
    branchId,
    weekStart,
    proposal,
    rows,
    setRows,
    periods,
    roles,
    disabled,
    onTryLimit,
}: {
    branchId: number;
    weekStart: string;
    proposal: ScheduleProposal;
    rows: ProposalRow[];
    setRows: (rows: ProposalRow[]) => void;
    /** in the schedule's order */
    periods: ShiftPeriodView[];
    roles: Role[];
    disabled: boolean;
    onTryLimit: (max: number) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const wide = useSyncExternalStore(subscribeToWidth, () => window.matchMedia(WIDE_QUERY).matches, () => false);
    const [menu, setMenu] = useState<{ seat: OpenSeat; slot: Slot; row: ProposalRow | null } | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    /** Whose boxes are lit: the person picked in the totals, or while the menu is open, the one it points at. */
    const [picked, setPicked] = useState<number | null>(null);
    const [pointed, setPointed] = useState<number | null>(null);
    const traced = menuOpen ? pointed : picked;

    const open = openSlots(proposal, rows);
    const days = groupByDay(rows, open, periods);
    // days before the first one with anything to fill are over or covered, so they'd only be blank columns
    const dates = weekDates(weekStart).filter((date) => date >= (days[0]?.date ?? weekStart));

    const roleName = (roleId: number) => roles.find((role) => role.roleId === roleId)?.name ?? "";
    const nameOf = (userId: number) => proposal.employees.find((employee) => employee.userId === userId)?.name ?? "";
    const totalOf = (employee: ProposalEmployee) => employee.existingShifts + rows.filter((row) => row.userId === employee.userId).length;
    const whereOf = (slot: Slot) =>
        [isolate(roleName(slot.roleId)), isolate(periods.find((period) => period.periodId === slot.periodId)?.name ?? ""), formatDay(slot.shiftDate, locale)]
            .join(t.common.listSeparator);
    /** The roles with a place in these slots, by name like the schedule behind. */
    const rolesIn = (slots: Slot[]) => roles.filter((role) => slots.some((slot) => slot.roleId === role.roleId)).toSorted((a, b) => a.name.localeCompare(b.name));

    function openMenu(anchor: HTMLElement, slot: Slot, row: ProposalRow | null) {
        const people = row === null
            ? openCandidates(proposal, rows, slot)
            : swapCandidates(proposal, rows, row).filter((employee) => employee.userId !== row.userId);
        const current = row === null ? undefined : proposal.employees.find((employee) => employee.userId === row.userId);

        setMenu({
            slot,
            row,
            seat: {
                anchor,
                where: whereOf(slot),
                roleName: roleName(slot.roleId),
                person: row === null
                    ? null
                    : { shiftId: row.id, userId: row.userId, roleId: row.roleId, name: nameOf(row.userId), registerId: null, registerName: null },
                personNote: current === undefined ? "" : t.schedule.totalAnywhere(totalOf(current)),
                candidates: people
                    .map((employee): Candidate => ({ userId: employee.userId, name: employee.name, shifts: totalOf(employee), sameDay: [] }))
                    .toSorted((a, b) => a.shifts - b.shifts || a.name.localeCompare(b.name)),
                emptyNote: row === null ? reasonText(t, shortReason(proposal, rows, { ...slot, missing: 1 }), roleName(slot.roleId)) : undefined,
                registers: [],
                nextRegister: null,
            },
        });
        setPointed(row?.userId ?? null);
        setMenuOpen(true);
    }

    function edit(next: ProposalRow[]) {
        setRows(next);
        setMenuOpen(false);
    }

    /** One slot's people, then its open places. Keyed by position, so the box just used keeps the focus as it empties or fills. */
    function boxes(slot: Slot) {
        const people = rows.filter((row) => sameSlot(row, slot));
        const missing = open.find((other) => sameSlot(other, slot))?.missing ?? 0;
        const canFill = missing > 0 && openCandidates(proposal, rows, slot).length > 0;
        const where = whereOf(slot);

        return [...people, ...(missing > 0 ? [null] : [])].map((row, index) => {
            const changed = row !== null && isChanged(proposal, row);
            return (
                <button
                    key={index}
                    type="button"
                    aria-haspopup="menu"
                    aria-label={row === null ? `${t.schedule.shortHere(missing)} (${where})` : t.schedule.proposalSeat(nameOf(row.userId), where, changed)}
                    disabled={disabled}
                    onClick={(event) => openMenu(event.currentTarget, slot, row)}
                    className={cn(
                        "flex min-h-8 w-full min-w-0 items-center gap-1 rounded-md border bg-card px-1.5 py-1 text-start text-sm leading-tight transition-colors duration-150 hover:bg-muted disabled:opacity-60 [@media(pointer:coarse)]:min-h-11",
                        row === null && "border-dashed border-destructive font-medium",
                        row !== null && (changed ? "border-foreground/50" : "border-border"),
                        row !== null && row.userId === traced && CHOSEN,
                    )}
                >
                    {row === null ? (
                        <>
                            {canFill ? <PlusIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
                            {t.schedule.shortHere(missing)}
                        </>
                    ) : <bdi className="min-w-0 wrap-break-word">{nameOf(row.userId)}</bdi>}
                </button>
            );
        });
    }

    return (
        <div className="-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto border-t border-border px-4 pt-3 pb-1">
            <ShortReasons
                branchId={branchId}
                proposal={proposal}
                rows={rows}
                open={open}
                roleName={roleName}
                disabled={disabled}
                onTryLimit={onTryLimit}
            />
            {wide ? (
                <div className="shrink-0 overflow-clip rounded-lg border border-border bg-card">
                    <table className="w-full table-fixed text-sm">
                        <caption className="sr-only">{t.schedule.proposalCaption}</caption>
                        <colgroup>
                            <col className="w-28" />
                            {dates.map((date) => <col key={date} />)}
                        </colgroup>
                        {/* the days stay put while the roles scroll; a collapsed table's borders don't, so the rule is drawn inside. -top-3 cancels the padding above */}
                        <thead className="sticky -top-3 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
                            <tr>
                                <td />
                                {dates.map((date) => (
                                    <th key={date} scope="col" className="px-2 py-2 text-start leading-tight font-medium">
                                        <DayHeading date={date} locale={locale} />
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        {periods.map((period) => {
                            const slots = [...rows, ...open].filter((slot) => slot.periodId === period.periodId);
                            if (slots.length === 0) return null;
                            return (
                                <tbody key={period.periodId} className="border-b border-border last:border-b-0">
                                    <tr>
                                        <th scope="rowgroup" colSpan={dates.length + 1} className="bg-muted px-3 py-1.5 text-start font-semibold">
                                            <span className="flex items-baseline gap-2"><bdi>{period.name}</bdi><PeriodHours period={period} /></span>
                                        </th>
                                    </tr>
                                    {rolesIn(slots).map(({ roleId, name }) => (
                                        <tr key={roleId} className="border-t border-border">
                                            <th scope="row" className="py-1 ps-3 pe-1 text-start align-top leading-tight font-medium">
                                                <span className="flex min-h-8 items-center"><bdi className="min-w-0 wrap-break-word capitalize">{name}</bdi></span>
                                            </th>
                                            {dates.map((shiftDate) => (
                                                <td key={shiftDate} className="p-1 align-top">
                                                    <div className="flex flex-col gap-1">{boxes({ shiftDate, periodId: period.periodId, roleId })}</div>
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            );
                        })}
                    </table>
                </div>
            ) : (
                days.map((day) => (
                    <section key={day.date} className="flex shrink-0 flex-col gap-2">
                        <h3 className="text-base font-semibold">{formatDay(day.date, locale)}</h3>
                        <div className="grid items-start gap-2 sm:grid-cols-2">
                            {day.periods.map(({ period, rows: periodRows, unfilled }) => (
                                <section key={period.periodId} className="overflow-hidden rounded-lg border border-border bg-card">
                                    <h4 className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2 text-sm font-semibold">
                                        <bdi>{period.name}</bdi>
                                        <PeriodHours period={period} />
                                    </h4>
                                    <ul className="divide-y divide-border">
                                        {rolesIn([...periodRows, ...unfilled]).map(({ roleId, name }) => (
                                            <li key={roleId} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-1.5 py-1 ps-3 pe-1.5">
                                                <span className="flex min-h-8 items-center self-start text-sm leading-tight text-muted-foreground [@media(pointer:coarse)]:min-h-11">
                                                    <bdi className="min-w-0 wrap-break-word capitalize">{name}</bdi>
                                                </span>
                                                <div className="flex min-w-0 flex-col gap-1">{boxes({ shiftDate: day.date, periodId: period.periodId, roleId })}</div>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    </section>
                ))
            )}
            {rows.length > 0 ? (
                <section aria-labelledby="proposal-totals" className="flex shrink-0 flex-col gap-2">
                    <div>
                        <h3 id="proposal-totals" className="text-sm font-semibold">{t.schedule.weekTotals}</h3>
                        <p className="text-xs text-muted-foreground">{t.schedule.weekTotalsHint}</p>
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                        {proposal.employees
                            .filter((employee) => rows.some((row) => row.userId === employee.userId))
                            .map((employee) => ({ ...employee, total: totalOf(employee) }))
                            .toSorted((a, b) => b.total - a.total || a.name.localeCompare(b.name))
                            .map(({ userId, name, total }) => (
                                <li key={userId}>
                                    <button
                                        type="button"
                                        aria-pressed={picked === userId}
                                        aria-label={t.schedule.weekTotal(name, total)}
                                        onClick={() => setPicked(picked === userId ? null : userId)}
                                        className={cn(
                                            "flex min-h-8 items-center gap-2 rounded-md border px-2 text-sm transition-colors duration-150 [@media(pointer:coarse)]:min-h-11",
                                            picked === userId ? CHOSEN : "border-border bg-card hover:bg-muted",
                                        )}
                                    >
                                        <bdi>{name}</bdi>
                                        <span className="font-mono tabular-nums">{total}</span>
                                    </button>
                                </li>
                            ))}
                    </ul>
                </section>
            ) : null}
            <SeatMenu
                seat={menu?.seat ?? null}
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                onTrace={setPointed}
                onAdd={(userId) => {
                    if (menu !== null) edit(fillSlot(proposal, rows, menu.slot, userId));
                }}
                onReplace={(userId) => edit(rows.map((row) => (row.id === menu?.row?.id ? { ...row, userId } : row)))}
                onRemove={() => edit(rows.filter((row) => row.id !== menu?.row?.id))}
                // a suggestion holds no registers, so the menu never offers a move
                onMove={() => undefined}
            />
        </div>
    );
}

/** Why places are short, one line per cause with the roles it holds back, and the way out beside it. */
function ShortReasons({
    branchId,
    proposal,
    rows,
    open,
    roleName,
    disabled,
    onTryLimit,
}: {
    branchId: number;
    proposal: ScheduleProposal;
    rows: ProposalRow[];
    open: UnfilledSlot[];
    roleName: (roleId: number) => string;
    disabled: boolean;
    onTryLimit: (max: number) => void;
}) {
    const t = useT();
    if (open.length === 0) return null;

    const higherLimit = proposal.maxShiftsPerWeek < MAX_SHIFTS_PER_WEEK ? proposal.maxShiftsPerWeek + 1 : null;
    const causes = new Map<string, { reason: ShortReason | null; missing: Map<number, number> }>();
    for (const slot of open) {
        const reason = shortReason(proposal, rows, slot);
        const text = reasonText(t, reason, roleName(slot.roleId));
        const cause = causes.get(text) ?? { reason, missing: new Map<number, number>() };
        cause.missing.set(slot.roleId, (cause.missing.get(slot.roleId) ?? 0) + slot.missing);
        causes.set(text, cause);
    }

    return (
        <section aria-label={t.schedule.whyShort} className="shrink-0">
            <ul className="flex flex-col gap-1.5 text-sm">
                {[...causes].map(([text, { reason, missing }]) => (
                    <li key={text} className="flex items-baseline gap-2">
                        <span aria-hidden="true" className={cn(NEEDS_DOT, "-translate-y-0.5")} />
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            <span className="font-medium capitalize">
                                {[...missing].map(([roleId, count]) => `${isolate(roleName(roleId))} ${count}`).join(t.common.listSeparator)}
                            </span>
                            <span className="text-muted-foreground">{text}</span>
                            {(reason === "cap" || reason === "capOrRule") && higherLimit !== null ? (
                                <Button variant="link" className="h-auto p-0" disabled={disabled} onClick={() => onTryLimit(higherLimit)}>
                                    {t.schedule.tryLimit(higherLimit)}
                                </Button>
                            ) : null}
                            {reason === "rule" || reason === "capOrRule" ? (
                                <Link href={`/scheduling-rules?branch=${branchId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                                    {t.schedule.reviewRules}
                                </Link>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
