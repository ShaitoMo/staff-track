import type { Metadata } from "next";
import { CloudOffIcon } from "lucide-react";
import { ReloadButton } from "@/components/layout/reload-button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { getDictionary } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).common.sessionUnavailable.title };
}

/**
 * What src/proxy.ts shows, under the page's own URL, when the session couldn't be renewed because the
 * server didn't answer. Outside the shell, which would need that session. Try again reloads that URL.
 */
export default async function SessionUnavailablePage() {
    const t = await getDictionary();

    return (
        <main className="flex min-h-screen flex-col">
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <CloudOffIcon />
                    </EmptyMedia>
                    <h1 className="text-xl font-semibold">{t.common.sessionUnavailable.title}</h1>
                    <EmptyDescription role="alert">{t.common.sessionUnavailable.description}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    <ReloadButton>{t.common.pageError.retry}</ReloadButton>
                </EmptyContent>
            </Empty>
        </main>
    );
}
