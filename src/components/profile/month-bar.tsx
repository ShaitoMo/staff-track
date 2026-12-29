import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { formatMonth } from "@/lib/coverage-rows";
import { shiftMonth } from "@/lib/employee-record";
import { CHOSEN } from "@/lib/selection";
import { TOUCH_HEIGHT, TOUCH_SIZE } from "@/lib/touch";
import { cn } from "@/lib/utils";

/** ‹ December 2026 ›, a way back to this month, and Everything | Problems only. */
export async function MonthBar({
    basePath,
    month,
    thisMonth,
    problemsOnly,
}: {
    basePath: string;
    month: string;
    thisMonth: string;
    problemsOnly: boolean;
}) {
    const { t, locale } = await getI18n();
    const href = (to: string, problems = problemsOnly) =>
        `${basePath}?${new URLSearchParams({ month: to, ...(problems ? { show: "problems" } : {}) })}`;
    const arrow = cn(buttonVariants({ variant: "outline", size: "icon-sm" }), TOUCH_SIZE);

    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1">
                <Link href={href(shiftMonth(month, -1))} scroll={false} aria-label={t.profile.previousMonth} className={arrow}>
                    <ChevronLeftIcon className="rtl:rotate-180" />
                </Link>
                <h2 className="min-w-32 px-1 text-center text-sm font-medium tabular-nums">{formatMonth(month, locale)}</h2>
                <Link href={href(shiftMonth(month, 1))} scroll={false} aria-label={t.profile.nextMonth} className={arrow}>
                    <ChevronRightIcon className="rtl:rotate-180" />
                </Link>
                {month === thisMonth ? (
                    <span className="ms-2 text-xs text-muted-foreground">{t.profile.thisMonth}</span>
                ) : (
                    <Link
                        href={href(thisMonth)}
                        scroll={false}
                        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "ms-1", TOUCH_HEIGHT)}
                    >
                        {t.profile.backToThisMonth}
                    </Link>
                )}
            </div>
            <nav aria-label={t.profile.showLabel} className="flex items-center gap-1">
                {[false, true].map((problems) => (
                    <Link
                        key={String(problems)}
                        href={href(month, problems)}
                        scroll={false}
                        aria-current={problems === problemsOnly ? "page" : undefined}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }), TOUCH_HEIGHT, problems === problemsOnly && CHOSEN)}
                    >
                        {problems ? t.profile.problemsOnly : t.profile.everything}
                    </Link>
                ))}
            </nav>
        </div>
    );
}
