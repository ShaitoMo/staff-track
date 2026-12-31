"use client";

import { useState } from "react";
import { DayStrip } from "@/components/schedule/day-strip";
import { useLocale, useT } from "@/i18n/client";
import { formatDay } from "@/lib/coverage-rows";
import { RosterDay, RosterGroup, RosterPerson } from "@/lib/staff-schedule";
import { cn } from "@/lib/utils";

const MY_DAY_DOT = "inline-block size-1.5 shrink-0 rounded-full bg-current";

/** A period's hours when everyone on it works the same ones; otherwise each person carries their own. */
function sharedHours(people: RosterPerson[]): string | null {
    const hours = new Set(people.map((person) => `${person.startTime}–${person.endTime}`));
    return hours.size === 1 ? [...hours][0] : null;
}

function Shift({ group, userId }: { group: RosterGroup; userId: number }) {
    const t = useT();
    const hours = sharedHours(group.people);
    const roles = [...Map.groupBy(group.people, (person) => person.roleName)].toSorted(([a], [b]) => a.localeCompare(b));

    return (
        <section className="overflow-hidden rounded-lg border border-border bg-card">
            <h4 className="flex items-baseline justify-between gap-2 border-b border-border px-4 py-2.5 text-base font-semibold">
                {group.name === null ? t.schedule.otherHours : <bdi>{group.name}</bdi>}
                {hours !== null ? <bdi dir="ltr" className="font-mono text-xs font-normal text-muted-foreground tabular-nums">{hours}</bdi> : null}
            </h4>
            <dl className="divide-y divide-border text-sm">
                {roles.map(([role, people]) => (
                    <div key={role} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 px-4 py-2.5">
                        <dt className="text-muted-foreground capitalize"><bdi>{role}</bdi></dt>
                        <dd>
                            <ul className="flex flex-col gap-1.5">
                                {people.map((person) => {
                                    const mine = person.userId === userId;
                                    return (
                                        <li key={person.shiftId} className="flex flex-wrap items-baseline justify-between gap-x-3">
                                            <span className={cn(mine && "font-semibold")}>{mine ? t.schedule.you : <bdi>{person.name}</bdi>}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {person.registerName !== null ? <bdi>{person.registerName}</bdi> : null}
                                                {hours === null ? <bdi dir="ltr" className="ms-2 font-mono tabular-nums">{person.startTime}–{person.endTime}</bdi> : null}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** Who works at the branch, a day at a time and a shift at a time. Opens on today, else the week's first day; the viewer's own days are marked. */
export function DayRoster({ days, today, userId }: { days: RosterDay[]; today: string; userId: number }) {
    const t = useT();
    const locale = useLocale();
    const [selected, setSelected] = useState(() => Math.max(0, days.findIndex((day) => day.date === today)));
    const day = days[selected];
    const working = (index: number) => days[index].groups.some((group) => group.people.some((person) => person.userId === userId));

    return (
        <div className="flex flex-col gap-3">
            <DayStrip
                dates={days.map(({ date }) => date)}
                today={today}
                selected={selected}
                onSelect={setSelected}
                groupLabel={t.schedule.dayGroup}
                label={(index) => t.schedule.staffDayButton(formatDay(days[index].date, locale), days[index].date === today, working(index))}
                mark={(index) => (working(index) ? MY_DAY_DOT : null)}
            />
            <h3 className="text-sm font-medium">
                {formatDay(day.date, locale)}
                {day.date === today ? <span className="ms-2 text-xs font-normal text-muted-foreground">{t.common.today}</span> : null}
            </h3>
            {day.groups.length === 0 ? (
                <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">{t.schedule.noOneScheduled}</p>
            ) : (
                day.groups.map((group) => <Shift key={group.periodId ?? "custom"} group={group} userId={userId} />)
            )}
        </div>
    );
}
