import { AlertCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import type { Dictionary } from "@/i18n/dictionaries";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

/**
 * What both error boundaries show. Takes its dictionary because global-error replaces the root
 * layout and so has no LocaleProvider. The way back is a plain link: a full load, so whatever
 * state crashed the page isn't carried along.
 */
export function PageError({ t, onRetry }: { t: Dictionary; onRetry: () => void }) {
    return (
        <Empty>
            <title>{`${t.common.pageError.title} · ${t.common.appName}`}</title>
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <AlertCircleIcon />
                </EmptyMedia>
                <h1 className="text-xl font-semibold">{t.common.pageError.title}</h1>
                <EmptyDescription role="alert">{t.common.pageError.description}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center">
                <Button onClick={onRetry} className={TOUCH_HEIGHT}>
                    {t.common.pageError.retry}
                </Button>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose, see above */}
                <a href="/" className={cn(buttonVariants({ variant: "outline" }), TOUCH_HEIGHT)}>
                    {t.common.backToStart}
                </a>
            </EmptyContent>
        </Empty>
    );
}
