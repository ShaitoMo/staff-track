import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountMenu } from "@/components/layout/account-menu";
import { BackButton } from "@/components/layout/back-button";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { SessionEndedNotice } from "@/components/layout/session-ended-notice";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { StaffNav, StaffTabBar } from "@/components/layout/staff-nav";
import { getI18n } from "@/i18n/server";
import { localText } from "@/lib/bilingual";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { MANAGER_ROLE, OWNER_ROLE } from "@/lib/rbac";
import { getBranchPreference, getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import { SafeUser } from "@/types/user";

/**
 * The shell. Owners and managers: a top bar with the branch every page follows, and a left bar of
 * sections (a slide-out menu below `lg`). Staff: no left bar — top-bar links from `md`, a bottom tab
 * bar on a phone. The name and branches are a nicety: if either read fails, the bar falls back to
 * the role and an empty switcher rather than taking the page down.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
    const session = await getSession();

    if (!session) {
        redirect("/login");
    }

    const canManage = session.role === OWNER_ROLE || session.role === MANAGER_ROLE;
    const isOwner = session.role === OWNER_ROLE;
    const [userResult, branchesResult, preference, roles] = await Promise.all([
        fetchApi<SafeUser>(`/api/users/${session.userId}`).then(
            (user) => user,
            () => null,
        ),
        canManage
            ? fetchLocalized<Branch>("/api/branches").then(
                  (branches) => branches,
                  () => [],
              )
            : Promise.resolve([]),
        getBranchPreference(),
        fetchApi<Role[]>("/api/roles").catch((): Role[] => []),
    ]);
    const { t, locale } = await getI18n();
    const roleLabel = localText(session.role, roles.find((role) => role.name === session.role)?.nameAr ?? null, locale);
    const branches = branchesResult.map(({ branchId, name }) => ({ branchId, name }));

    return (
        <div className="flex min-h-screen flex-col">
            {/* the first Tab stop: past the switcher, the left bar and the account menu, straight to the page */}
            <a
                href="#main"
                className="sr-only rounded-md bg-card px-3 py-2 text-sm font-medium text-primary ring-1 ring-foreground/10 focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50"
            >
                {t.layout.skipToContent}
            </a>
            <header
                className={cn(
                    // Card, a step up from the Paper page, so the bar reads as its own band (no shadow: flat by default)
                    "sticky top-0 z-30 flex h-14 shrink-0 items-center border-b border-border bg-card print:hidden",
                    // the dark column runs unbroken past the top bar, so its light rule stops where the column starts
                    canManage && "lg:border-b-0 rtl:lg:bg-sidebar",
                )}
            >
                {/* on a wide screen the brand tops the dark left bar, so the switcher starts where the page area does */}
                <div
                    className={cn(
                        "flex h-full shrink-0 items-center gap-1 pe-3",
                        canManage
                            ? "ps-2 lg:w-56 lg:bg-sidebar lg:ps-5 lg:text-sidebar-foreground"
                            : "ps-4 lg:ps-6",
                    )}
                >
                    {canManage ? (
                        <div className="lg:hidden">
                            <MobileNav isOwner={isOwner} />
                        </div>
                    ) : null}
                    <Link href="/" className="text-base font-semibold whitespace-nowrap">
                        {t.common.appName}
                    </Link>
                </div>
                <div className={cn("flex h-full min-w-0 flex-1 items-center gap-3 pe-2 lg:px-6", canManage && "lg:border-b lg:border-border lg:bg-card")}>
                    {canManage ? (
                        <Suspense>
                            <BranchSwitcher branches={branches} preference={preference} />
                        </Suspense>
                    ) : (
                        <StaffNav />
                    )}
                    <div className="ms-auto shrink-0">
                        <AccountMenu userId={session.userId} name={userResult?.name ?? null} role={roleLabel} />
                    </div>
                </div>
            </header>
            <div className="flex flex-1">
                {canManage ? (
                    <aside data-nav-bar className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto bg-sidebar sidebar-scrollbar px-3 py-[clamp(0.5rem,1.6dvh,1.25rem)] text-sidebar-foreground lg:block print:hidden">
                        <SidebarNav isOwner={isOwner} />
                    </aside>
                ) : null}
                {/* staff pages leave room for the tab bar (64px plus the home indicator) on a phone */}
                <div className="flex min-w-0 flex-1 flex-col">
                    {/* in the page column, so it sticks under the top bar without covering the left bar */}
                    <OfflineBanner />
                    <main id="main" tabIndex={-1} className={cn("min-w-0 flex-1 px-4 py-6 lg:px-6 print:p-0", !canManage && "pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6")}>
                        {/* one centred column for every page, phone-shaped for staff below `lg`; a page whose root sets data-page-width="full" keeps the whole width */}
                        <div className={cn("mx-auto w-full has-data-[page-width=full]:max-w-none", canManage ? "max-w-7xl" : "max-w-2xl lg:max-w-7xl")}>
                            <Suspense>
                                <BackButton followsSwitcher={canManage} />
                            </Suspense>
                            {children}
                        </div>
                    </main>
                </div>
            </div>
            {canManage ? null : <StaffTabBar />}
            <SessionEndedNotice />
        </div>
    );
}
