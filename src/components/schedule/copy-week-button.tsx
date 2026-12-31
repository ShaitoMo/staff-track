"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CopyIcon } from "lucide-react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Dictionary } from "@/i18n/dictionaries";
import { useLocale, useT } from "@/i18n/client";
import { copyWeek } from "@/lib/api/shifts";
import { addDays, formatDay } from "@/lib/coverage-rows";
import { translateError } from "@/lib/error-messages";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

/** What a copy did, in the manager's terms. An empty previous week is refused, so it arrives as an error instead. */
function copyOutcome(created: number, skipped: number, t: Dictionary): string {
    if (created === 0) return t.schedule.copyNothingNew(skipped);
    return t.schedule.copied(created, skipped);
}

/** Fills this week from the one before, after a confirmation, in a single request. */
export function CopyWeekButton({ branchId, weekStart }: { branchId: number; weekStart: string }) {
    const t = useT();
    const locale = useLocale();
    const sourceLabel = formatDay(addDays(weekStart, -7), locale);
    const router = useRouter();
    const [confirming, setConfirming] = useState(false);
    const [pending, startTransition] = useTransition();
    const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

    function copy() {
        setMessage(null);
        startTransition(async () => {
            try {
                const { created, skipped } = await copyWeek(branchId, weekStart);
                setMessage({ text: copyOutcome(created, skipped, t), isError: false });
                router.refresh();
            } catch (caught) {
                setMessage({ text: translateError(caught, t.errors).formMessage, isError: true });
            }
            setConfirming(false);
        });
    }

    return (
        <div className="flex flex-wrap items-center gap-3">
            <p role="status" className={cn("text-xs empty:hidden", message?.isError ? "text-destructive" : "text-muted-foreground")}>
                {message?.text}
            </p>
            <Button variant="outline" size="sm" onClick={() => setConfirming(true)} disabled={pending} className={TOUCH_HEIGHT}>
                {pending ? <Spinner data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
                {t.schedule.copyPrevious}
            </Button>
            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t.schedule.copyTitle(sourceLabel)}</AlertDialogTitle>
                        <AlertDialogDescription>{t.schedule.copyDescription}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={pending}>{t.common.cancel}</AlertDialogCancel>
                        <AlertDialogAction disabled={pending} onClick={copy}>
                            {pending ? <Spinner data-icon="inline-start" /> : null}
                            {t.schedule.copyShifts}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
