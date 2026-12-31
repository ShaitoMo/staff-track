"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { DiscardChangesDialog, UnsavedChangesGuard } from "@/components/layout/unsaved-changes";
import { useLockOutside } from "@/components/layout/use-lock-outside";
import { CoverageSummary } from "@/components/schedule/coverage-summary";
import { GridEdits, RegisterChip, ScheduleGrid } from "@/components/schedule/schedule-grid";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { saveScheduleDraft } from "@/lib/api/shifts";
import { weekDates } from "@/lib/coverage-rows";
import { translateError } from "@/lib/error-messages";
import {
    buildOpenRegisterRows,
    buildRoleRows,
    indexWeek,
    rolesOnRegisters,
    summarizeWeek,
    toStaff,
} from "@/lib/schedule-grid";
import { assignLines } from "@/lib/schedule-lines";
import { addToDraft, applyDraft, DraftChange, EMPTY_DRAFT, moveInDraft, removeFromDraft, toWire } from "@/lib/schedule-draft";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { CoverageRequirementView } from "@/types/coverage-requirement";
import { Register } from "@/types/register";
import { Role } from "@/types/role";
import { ShiftView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";
import { SafeUser } from "@/types/user";

/**
 * One branch's week, always ready to edit. Edits collect in a draft that the grid and the coverage line are
 * worked out from, and only Save writes them, all in one request that saves every change or none. While the draft holds anything, the rest of the page
 * (sidebar, top bar, week nav, Auto-fill, Copy week, other branches) is out of reach until it is
 * saved or discarded; leaving the tab or pressing Back asks first.
 */
export function ScheduleEditor({
    branchId,
    weekStart,
    today,
    periods,
    roles,
    requirements,
    registers,
    users,
    shifts,
    openSlot,
    children,
}: {
    branchId: number;
    weekStart: string;
    today: string;
    /** In schedule order. */
    periods: ShiftPeriodView[];
    roles: Role[];
    requirements: CoverageRequirementView[];
    registers: Register[];
    users: SafeUser[];
    /** The week as saved; the draft is laid over it. */
    shifts: ShiftView[];
    openSlot?: string;
    /** Shown between the coverage line and the grid. */
    children?: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const [draft, setDraft] = useState<DraftChange[]>(EMPTY_DRAFT);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [confirmingDiscard, setConfirmingDiscard] = useState(false);
    const [saving, startSaving] = useTransition();
    const editorRef = useRef<HTMLDivElement>(null);
    const dirty = draft.length > 0;

    useLockOutside(editorRef, dirty);

    // each saved person's line is worked out from the week as saved, so an edit never moves anyone else
    const savedLines = useMemo(
        () => assignLines(buildRoleRows(shifts, indexWeek(shifts, users, registers), roles, periods, requirements, weekStart)),
        [shifts, users, registers, roles, periods, requirements, weekStart],
    );

    const view = useMemo(() => {
        const drafted = applyDraft(shifts, draft);
        const week = indexWeek(drafted, users, registers);
        const staff = toStaff(users);
        // every role the branch has people for gets a row, so there is always somewhere to add them
        const roleRows = buildRoleRows(drafted, week, roles, periods, requirements, weekStart, staff.flatMap((member) => member.roleIds));
        return {
            drafted,
            staff,
            roleRows,
            lines: new Map([...savedLines, ...draft.flatMap((change) => (change.kind === "add" && change.line !== undefined ? [[change.shiftId, change.line] as const] : []))]),
            unsaved: new Set(draft.map((change) => change.shiftId)),
            summary: summarizeWeek(roleRows, today),
            openRegisterRows: buildOpenRegisterRows(week, registers, periods, weekStart),
            registerRoleIds: rolesOnRegisters(drafted),
        };
    }, [shifts, draft, savedLines, users, registers, roles, periods, requirements, weekStart, today]);

    const edits: GridEdits = {
        add: (shift, line) => setDraft((current) => addToDraft(current, shift, line)),
        // off first, so their register is free for whoever takes over
        replace: (shiftId, shift, line) => setDraft((current) => addToDraft(removeFromDraft(current, shiftId), shift, line)),
        remove: (shiftId) => setDraft((current) => removeFromDraft(current, shiftId)),
        move: (shiftId, registerId) => setDraft((current) => moveInDraft(current, shiftId, registerId)),
    };

    function save() {
        setSaveError(null);
        startSaving(async () => {
            try {
                await saveScheduleDraft(branchId, weekStart, toWire(draft));
            } catch (error) {
                // nothing was written, so the whole draft stays to fix, retry or discard; the week is
                // fetched again, since a refusal usually means it changed, so the clash shows on the grid
                setSaveError(t.schedule.saveRefused(translateError(error, t.errors).formMessage));
                startSaving(() => router.refresh());
                return;
            }
            // in a transition, so the emptied draft and the saved week arrive together, without a flash of the old one
            startSaving(() => {
                setDraft(EMPTY_DRAFT);
                router.refresh();
            });
        });
    }

    function discard() {
        setConfirmingDiscard(false);
        setSaveError(null);
        setDraft(EMPTY_DRAFT);
    }

    return (
        <div ref={editorRef} className="flex flex-col gap-4 print:hidden">
            <UnsavedChangesGuard dirty={dirty} />
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <CoverageSummary summary={view.summary} t={t} />
                {view.registerRoleIds.length > 0 ? (
                    <p className="hidden items-center gap-1.5 text-xs text-muted-foreground xl:flex"><RegisterChip name="1" /> {t.schedule.registerKey}</p>
                ) : null}
            </div>
            {children}
            <ScheduleGrid
                branchId={branchId}
                dates={weekDates(weekStart)}
                today={today}
                roleRows={view.roleRows}
                periods={periods}
                lines={view.lines}
                shifts={view.drafted}
                unsaved={view.unsaved}
                openRegisterRows={view.openRegisterRows}
                registerRoleIds={view.registerRoleIds}
                staff={view.staff}
                disabled={saving}
                edits={edits}
                openSlot={openSlot}
            />
            {/* stays in reach at the foot of the screen however far down the grid the edit was made */}
            <div className={cn(dirty && "sticky bottom-3 z-20 flex flex-col gap-3 rounded-lg border border-foreground/20 bg-card p-3 shadow-md")}>
                {saveError ? (
                    <Alert variant="destructive">
                        <AlertCircleIcon />
                        <AlertDescription>{saveError}</AlertDescription>
                    </Alert>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* always mounted, so the first edit is announced */}
                    <p role="status" className="text-sm empty:hidden">
                        {dirty ? t.schedule.draftDirty : null}
                    </p>
                    <div className={cn("flex flex-wrap items-center gap-2", !dirty && "hidden")}>
                        <Button
                            variant="outline"
                            size="sm"
                            className={TOUCH_HEIGHT}
                            disabled={!dirty || saving}
                            onClick={() => setConfirmingDiscard(true)}
                        >
                            {t.schedule.discard}
                        </Button>
                        <Button size="sm" className={TOUCH_HEIGHT} disabled={!dirty || saving} onClick={save}>
                            {saving ? <Spinner data-icon="inline-start" /> : null}
                            {t.schedule.saveChanges}
                        </Button>
                    </div>
                </div>
            </div>
            <DiscardChangesDialog open={confirmingDiscard} onKeepEditing={() => setConfirmingDiscard(false)} onDiscard={discard} />
        </div>
    );
}
