"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { DiscardChangesDialog, UnsavedChangesGuard } from "@/components/layout/unsaved-changes";
import { useLockOutside } from "@/components/layout/use-lock-outside";
import { CoverageSummary } from "@/components/schedule/coverage-summary";
import { GridEdits, ScheduleGrid } from "@/components/schedule/schedule-grid";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { ApiError } from "@/lib/api-client";
import { createShift, deleteShift, setShiftRegister } from "@/lib/api/shifts";
import { weekDates } from "@/lib/coverage-rows";
import { translateError } from "@/lib/error-messages";
import {
    buildOpenRegisterRows,
    buildRoleRows,
    indexWeek,
    rolesOnRegisters,
    slotsForClient,
    summarizeWeek,
    toStaff,
} from "@/lib/schedule-grid";
import { addToDraft, applyDraft, DraftApi, DraftChange, EMPTY_DRAFT, moveInDraft, removeFromDraft, saveDraft } from "@/lib/schedule-draft";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { CoverageRequirementView } from "@/types/coverage-requirement";
import { Register } from "@/types/register";
import { Role } from "@/types/role";
import { ShiftView } from "@/types/shift";
import { ShiftPeriodView } from "@/types/shift-period";
import { SafeUser } from "@/types/user";

/** A shift someone else deleted meanwhile: removing it is already done, and moving it is moot. */
function unlessGone(error: unknown): void {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
}

// left in the draft, a change to a vanished shift would refuse every Save, and only Discard (losing the rest) would end it
const api: DraftApi = {
    create: ({ register_id, ...shift }) => createShift({ ...shift, ...(register_id !== null && { register_id }) }),
    remove: (shiftId) => deleteShift(shiftId).catch(unlessGone),
    move: (shiftId, registerId) => setShiftRegister(shiftId, registerId).catch(unlessGone),
};

/**
 * One branch's week in edit mode. Edits collect in a draft that the grid and the coverage line are
 * worked out from, and only Save writes them. While the draft holds anything, the rest of the page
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
    legend,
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
    legend: React.ReactNode;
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

    const view = useMemo(() => {
        const drafted = applyDraft(shifts, draft);
        const week = indexWeek(drafted, users, registers);
        const staff = toStaff(users);
        // every role the branch has people for gets a row, so there is always somewhere to add them
        const roleRows = buildRoleRows(drafted, week, roles, periods, requirements, weekStart, staff.flatMap((member) => member.roleIds));
        return {
            staff,
            roleRows,
            summary: summarizeWeek(roleRows),
            openRegisterRows: buildOpenRegisterRows(week, registers, periods, weekStart),
            registerRoleIds: rolesOnRegisters(drafted),
            slots: slotsForClient(week),
        };
    }, [shifts, draft, users, registers, roles, periods, requirements, weekStart]);

    const edits: GridEdits = {
        add: (shift) => setDraft((current) => addToDraft(current, shift)),
        remove: (shiftId) => setDraft((current) => removeFromDraft(current, shiftId)),
        move: (shiftId, registerId) => setDraft((current) => moveInDraft(current, shiftId, registerId)),
    };

    function save() {
        setSaveError(null);
        startSaving(async () => {
            const { unsaved, error } = await saveDraft(draft, api);
            // in a transition, so the emptied draft and the saved week arrive together, without a flash of the old one
            startSaving(() => {
                setDraft(unsaved);
                if (error !== null) setSaveError(t.schedule.saveStopped(translateError(error, t.errors).formMessage));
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
        <div ref={editorRef} className="flex flex-col gap-4">
            <UnsavedChangesGuard dirty={dirty} />
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <CoverageSummary summary={view.summary} t={t} />
                {legend}
            </div>
            {children}
            <ScheduleGrid
                branchId={branchId}
                dates={weekDates(weekStart)}
                today={today}
                roleRows={view.roleRows}
                periods={periods}
                openRegisterRows={view.openRegisterRows}
                hasRegisters={registers.length > 0}
                registerRoleIds={view.registerRoleIds}
                staff={view.staff}
                slots={view.slots}
                disabled={saving}
                edits={edits}
            />
            {/* stays in reach at the foot of the screen however far down the grid the edit was made */}
            <div className="sticky bottom-0 z-20 flex flex-col gap-3 rounded-lg border border-border bg-card p-3 shadow-sm">
                {saveError ? (
                    <Alert variant="destructive">
                        <AlertCircleIcon />
                        <AlertDescription>{saveError}</AlertDescription>
                    </Alert>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p role="status" className="text-sm text-muted-foreground">
                        {dirty ? t.schedule.draftDirty : t.schedule.draftClean}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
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
