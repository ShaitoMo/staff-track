import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuditFilters } from "@/components/audit/audit-filters";
import { AuditCards, AuditTable } from "@/components/audit/audit-table";
import { ShowAllBranchesButton } from "@/components/audit/show-all-branches-button";
import { AccessMessage } from "@/components/layout/access-message";
import { PageNav, pageHref } from "@/components/layout/page-nav";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { getDictionary, getI18n } from "@/i18n/server";
import { fetchApi, fetchLocalized } from "@/lib/api-server";
import { auditHref, describeFilters, FAILED_SIGN_INS, formatFilterDate, hasReversedDates, type AuditFilterValues } from "@/lib/audit-filters";
import { buildAuditRow, hasNoBranch } from "@/lib/audit-rows";
import { machineDayOf } from "@/lib/machine-time";
import { OWNER_ROLE } from "@/lib/rbac";
import { getSelectedBranchId, getSession } from "@/lib/session";
import { TOUCH_HEIGHT } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { AuditQuerySchema, type AuditPage } from "@/types/audit";
import { toDateOnlyString } from "@/types/date-only";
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
        user: shape.userId.safeParse(user).success ? user : undefined,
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
    const [params, session, { t }] = await Promise.all([searchParams, getSession(), getI18n()]);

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

    // the wrong way round they match nothing, and "nothing was recorded" would be a false answer
    const reversed = hasReversedDates(values);
    const log = reversed ? null : await fetchApi<AuditPage>(`/api/audit?${new URLSearchParams(toQuery({
        userId: values.user,
        action: values.action,
        branchId,
        from: values.from,
        to: values.to,
        page,
    }))}`);
    const query = toQuery({ ...values, branch: params.branch });
    const people = users
        .map(({ userId, name }) => ({ userId, name }))
        .toSorted((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="flex flex-col gap-4">
            <h1 className="text-xl font-semibold">{t.audit.title}</h1>
            <p className="max-w-2xl text-sm text-muted-foreground">{t.audit.intro}</p>
            {/* keyed so the fields follow the address after a link or Back, not what was last picked */}
            <AuditFilters key={JSON.stringify(values)} values={values} users={people} today={toDateOnlyString(machineDayOf(new Date()))} />
            {log === null ? <ReversedDates values={values} /> : (
                <>
                    {selected ? (
                        <p className="max-w-3xl text-sm text-muted-foreground">
                            {ignoresBranch ? t.audit.allBranchesShown : t.audit.onlyBranch(selected.name)}
                        </p>
                    ) : null}
                    {log.items.length > 0 ? (
                        <Entries log={log} values={values} query={query} />
                    ) : log.page > 1 ? (
                        <PastTheEnd query={query} />
                    ) : (
                        <NoEntries
                            values={values}
                            branch={branchId === undefined ? undefined : selected?.name}
                            user={people.find((person) => String(person.userId) === values.user)?.name}
                        />
                    )}
                </>
            )}
        </div>
    );
}

const ACTION_LINK = cn(buttonVariants({ variant: "outline", size: "sm" }), TOUCH_HEIGHT);

async function Entries({ log, values, query }: { log: AuditPage; values: AuditFilterValues; query: Record<string, string> }) {
    const { t, locale } = await getI18n();
    const rows = log.items.map((entry) => buildAuditRow(entry, t, locale));
    const failedSignIns = values.action === FAILED_SIGN_INS;

    return (
        <>
            <p className="text-sm text-muted-foreground">{t.audit.entries(log.total)}</p>
            <AuditTable rows={rows} failedSignIns={failedSignIns} />
            <AuditCards rows={rows} failedSignIns={failedSignIns} />
            <PageNav basePath="/audit" query={query} page={log.page} pages={Math.ceil(log.total / log.limit)} />
        </>
    );
}

function Message({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
    return (
        <Empty>
            <EmptyHeader>
                <EmptyTitle>{title}</EmptyTitle>
                <EmptyDescription>{description}</EmptyDescription>
            </EmptyHeader>
            {children ? <EmptyContent className="flex-row flex-wrap justify-center">{children}</EmptyContent> : null}
        </Empty>
    );
}

async function ReversedDates({ values }: { values: AuditFilterValues }) {
    const { t, locale } = await getI18n();
    const { from = "", to = "" } = values;

    return (
        <Message title={t.audit.reversedDates} description={t.audit.reversedDatesDescription(formatFilterDate(from, locale), formatFilterDate(to, locale))}>
            <Link href={auditHref({ ...values, from: to, to: from })} className={ACTION_LINK}>{t.audit.swapDates}</Link>
        </Message>
    );
}

async function PastTheEnd({ query }: { query: Record<string, string> }) {
    const t = await getDictionary();

    return (
        <Message title={t.audit.noMatches} description={t.common.pagination.pastTheEnd}>
            <Link href={pageHref("/audit", query, 1)} className={ACTION_LINK}>{t.common.pagination.backToFirst}</Link>
        </Message>
    );
}

/** Says what the list was narrowed by, so an empty one isn't read as "nothing happened", and offers a way out of each. */
async function NoEntries({ values, branch, user }: { values: AuditFilterValues; branch?: string; user?: string }) {
    const { t, locale } = await getI18n();
    const filters = describeFilters(values, { branch, user }, { t, locale });

    if (filters === "") {
        return <Message title={t.audit.noneYet} description={t.audit.noneYetDescription} />;
    }

    const isFiltered = Object.values(values).some((value) => value !== undefined);

    return (
        <Message title={t.audit.noMatches} description={t.audit.noMatchesDescription(filters)}>
            {isFiltered ? <Link href="/audit" className={ACTION_LINK}>{t.audit.clearFilters}</Link> : null}
            {branch !== undefined ? <ShowAllBranchesButton href={auditHref(values)} /> : null}
        </Message>
    );
}
