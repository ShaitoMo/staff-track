import type { Metadata } from "next";
import Link from "next/link";
import { AuditFilters, type AuditFilterValues } from "@/components/audit/audit-filters";
import { AuditCards, AuditTable } from "@/components/audit/audit-table";
import { AccessMessage } from "@/components/layout/access-message";
import { PageNav, pageHref } from "@/components/layout/page-nav";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { getDictionary, getI18n } from "@/i18n/server";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { buildAuditRow, hasNoBranch } from "@/lib/audit-rows";
import { OWNER_ROLE } from "@/lib/rbac";
import { getSelectedBranchId, getSession } from "@/lib/session";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { AuditQuerySchema, type AuditPage } from "@/types/audit";
import type { Branch } from "@/types/branch";
import type { SafeUser } from "@/types/user";

type SearchParams = Partial<Record<"user" | "action" | "from" | "to" | "page" | "branch", string>>;

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).audit.title };
}

/** The chosen filters by the API's own rules: one it would refuse, or left blank, is dropped rather than an error. */
function readFilters({ user, action, from, to, page }: SearchParams): { values: AuditFilterValues; page: number } {
    const { shape } = AuditQuerySchema;
    const values = {
        user: shape.user_id.safeParse(user).success ? user : undefined,
        action: shape.action.safeParse(action).data,
        from: shape.from.safeParse(from).success ? from : undefined,
        to: shape.to.safeParse(to).success ? to : undefined,
    };
    return { values, page: shape.page.safeParse(page).data ?? 1 };
}

/** Drops the params that aren't set. */
function toQuery(params: Record<string, string | number | undefined>): Record<string, string> {
    return Object.fromEntries(Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])));
}

/** Who did what and when, newest first. Owner only, and read-only. */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const [params, session, { t, locale }] = await Promise.all([searchParams, getSession(), getI18n()]);

    if (session?.role !== OWNER_ROLE) {
        return <AccessMessage title={t.audit.title} message={t.audit.noAccess} />;
    }

    const { values, page } = readFilters(params);
    const [branches, users] = await Promise.all([fetchLocalized<Branch>("/api/branches"), fetchApi<SafeUser[]>("/api/users")]);
    const selectedId = await getSelectedBranchId(params.branch, branches);
    // with a single branch it is always "selected", and narrowing to it would only hide what has no branch
    const selected = branches.length > 1 ? branches.find((branch) => branch.branchId === selectedId) : undefined;
    const ignoresBranch = values.action !== undefined && hasNoBranch(values.action);
    const branchId = ignoresBranch ? undefined : selected?.branchId;

    const log = await fetchApi<AuditPage>(`/api/audit?${new URLSearchParams(toQuery({
        user_id: values.user,
        action: values.action,
        branch_id: branchId,
        from: values.from,
        to: values.to,
        page,
    }))}`);

    const rows = log.items.map((entry) => buildAuditRow(entry, t, locale));
    const query = toQuery({ ...values, branch: params.branch });
    const isNarrowed = branchId !== undefined || Object.keys(toQuery({ ...values })).length > 0;
    const people = users
        .map(({ userId, name }) => ({ userId, name }))
        .toSorted((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="flex flex-col gap-4">
            <h1 className="text-xl font-semibold">{t.audit.title}</h1>
            <p className="max-w-2xl text-sm text-muted-foreground">{t.audit.intro}</p>
            {/* keyed so the fields follow the address after a link or Back, not what was last picked */}
            <AuditFilters key={JSON.stringify(values)} values={values} users={people} />
            {selected ? (
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {ignoresBranch ? t.audit.allBranchesShown : t.audit.onlyBranch(selected.name)}
                </p>
            ) : null}
            {rows.length > 0 ? (
                <>
                    <p className="text-sm text-muted-foreground">{t.audit.entries(log.total)}</p>
                    <AuditTable rows={rows} />
                    <AuditCards rows={rows} />
                    <PageNav basePath="/audit" query={query} page={log.page} pages={Math.ceil(log.total / log.limit)} />
                </>
            ) : (
                <Empty>
                    <EmptyHeader>
                        <EmptyTitle>{isNarrowed || log.page > 1 ? t.audit.noMatches : t.audit.noneYet}</EmptyTitle>
                        <EmptyDescription>
                            {log.page > 1 ? t.common.pagination.pastTheEnd : isNarrowed ? t.audit.noMatchesDescription : t.audit.noneYetDescription}
                        </EmptyDescription>
                    </EmptyHeader>
                    {log.page > 1 ? (
                        <EmptyContent>
                            <Link href={pageHref("/audit", query, 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), TOUCH_HEIGHT)}>
                                {t.common.pagination.backToFirst}
                            </Link>
                        </EmptyContent>
                    ) : null}
                </Empty>
            )}
        </div>
    );
}
