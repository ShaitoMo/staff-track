"use client";

import { ArrowLeftRightIcon, XIcon } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/client";
import { RegisterSeat, SchedulePerson } from "@/lib/schedule-grid";

/** Someone who can take the box, with what a manager weighs: their shifts this week, and any other that day. */
export interface Candidate {
    userId: number;
    name: string;
    shifts: number;
    /** The day's other shifts, by period name; empty when they are free all day. */
    sameDay: string[];
}

export interface OpenSeat {
    /** The box itself: the menu hangs from it and hands focus back to it. */
    anchor: HTMLElement;
    /** "Cashier, Morning, Thu 31 Dec" */
    where: string;
    roleName: string;
    /** Who is in the box, null for an empty one. */
    person: SchedulePerson | null;
    /** Under their name: "4 shifts here this week". */
    personNote: string;
    /** Best first: free all day, then fewest shifts. */
    candidates: Candidate[];
    /** Said in place of an empty list, when the caller knows why nobody can take it. */
    emptyNote?: string;
    /** Registers free in this slot; empty for a role that doesn't work one. */
    registers: RegisterSeat[];
    /** Where someone added here is put, when the role works registers. */
    nextRegister: RegisterSeat | null;
}

const NO_REGISTER = "none";
/** Roomier rows on a touch screen, like every other control. */
const ITEM = "min-h-8 [@media(pointer:coarse)]:min-h-11";

function CandidateItems({ seat, onPick, onTrace }: { seat: OpenSeat; onPick: (userId: number) => void; onTrace: (userId: number) => void }) {
    const t = useT();
    const free = seat.candidates.filter((candidate) => candidate.sameDay.length === 0);
    const busy = seat.candidates.filter((candidate) => candidate.sameDay.length > 0);

    if (seat.candidates.length === 0) {
        return <p className="max-w-64 px-1.5 py-2 text-sm text-muted-foreground">{seat.emptyNote ?? t.schedule.noneFree(seat.roleName)}</p>;
    }

    return [
        { label: t.schedule.freeThatDay, people: free },
        { label: t.schedule.worksThatDay, people: busy },
    ].map(({ label, people }) =>
        people.length === 0 ? null : (
            <DropdownMenuGroup key={label}>
                <DropdownMenuLabel>{label}</DropdownMenuLabel>
                {people.map((candidate) => (
                    <DropdownMenuItem
                        key={candidate.userId}
                        className={ITEM}
                        onFocus={() => onTrace(candidate.userId)}
                        onClick={() => onPick(candidate.userId)}
                    >
                        <span className="flex min-w-0 flex-col">
                            <bdi>{candidate.name}</bdi>
                            {candidate.sameDay.length > 0 ? (
                                <span className="text-xs text-muted-foreground"><bdi>{candidate.sameDay.join(t.common.listSeparator)}</bdi></span>
                            ) : null}
                        </span>
                        <span className="ms-auto ps-4 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{t.schedule.shiftCount(candidate.shifts)}</span>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuGroup>
        ),
    );
}

/**
 * The one menu every box of the grid opens. An empty box lists who can take it; a filled one moves
 * the person to another register, replaces them or takes them off. Everything it does only drafts.
 */
export function SeatMenu({
    seat,
    open,
    onClose,
    onAdd,
    onReplace,
    onMove,
    onRemove,
    onTrace,
}: {
    /** The box last opened; kept while the menu closes, so it doesn't empty on the way out. */
    seat: OpenSeat | null;
    open: boolean;
    onClose: () => void;
    onAdd: (userId: number) => void;
    onReplace: (userId: number) => void;
    onMove: (registerId: number | null) => void;
    onRemove: () => void;
    /** Shows this person's week in the grid. */
    onTrace: (userId: number) => void;
}) {
    const t = useT();
    if (seat === null) return null;
    const { person } = seat;
    const registers = person === null || person.registerId === null
        ? seat.registers
        : [{ registerId: person.registerId, name: person.registerName ?? "" }, ...seat.registers];

    return (
        <DropdownMenu open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DropdownMenuContent
                anchor={seat.anchor}
                finalFocus={() => seat.anchor}
                aria-label={person === null ? t.schedule.addTo(seat.where) : seat.where}
                className="w-auto max-w-[calc(100vw-2rem)] min-w-60"
            >
                {person === null ? (
                    <>
                        <CandidateItems seat={seat} onPick={onAdd} onTrace={onTrace} />
                        {seat.nextRegister !== null && seat.candidates.length > 0 ? (
                            <>
                                <DropdownMenuSeparator />
                                <p className="px-1.5 py-1 text-xs text-muted-foreground">{t.schedule.goesOn(seat.nextRegister.name)}</p>
                            </>
                        ) : null}
                    </>
                ) : (
                    <>
                        <div className="px-1.5 py-1">
                            <p className="text-sm font-medium"><bdi>{person.name}</bdi></p>
                            <p className="text-xs text-muted-foreground">{seat.personNote}</p>
                        </div>
                        <DropdownMenuSeparator />
                        {registers.length > 0 ? (
                            <>
                                <DropdownMenuRadioGroup
                                    value={String(person.registerId ?? NO_REGISTER)}
                                    onValueChange={(value) => onMove(value === NO_REGISTER ? null : Number(value))}
                                >
                                    <DropdownMenuLabel>{t.schedule.register}</DropdownMenuLabel>
                                    {registers.map((register) => (
                                        <DropdownMenuRadioItem key={register.registerId} value={String(register.registerId)} closeOnClick className={ITEM}>
                                            <bdi>{register.name}</bdi>
                                        </DropdownMenuRadioItem>
                                    ))}
                                    <DropdownMenuRadioItem value={NO_REGISTER} closeOnClick className={ITEM}>{t.schedule.noRegister}</DropdownMenuRadioItem>
                                </DropdownMenuRadioGroup>
                                <DropdownMenuSeparator />
                            </>
                        ) : null}
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger className={ITEM}>
                                <ArrowLeftRightIcon aria-hidden="true" />
                                {t.schedule.replaceWith}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="min-w-56">
                                <CandidateItems seat={seat} onPick={onReplace} onTrace={onTrace} />
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuItem className={ITEM} onClick={onRemove}>
                            <XIcon aria-hidden="true" />
                            {t.schedule.takeOff}
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
