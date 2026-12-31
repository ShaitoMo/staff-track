"use client";

import { useLocale } from "@/i18n/client";
import { formatDayStacked } from "@/lib/coverage-rows";
import { NEEDS_DOT } from "@/lib/schedule-grid";
import { CHOSEN } from "@/lib/selection";
import { cn } from "@/lib/utils";

/** The week's seven days as one row of buttons, for screens that show a day at a time. `mark` puts a dot on a day, `count` how many people it is short. */
export function DayStrip({
    dates,
    today,
    selected,
    onSelect,
    groupLabel,
    label,
    mark,
    count,
}: {
    dates: string[];
    today: string;
    selected: number;
    onSelect: (index: number) => void;
    groupLabel: string;
    /** What a screen reader hears for a day, the dot's meaning included. */
    label: (index: number) => string;
    /** The dot's classes, or null for a day without one. */
    mark?: (index: number) => string | null;
    /** People still needed on a day; 0 leaves its line empty, so the days keep one height. */
    count?: (index: number) => number;
}) {
    const locale = useLocale();

    return (
        <div role="group" aria-label={groupLabel} className="grid grid-cols-7 gap-1">
            {dates.map((date, index) => {
                const { weekday, day } = formatDayStacked(date, locale);
                const isSelected = index === selected;
                const dot = mark?.(index) ?? null;
                const short = count?.(index) ?? 0;
                return (
                    <button
                        key={date}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={label(index)}
                        onClick={() => onSelect(index)}
                        className={cn(
                            "relative flex min-h-12 min-w-0 flex-col items-center justify-center rounded-md border py-1 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                            isSelected ? CHOSEN : "border-border bg-card text-foreground hover:bg-muted",
                            !isSelected && date === today && "border-foreground/40 bg-muted",
                        )}
                    >
                        <span className={cn("whitespace-nowrap", !isSelected && "text-muted-foreground")}>{weekday}</span>
                        <span className="text-sm font-medium tabular-nums">{day}</span>
                        {count !== undefined ? (
                            <span aria-hidden="true" className="flex h-4 items-center gap-1 text-xs font-medium tabular-nums">
                                {short > 0 ? <><span className={NEEDS_DOT} />{short}</> : null}
                            </span>
                        ) : null}
                        {dot !== null ? <span aria-hidden="true" className={cn(dot, "absolute top-1 end-1")} /> : null}
                    </button>
                );
            })}
        </div>
    );
}
