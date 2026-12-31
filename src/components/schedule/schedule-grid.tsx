"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PlusIcon } from "lucide-react";
import { DayHeading } from "@/components/schedule/day-heading";
import { DayStrip } from "@/components/schedule/day-strip";
import { PeriodHours } from "@/components/schedule/period-hours";
import { Candidate, OpenSeat, SeatMenu } from "@/components/schedule/seat-menu";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLocale, useT } from "@/i18n/client";
import { isolate } from "@/i18n/locales";
import { formatDay } from "@/lib/coverage-rows";
import { canFill, OpenRegisterRow, RoleRow, SchedulePerson, slotKey, StaffMember } from "@/lib/schedule-grid";
import { NewShift } from "@/lib/schedule-draft";
import { layOutSeats, Seat, ShiftLines } from "@/lib/schedule-lines";
import { cn } from "@/lib/utils";
import { ShiftView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";

/** Tailwind's `xl`: from here up the whole week fits as a table; below it, one day at a time. */
const WIDE_QUERY = "(min-width: 80rem)";

function subscribeToWidth(onChange: () => void): () => void {
    const query = window.matchMedia(WIDE_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

/**
 * Which schedule layout to mount. The server can't know the screen, so it renders "both" and CSS
 * shows the right one (no flash on first paint); once hydrated, only the visible layout stays
 * mounted, so each refresh after an edit re-renders one set of boxes, not two.
 */
function useLayout(): "both" | "table" | "day" {
    return useSyncExternalStore(
        subscribeToWidth,
        () => (window.matchMedia(WIDE_QUERY).matches ? "table" : "day"),
        () => "both",
    );
}

/** What the grid's boxes do to the draft. `line` is the row the box is on. */
export interface GridEdits {
    add: (shift: NewShift, line: number) => void;
    replace: (shiftId: number, shift: NewShift, line: number) => void;
    remove: (shiftId: number) => void;
    move: (shiftId: number, registerId: number | null) => void;
}

/** 'Register 2' as '2': a box has room for the name and little else. A register without a number keeps its name. */
export function RegisterChip({ name }: { name: string }) {
    return (
        <span aria-hidden="true" className="max-w-16 shrink-0 truncate rounded-sm border border-current/25 px-1 text-xs leading-4 tabular-nums opacity-80">
            <bdi>{/\d+$/.exec(name)?.[0] ?? name}</bdi>
        </span>
    );
}

/** Out of sight until pointed at or reached by keyboard, so the week reads as names and gaps; always there on a screen without hover. */
const ON_POINT = "opacity-0 focus-visible:opacity-100 [@media(hover:none)]:opacity-100";

/** One position on one day: who has it, or room for someone. Always the same button, so focus stays put as it fills. */
function SeatBox({
    seat,
    slot,
    roleId,
    where,
    over,
    traced,
    unsaved,
    disabled,
    unstarted,
    spare,
    fullRegister = false,
    onOpen,
}: {
    seat: Seat;
    slot: string;
    roleId: number;
    where: string;
    /** The day has passed: an empty position is a record, not something to fix. */
    over: boolean;
    traced: boolean;
    unsaved: boolean;
    disabled: boolean;
    /** Nobody is on the week yet: every box is empty, so red would mark nothing. */
    unstarted: boolean;
    /** How a spare box looks at rest: an offer to add, a dash for a role nobody works that day, or nothing until pointed at. */
    spare: "add" | "dash" | "blank";
    /** Where there is width for it, 'Register 2' in full instead of '2'. */
    fullRegister?: boolean;
    onOpen: (anchor: HTMLElement) => void;
}) {
    const t = useT();
    const person = seat.kind === "person" ? seat.person : null;
    const label = person === null
        ? `${t.schedule.addTo(where)}${seat.kind === "short" ? ` (${over ? t.schedule.wasShort : t.schedule.stillShortHere})` : ""}`
        : t.schedule.seatOf(person.name, person.registerName, where, unsaved);

    return (
        <button
            type="button"
            data-slot-key={slot}
            data-role-id={roleId}
            data-seat={seat.kind}
            aria-haspopup="menu"
            aria-label={label}
            disabled={disabled}
            onClick={(event) => onOpen(event.currentTarget)}
            className={cn(
                "group/seat flex min-h-8 w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-1 text-start text-sm leading-tight whitespace-normal transition-colors duration-150 disabled:opacity-60 [@media(pointer:coarse)]:min-h-11",
                seat.kind === "person" && "border-transparent hover:border-border hover:bg-card",
                seat.kind === "person" && over && "text-muted-foreground",
                seat.kind === "person" && unsaved && "border-foreground/50 bg-card hover:border-foreground/50",
                seat.kind === "person" && traced && "border-foreground bg-foreground text-background hover:border-foreground hover:bg-foreground",
                seat.kind === "short" && "border-dashed bg-card hover:bg-muted",
                seat.kind === "short" && (over ? "border-border text-xs text-muted-foreground" : unstarted ? "border-muted-foreground/80 font-medium" : "border-destructive font-medium"),
                seat.kind === "spare" && "border-transparent text-muted-foreground hover:border-border hover:bg-card",
            )}
        >
            {person !== null ? (
                <>
                    <span className="min-w-0 flex-1 wrap-break-word"><bdi>{person.name}</bdi></span>
                    {person.registerName === null ? null : fullRegister ? (
                        <span aria-hidden="true" className="shrink-0 text-xs opacity-80"><bdi>{person.registerName}</bdi></span>
                    ) : <RegisterChip name={person.registerName} />}
                </>
            ) : seat.kind === "short" && over ? t.schedule.notFilled : seat.kind === "short" || spare === "add" ? (
                <>
                    <PlusIcon aria-hidden="true" className="size-3.5 shrink-0" />
                    {t.schedule.add}
                </>
            ) : (
                <>
                    <PlusIcon aria-hidden="true" className={cn("size-3.5 shrink-0", ON_POINT, "group-hover/seat:opacity-100 group-focus-visible/seat:opacity-100")} />
                    {spare === "dash" ? <span aria-hidden="true" className="-ms-4 group-hover/seat:hidden group-focus-visible/seat:hidden [@media(hover:none)]:hidden">–</span> : null}
                </>
            )}
        </button>
    );
}

/** Room for one more than the role needs, on any day of the week. */
function AddLineButton({ label, disabled, onClick, className }: { label: string; disabled: boolean; onClick: () => void; className?: string }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 [@media(pointer:coarse)]:size-11", className)}
        >
            <PlusIcon aria-hidden="true" className="size-3.5" />
        </button>
    );
}

/** The box whose menu is open, as the edits need it. */
interface Target {
    row: RoleRow;
    date: string;
    line: number;
    person: SchedulePerson | null;
    registerId: number | null;
}

/**
 * One branch's week, a table per shift period: a row for every position a role needs, seven days
 * across, a dashed box where nobody has it yet. Selecting any box opens one shared menu, and moving
 * through the people in it lights up each one's week.
 */
export function ScheduleGrid({
    branchId,
    dates,
    today,
    periods,
    roleRows,
    lines,
    shifts,
    unsaved,
    openRegisterRows,
    registerRoleIds,
    staff,
    disabled,
    edits,
    openSlot,
}: {
    branchId: number;
    dates: string[];
    /** Server-computed, so the highlighted column can't differ between server and client render. */
    today: string;
    /** In schedule order; each becomes a table of its own. */
    periods: ShiftPeriodView[];
    roleRows: RoleRow[];
    lines: ShiftLines;
    /** The week with the draft applied, custom hours included: what each person already works. */
    shifts: ShiftView[];
    /** Shifts the draft added or moved. */
    unsaved: Set<number>;
    openRegisterRows: OpenRegisterRow[];
    /** Roles that get register choices; empty means nobody is on a register yet, so every role does. */
    registerRoleIds: number[];
    staff: StaffMember[];
    /** While the draft is saving. */
    disabled: boolean;
    edits: GridEdits;
    /** The 'date:period:role' to bring into view and put the keyboard in on arrival. */
    openSlot?: string;
}) {
    const t = useT();
    const locale = useLocale();
    const layout = useLayout();
    const gridRef = useRef<HTMLDivElement>(null);
    const [extraLines, setExtraLines] = useState<Record<string, number>>({});
    const [menu, setMenu] = useState<{ seat: OpenSeat; target: Target } | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [traced, setTraced] = useState<number | null>(null);

    // on arrival only: that role's first box still short in the slot (else its first box), in whichever layout is on screen
    useEffect(() => {
        if (openSlot === undefined) return;
        const [date, periodId, roleId] = openSlot.split(":");
        const boxes = [...(gridRef.current?.querySelectorAll<HTMLElement>("[data-slot-key]") ?? [])]
            .filter((box) => box.dataset.slotKey === `${date}:${periodId}` && box.offsetParent !== null);
        const ofRole = boxes.filter((box) => box.dataset.roleId === roleId);
        const choices = ofRole.length > 0 ? ofRole : boxes;
        const box = choices.find((choice) => choice.dataset.seat === "short") ?? choices[0];
        if (!box) return;
        box.scrollIntoView({ block: "center" });
        box.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    }, [openSlot]);

    const periodNames = useMemo(() => new Map(periods.map((period) => [period.periodId, period.name])), [periods]);
    /** Everyone's shifts this week, once per draft change rather than once per box. */
    const shiftsByUser = useMemo(() => Map.groupBy(shifts, (shift) => shift.user_id), [shifts]);
    const shiftsOf = (userId: number) => shiftsByUser.get(userId) ?? [];

    function candidatesFor(row: RoleRow, date: string): Candidate[] {
        return staff
            .filter((member) => canFill(member, row.roleId))
            .flatMap((member): Candidate[] => {
                const theirs = shiftsOf(member.userId);
                const thatDay = theirs.filter((shift) => shift.shift_date === date);
                if (thatDay.some((shift) => shift.period_id === row.periodId)) return [];
                return [{
                    userId: member.userId,
                    name: member.name,
                    shifts: theirs.length,
                    sameDay: thatDay.map((shift) => (shift.period_id === null ? undefined : periodNames.get(shift.period_id)) ?? t.schedule.customHours),
                }];
            })
            .toSorted((a, b) => a.shifts - b.shifts || a.name.localeCompare(b.name));
    }

    const whereOf = (row: RoleRow, date: string) =>
        // each name isolated on its own, so an English role or period doesn't reorder the Arabic around it
        [isolate(row.roleName), isolate(row.periodName), formatDay(date, locale)].join(t.common.listSeparator);

    function openMenu(anchor: HTMLElement, row: RoleRow, day: number, line: number, seat: Seat) {
        const { date } = row.cells[day];
        const person = seat.kind === "person" ? seat.person : null;
        const worksRegisters = registerRoleIds.length === 0 || registerRoleIds.includes(row.roleId);
        const registers = worksRegisters ? openRegisterRows.find((open) => open.periodId === row.periodId)?.cells[day].open ?? [] : [];
        // while nobody in the branch is on a register there is no telling which roles work one, so none is assumed
        const nextRegister = registerRoleIds.includes(row.roleId) ? registers[0] ?? null : null;

        setMenu({
            seat: {
                anchor,
                where: whereOf(row, date),
                roleName: row.roleName,
                person,
                personNote: person === null ? "" : t.schedule.shiftsThisWeek(shiftsOf(person.userId).length),
                candidates: candidatesFor(row, date),
                registers,
                nextRegister,
            },
            target: { row, date, line, person, registerId: person === null ? nextRegister?.registerId ?? null : person.registerId },
        });
        setTraced(person?.userId ?? null);
        setMenuOpen(true);
    }

    function closeMenu() {
        setMenuOpen(false);
        setTraced(null);
    }

    const newShift = ({ row, date, registerId }: Target, userId: number): NewShift => ({
        user_id: userId,
        role_id: row.roleId,
        branch_id: branchId,
        period_id: row.periodId,
        shift_date: date,
        register_id: registerId,
    });

    /** Runs an edit on the open box, then lets go of it. */
    const onTarget = (edit: (target: Target) => void) => {
        if (menu !== null) edit(menu.target);
        closeMenu();
    };

    // Each period with its roles laid out in lines; a period without any role is left out.
    const groups = periods.flatMap((period) => {
        const roles = roleRows
            .filter((row) => row.periodId === period.periodId)
            .map((row) => {
                const key = `${row.periodId}:${row.roleId}`;
                return { key, row, seats: layOutSeats(row, lines, extraLines[key]) };
            });
        return roles.length === 0 ? [] : [{ period, roles }];
    });

    const asked = (row: RoleRow) => (extraLines[`${row.periodId}:${row.roleId}`] ?? 0) > 0;
    /** Nobody works the role that day and nobody is needed. */
    const idle = (row: RoleRow, day: number) => row.cells[day].people.length + row.cells[day].shortfall === 0;

    const seatBox = (row: RoleRow, seat: Seat, line: number, day: number, oneDay = false) => {
        const { date } = row.cells[day];
        return (
            <SeatBox
                seat={seat}
                slot={slotKey(date, row.periodId)}
                roleId={row.roleId}
                where={whereOf(row, date)}
                over={date < today}
                traced={traced !== null && seat.kind === "person" && seat.person.userId === traced}
                unsaved={seat.kind === "person" && unsaved.has(seat.person.shiftId)}
                disabled={disabled}
                unstarted={shifts.length === 0}
                spare={oneDay || asked(row) ? "add" : idle(row, day) && line === 0 ? "dash" : "blank"}
                fullRegister={oneDay}
                onOpen={(anchor) => openMenu(anchor, row, day, line, seat)}
            />
        );
    };

    const addLine = (key: string, row: RoleRow, className?: string) => (
        <AddLineButton
            label={t.schedule.addLine(row.roleName, row.periodName)}
            disabled={disabled}
            className={className}
            onClick={() => setExtraLines((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }))}
        />
    );

    return (
        <div ref={gridRef}>
            {/* Wide screens: the whole week at once, a table per shift so Morning and Evening never run together. */}
            {layout !== "day" ? (
                <div className="hidden flex-col gap-4 xl:flex">
                    {groups.map(({ period, roles }) => (
                        <div key={period.periodId} className="overflow-hidden rounded-lg border border-border bg-card">
                            {/* fixed layout: the seven days share the width evenly, and line up from one shift's table to the next */}
                            <Table className="table-fixed">
                                <TableCaption className="sr-only">{t.schedule.gridCaption(period.name)}</TableCaption>
                                <colgroup>
                                    <col className="w-28" />
                                    {dates.map((date) => <col key={date} />)}
                                </colgroup>
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead scope="col" className="h-auto px-3 py-2 leading-tight whitespace-normal">
                                            <span className="block text-base font-semibold"><bdi>{period.name}</bdi></span>
                                            <PeriodHours period={period} />
                                        </TableHead>
                                        {dates.map((date) => (
                                            <TableHead
                                                key={date}
                                                scope="col"
                                                aria-current={date === today ? "date" : undefined}
                                                className={cn("h-auto px-2 py-2 leading-tight whitespace-nowrap", date === today && "bg-muted font-semibold", date < today && "text-muted-foreground")}
                                            >
                                                <DayHeading date={date} locale={locale} todayLabel={date === today ? t.common.today : undefined} />
                                            </TableHead>
                                        ))}
                                    </TableRow>
                                </TableHeader>
                                {/* one body per role, so pointing anywhere at a role offers its extra line */}
                                    {roles.map(({ key, row, seats }) => (
                                        <TableBody key={key} className="group/role border-b border-border last:border-b-0">
                                            {seats.map((days, line) => (
                                                <TableRow key={line} className="border-b-0 hover:bg-transparent">
                                                    {line === 0 ? (
                                                        <TableHead scope="rowgroup" rowSpan={seats.length} className="h-auto py-0.5 ps-3 pe-1 align-top leading-tight whitespace-normal">
                                                            <span className="relative flex min-h-8 items-center justify-between gap-1">
                                                                {/* role names are stored lowercase; every other screen shows them capitalized */}
                                                                <bdi className="min-w-0 wrap-break-word capitalize">{row.roleName}</bdi>
                                                                {addLine(key, row, cn(ON_POINT, "bg-card group-hover/role:opacity-100 [@media(hover:hover)]:absolute [@media(hover:hover)]:end-0"))}
                                                            </span>
                                                        </TableHead>
                                                    ) : null}
                                                    {days.map((seat, day) => (
                                                        <TableCell key={dates[day]} className={cn("p-0.5 align-top", dates[day] === today && "bg-muted")}>
                                                            {seatBox(row, seat, line, day)}
                                                        </TableCell>
                                                    ))}
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    ))}
                            </Table>
                        </div>
                    ))}
                </div>
            ) : null}

            {/* Phones and tablets: one day at a time, the same boxes in a single column. */}
            {layout !== "table" ? (
                <DayView
                    dates={dates}
                    today={today}
                    openDate={openSlot?.split(":")[0]}
                    dayNeeds={dates.map((_, day) => roleRows.reduce((total, row) => total + row.cells[day].shortfall, 0))}
                >
                    {(day) => groups.map(({ period, roles }) => (
                        <section key={period.periodId} aria-labelledby={`day-period-${branchId}-${period.periodId}`} className="overflow-hidden rounded-lg border border-border bg-card">
                            <h4 id={`day-period-${branchId}-${period.periodId}`} className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2.5 text-base font-semibold">
                                <bdi>{period.name}</bdi>
                                <PeriodHours period={period} />
                            </h4>
                            <ul className="divide-y divide-border">
                                {roles.map(({ key, row, seats }) => (
                                    <li key={key} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-1.5 py-1 ps-3 pe-1.5">
                                        <span className="flex min-h-8 items-center self-start text-sm leading-tight text-muted-foreground [@media(pointer:coarse)]:min-h-11">
                                            <bdi className="min-w-0 wrap-break-word capitalize">{row.roleName}</bdi>
                                        </span>
                                        <div className="flex min-w-0 flex-col gap-1">
                                            {seats.map((days, line) => <Fragment key={line}>{dayBox(days, row, line, day)}</Fragment>)}
                                        </div>
                                        {/* room for one more once the day's own boxes are taken; until then they are where to add */}
                                        {row.cells[day].people.length > 0 && row.cells[day].shortfall === 0 && !asked(row)
                                            ? addLine(key, row, "self-end [@media(pointer:fine)]:mb-1")
                                            : <span aria-hidden="true" className="w-6 [@media(pointer:coarse)]:w-11" />}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </DayView>
            ) : null}

            <SeatMenu
                seat={menu?.seat ?? null}
                open={menuOpen}
                onClose={closeMenu}
                onTrace={setTraced}
                onAdd={(userId) => onTarget((target) => edits.add(newShift(target, userId), target.line))}
                onReplace={(userId) => onTarget((target) => {
                    if (target.person !== null) edits.replace(target.person.shiftId, newShift(target, userId), target.line);
                })}
                onMove={(registerId) => onTarget((target) => {
                    if (target.person !== null) edits.move(target.person.shiftId, registerId);
                })}
                onRemove={() => onTarget((target) => {
                    if (target.person !== null) edits.remove(target.person.shiftId);
                })}
            />
        </div>
    );

    /** One day on its own skips the spare boxes the other days' lines leave behind, keeping one when it has nothing else or a line was asked for. */
    function dayBox(days: Seat[], row: RoleRow, line: number, day: number) {
        const seat = days[day];
        if (seat.kind === "spare" && !asked(row) && !(idle(row, day) && line === 0)) return null;
        return seatBox(row, seat, line, day, true);
    }
}

/**
 * The narrow-screen schedule: a strip of the week's days, each saying how many people it still needs,
 * and the chosen day below, its shifts side by side on a tablet. The strip stays put while the day scrolls. Opens on `openDate`, else on today, when it is in this week. The choice is local state,
 * so it survives each edit and the refresh after a save.
 */
function DayView({
    dates,
    today,
    openDate,
    dayNeeds,
    children,
}: {
    dates: string[];
    today: string;
    openDate?: string;
    /** People short on each day. */
    dayNeeds: number[];
    children: (index: number) => React.ReactNode;
}) {
    const [selected, setSelected] = useState(() => Math.max(0, dates.indexOf(openDate !== undefined && dates.includes(openDate) ? openDate : today)));
    const t = useT();
    const locale = useLocale();
    // a day already over can't be filled, so it isn't marked
    const needs = (index: number) => (dates[index] >= today ? dayNeeds[index] : 0);

    return (
        <div className="flex flex-col gap-4 xl:hidden">
            <div className="sticky top-14 z-10 -mx-1 bg-background px-1 py-2">
                <DayStrip
                    dates={dates}
                    today={today}
                    selected={selected}
                    onSelect={setSelected}
                    groupLabel={t.schedule.dayGroup}
                    label={(index) => t.schedule.dayButton(formatDay(dates[index], locale), dates[index] === today, needs(index))}
                    count={needs}
                />
            </div>
            <h3 className="-mt-2 flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
                {formatDay(dates[selected], locale)}
                {dates[selected] === today ? <span className="text-xs font-normal text-muted-foreground">{t.common.today}</span> : null}
                {needs(selected) > 0 ? <span className="ms-auto text-sm font-normal text-muted-foreground">{t.schedule.stillNeeded(needs(selected))}</span> : null}
            </h3>
            <div className="grid items-start gap-4 md:grid-cols-2">{children(selected)}</div>
        </div>
    );
}
