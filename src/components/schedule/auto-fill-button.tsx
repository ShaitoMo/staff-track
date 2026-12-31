"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCogIcon } from "lucide-react";
import { useBackTrap } from "@/components/layout/use-back-trap";
import { ProposalReview } from "@/components/schedule/proposal-review";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useLocale, useT } from "@/i18n/client";
import { ApiError } from "@/lib/api-client";
import { translateError } from "@/lib/error-messages";
import { approveSchedule, proposeSchedule } from "@/lib/api/schedule-builder";
import { countChanges, openSlots, ProposalRow, toRows } from "@/lib/auto-fill-rows";
import { formatWeekRange } from "@/lib/coverage-rows";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { Role } from "@/types/role";
import { DEFAULT_MAX_SHIFTS_PER_WEEK, ScheduleProposal } from "@/types/schedule-builder";
import { ShiftPeriodView } from "@/types/shift-period";

/**
 * The last approval's result. Approving can unmount the button that did it (filling every short
 * slot hides the roster's button), so the message is shown by AutoFillNotice, which the schedule
 * keeps mounted, not by the button.
 */
let lastApproval: { key: string; text: string } | null = null;
const approvalListeners = new Set<() => void>();

function announceApproval(next: typeof lastApproval) {
    lastApproval = next;
    approvalListeners.forEach((listener) => listener());
}

function subscribeApproval(listener: () => void) {
    approvalListeners.add(listener);
    return () => approvalListeners.delete(listener);
}

const approvalKey = (branchId: number, weekStart: string) => `${branchId}:${weekStart}`;

/** The last auto-fill approval's result for this branch and week, until the week changes. */
export function AutoFillNotice({ branchId, weekStart }: { branchId: number; weekStart: string }) {
    const key = approvalKey(branchId, weekStart);
    const approval = useSyncExternalStore(subscribeApproval, () => lastApproval, () => null);

    // leaving the week drops its message, so coming back doesn't show a stale one
    useEffect(() => () => {
        if (lastApproval?.key === key) announceApproval(null);
    }, [key]);

    return (
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {approval?.key === key ? approval.text : null}
        </p>
    );
}

/** What a confirm in the footer would throw away the edited proposal for. */
type Leaving = "close" | "restart" | { tryLimit: number };

/**
 * Asks the auto-scheduler for this week's open coverage, shows the suggestion to swap or trim,
 * and only Approve saves it. The proposal lives in this component's state; once the manager has
 * changed it, closing or starting over asks first, and a click outside doesn't close it.
 */
export function AutoFillButton({
    branchId,
    weekStart,
    periods,
    roles,
    primary = false,
}: {
    branchId: number;
    weekStart: string;
    /** The page's one blue button: when there is something to fill and no second branch on the page. */
    primary?: boolean;
    /** in the schedule's order */
    periods: ShiftPeriodView[];
    roles: Role[];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
    const [rows, setRows] = useState<ProposalRow[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [leaving, setLeaving] = useState<Leaving | null>(null);
    const [pending, startTransition] = useTransition();
    const changes = proposal === null ? 0 : countChanges(proposal, rows);
    const nothingOpen = proposal !== null && proposal.assignments.length === 0 && proposal.unfilled.length === 0;

    function backToStart() {
        setProposal(null);
        setRows([]);
        setError(null);
        setLeaving(null);
    }

    function close() {
        setOpen(false);
        backToStart();
    }

    /** Leaves the review now, or asks first when the manager's edits would be lost. */
    function leave(intent: Leaving) {
        if (changes > 0) {
            setLeaving(intent);
        } else {
            leaveNow(intent);
        }
    }

    function leaveNow(intent: Leaving) {
        setLeaving(null);
        if (intent === "close") {
            close();
        } else if (intent === "restart") {
            backToStart();
        } else {
            suggest(intent.tryLimit);
        }
    }

    function handleOpenChange(next: boolean) {
        if (pending) return;
        if (next) {
            setOpen(true);
        } else if (leaving !== null) {
            // Esc with the confirm showing backs out of the confirm, not the dialog
            setLeaving(null);
        } else {
            leave("close");
        }
    }

    function run(action: () => Promise<void>) {
        setError(null);
        startTransition(async () => {
            try {
                await action();
            } catch (caught) {
                setError(caught instanceof ApiError ? translateError(caught, t.errors).formMessage : t.schedule.autoFillFailed);
            }
        });
    }

    function suggest(max: number) {
        run(async () => {
            const result = await proposeSchedule(branchId, weekStart, max);
            setProposal(result);
            setRows(toRows(result.assignments));
        });
    }

    function approve() {
        if (proposal === null) return;
        const { maxShiftsPerWeek } = proposal;
        run(async () => {
            const shifts = rows.map(({ userId, roleId, periodId, shiftDate }) => ({ userId, roleId, periodId, shiftDate }));
            const { created, skipped } = await approveSchedule(branchId, weekStart, maxShiftsPerWeek, shifts);
            announceApproval({ key: approvalKey(branchId, weekStart), text: t.schedule.autoFilled(created, skipped) });
            close();
            router.refresh();
        });
    }

    function summary(): string {
        if (proposal === null) return t.schedule.autoFillDescription;
        if (nothingOpen) return t.schedule.autoFillNothingOpen;
        const short = openSlots(proposal, rows).reduce((sum, slot) => sum + slot.missing, 0);
        return proposal.assignments.length === 0 && rows.length === 0
            ? t.schedule.autoFillNobody(short)
            : t.schedule.proposalSummary(rows.length, short);
    }

    // Back closes the dialog, or asks first, rather than leaving the page
    useBackTrap(open && leaving === null, () => handleOpenChange(false));

    return (
        <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal={proposal !== null}>
                <DialogTrigger render={<Button variant={primary ? "default" : "outline"} size="sm" className={TOUCH_HEIGHT} />}>
                    <CalendarCogIcon data-icon="inline-start" />
                    {t.schedule.autoFill}
                </DialogTrigger>
                {/* only the review scrolls: the count above it and Approve below it stay in view */}
                <DialogContent className={cn("flex max-h-[calc(100dvh-2rem)] flex-col", proposal === null || nothingOpen ? "sm:max-w-md" : "sm:max-w-2xl lg:max-w-[min(calc(100%-4rem),80rem)]")}>
                    <DialogHeader>
                        <DialogTitle className="pe-8">{(proposal === null || nothingOpen ? t.schedule.autoFillTitle : t.schedule.proposalTitle)(formatWeekRange(weekStart, locale))}</DialogTitle>
                        <DialogDescription aria-live="polite">{summary()}</DialogDescription>
                    </DialogHeader>
                    {proposal === null ? (
                        <Link
                            href={`/scheduling-rules?branch=${branchId}`}
                            className={cn("inline-flex items-center justify-self-start text-sm font-medium text-primary underline-offset-4 hover:underline", TOUCH_HEIGHT)}
                        >
                            {t.schedule.reviewRules}
                        </Link>
                    ) : nothingOpen ? null : (
                        <ProposalReview
                            branchId={branchId}
                            weekStart={weekStart}
                            proposal={proposal}
                            rows={rows}
                            setRows={setRows}
                            periods={periods}
                            roles={roles}
                            disabled={pending || leaving !== null}
                            onTryLimit={(max) => leave({ tryLimit: max })}
                        />
                    )}
                    {error !== null ? (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    ) : null}
                    <DialogFooter className="sm:items-center">
                        {leaving !== null ? (
                            <>
                                <p role="alert" className="text-sm font-medium sm:me-auto">
                                    {t.schedule.discardChanges(changes)}
                                </p>
                                <Button variant="outline" autoFocus className={TOUCH_HEIGHT} onClick={() => setLeaving(null)}>
                                    {t.schedule.keepEditing}
                                </Button>
                                <Button variant="destructive" className={TOUCH_HEIGHT} onClick={() => leaveNow(leaving)}>
                                    {t.schedule.discard}
                                </Button>
                            </>
                        ) : proposal === null ? (
                            <>
                                <DialogClose render={<Button variant="outline" className={TOUCH_HEIGHT} disabled={pending} />}>
                                    {t.common.cancel}
                                </DialogClose>
                                <Button autoFocus disabled={pending} className={TOUCH_HEIGHT} onClick={() => suggest(DEFAULT_MAX_SHIFTS_PER_WEEK)}>
                                    {pending ? <Spinner data-icon="inline-start" /> : null}
                                    {t.schedule.suggest}
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="ghost" disabled={pending} className={cn("sm:me-auto", TOUCH_HEIGHT)} onClick={() => leave("restart")}>
                                    {t.schedule.startOver}
                                </Button>
                                <DialogClose render={<Button variant="outline" className={TOUCH_HEIGHT} disabled={pending} />}>
                                    {rows.length === 0 ? t.common.close : t.common.cancel}
                                </DialogClose>
                                {rows.length > 0 ? (
                                    <Button onClick={approve} disabled={pending} className={TOUCH_HEIGHT}>
                                        {pending ? <Spinner data-icon="inline-start" /> : null}
                                        {t.schedule.approveShifts(rows.length)}
                                    </Button>
                                ) : null}
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
        </Dialog>
    );
}
