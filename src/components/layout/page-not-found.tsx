import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { getDictionary } from "@/i18n/server";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";

/** What both not-found pages show, inside the shell and out of it. */
export async function PageNotFound() {
    const t = await getDictionary();

    return (
        <Empty>
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <SearchXIcon />
                </EmptyMedia>
                <h1 className="text-xl font-semibold">{t.common.notFound.title}</h1>
                <EmptyDescription>{t.common.notFound.description}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
                <Link href="/" className={cn(buttonVariants(), TOUCH_HEIGHT)}>
                    {t.common.backToStart}
                </Link>
            </EmptyContent>
        </Empty>
    );
}
