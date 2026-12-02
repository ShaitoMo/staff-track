import type { Metadata } from "next";
import { LocaleProvider } from "@/i18n/client";
import { dirOf } from "@/i18n/locales";
import { getDictionary, getLocale } from "@/i18n/server";
import { fontVariables } from "./root-fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    // each page names itself, so a screen reader announces the page and tabs can be told apart (WCAG 2.4.2)
    title: { default: t.common.appName, template: `%s · ${t.common.appName}` },
    description: t.common.appDescription,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      dir={dirOf(locale)}
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
