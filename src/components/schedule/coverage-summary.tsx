import { CircleCheckIcon } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";
import { NEEDS_DOT, WeekSummary } from "@/lib/schedule-grid";

/** Who the week still needs, in one line: what can be filled first, then what is already past. */
export function CoverageSummary({ summary: { stillNeeded, wasShort }, t }: { summary: WeekSummary; t: Dictionary }) {
    if (stillNeeded === 0) {
        return (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {wasShort === 0 ? <CircleCheckIcon className="size-4 shrink-0" aria-hidden="true" /> : null}
                {wasShort === 0 ? t.schedule.allCovered : t.schedule.onlyPastShort(wasShort)}
            </p>
        );
    }

    return (
        <p className="text-sm">
            <span aria-hidden="true" className={`${NEEDS_DOT} me-2 align-middle`} />
            <span className="font-semibold">{t.schedule.stillNeeded(stillNeeded)}</span>
            {wasShort > 0 ? <span className="text-muted-foreground"> {t.schedule.alsoPastShort(wasShort)}</span> : null}
        </p>
    );
}
