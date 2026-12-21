import { AlertCircleIcon, CircleCheckIcon } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";
import { WeekSummary } from "@/lib/schedule-grid";

/**
 * The week's missing people in one line, so the "Needs" cells don't have to be counted by eye. No
 * directive: the roster (server) and the editing draft (client) both show it, each passing its own `t`.
 */
export function CoverageSummary({ summary, t }: { summary: WeekSummary; t: Dictionary }) {
    if (summary.shortSlots === 0) {
        return (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CircleCheckIcon className="size-4 shrink-0" aria-hidden="true" />
                {t.schedule.allCovered}
            </p>
        );
    }

    return (
        <p className="flex items-start gap-2 text-sm">
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
            <span>{t.schedule.slotsShort(summary.shortSlots, summary.peopleShort)}</span>
        </p>
    );
}
