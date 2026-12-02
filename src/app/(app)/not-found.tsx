import { PageNotFound } from "@/components/layout/page-not-found";
import { getDictionary } from "@/i18n/server";

/** A page that called notFound(), such as a guide section that's gone: the shell around it stays. */
export default async function AppNotFound() {
    const t = await getDictionary();

    return (
        <>
            <title>{`${t.common.notFound.title} · ${t.common.appName}`}</title>
            <PageNotFound />
        </>
    );
}
