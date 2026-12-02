"use client";

import { useEffect, useSyncExternalStore } from "react";
import { PageError } from "@/components/layout/page-error";
import { dictionaries } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE, dirOf, isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/locales";
import "./globals.css";

const neverChanges = () => () => {};

function localeFromCookie(): Locale {
    const pair = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${LOCALE_COOKIE}=`));
    const value = pair?.slice(LOCALE_COOKIE.length + 1);
    return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** The last resort, when a layout itself crashed: replaces the root layout, so it reads the locale cookie itself. */
export default function GlobalError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
    const locale = useSyncExternalStore(neverChanges, localeFromCookie, () => DEFAULT_LOCALE);
    const t = dictionaries[locale];

    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <html lang={locale} dir={dirOf(locale)} className="h-full antialiased">
            <body className="flex min-h-full flex-col">
                <title>{`${t.common.pageError.title} · ${t.common.appName}`}</title>
                <main className="flex min-h-screen flex-col">
                    <PageError t={t} onRetry={unstable_retry} />
                </main>
            </body>
        </html>
    );
}
