import type { Metadata } from "next";
import { PageNotFound } from "@/components/layout/page-not-found";
import { getDictionary } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).common.notFound.title };
}

/** Any URL with no page. Outside the shell, so it brings its own main. */
export default function NotFound() {
    return (
        <main className="flex min-h-screen flex-col">
            <PageNotFound />
        </main>
    );
}
