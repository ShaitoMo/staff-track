import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { LinkPending } from "@/components/profile/link-pending";
import { buttonVariants } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { formatMonth } from "@/lib/coverage-rows";
import { addMonths } from "@/lib/profile-record";
import { TOUCH_HEIGHT, TOUCH_SIZE } from "@/lib/touch";
import { cn } from "@/lib/utils";

/** ‹ December 2026 ›, and a way back to this month. */
export async function MonthBar({ month, thisMonth, href }: { month: string; thisMonth: string; href: (month: string) => string }) {
    const { t, locale } = await getI18n();
    const arrow = cn(buttonVariants({ variant: "outline", size: "icon-sm" }), TOUCH_SIZE);

    return (
        <div className="flex flex-wrap items-center gap-1">
            {month !== thisMonth ? (
                <Link href={href(thisMonth)} scroll={false} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "me-1", TOUCH_HEIGHT)}>
                    {t.profile.backToThisMonth}
                </Link>
            ) : null}
            <Link href={href(addMonths(month, -1))} scroll={false} aria-label={t.profile.previousMonth} className={arrow}>
                <LinkPending><ChevronLeftIcon className="rtl:rotate-180" /></LinkPending>
            </Link>
            <span className="min-w-32 px-1 text-center text-sm font-medium tabular-nums">{formatMonth(month, locale)}</span>
            <Link href={href(addMonths(month, 1))} scroll={false} aria-label={t.profile.nextMonth} className={arrow}>
                <LinkPending><ChevronRightIcon className="rtl:rotate-180" /></LinkPending>
            </Link>
        </div>
    );
}
