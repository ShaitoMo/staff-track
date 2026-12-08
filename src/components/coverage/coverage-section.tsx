import { AlertCircleIcon } from "lucide-react";
import { RequirementsGrid } from "@/components/coverage/requirements-grid";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { getDictionary } from "@/i18n/server";
import { ApiError } from "@/lib/api-client";
import { fetchApi } from "@/lib/api-server";
import { buildRequirementGrid, sortPeriods } from "@/lib/coverage-rows";
import { CoverageRequirementView } from "@/types/coverage-requirement";
import { Role } from "@/types/role";
import { ShiftPeriodView } from "@/types/shift-period";

export async function CoverageSection({ branchId, roles }: { branchId: number; roles: Role[] }) {
    const t = await getDictionary();
    let requirements: CoverageRequirementView[];
    let periods: ShiftPeriodView[];

    try {
        [requirements, periods] = await Promise.all([
            fetchApi<CoverageRequirementView[]>(`/api/coverage-requirements?branchId=${branchId}`),
            fetchApi<ShiftPeriodView[]>(`/api/periods?branchId=${branchId}`),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
            return (
                <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{t.coverage.noBranchAccess}</AlertDescription>
                </Alert>
            );
        }
        throw error;
    }

    const sortedPeriods = sortPeriods(periods);

    if (sortedPeriods.length === 0 || roles.length === 0) {
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyTitle>{t.coverage.nothingToSet}</EmptyTitle>
                    <EmptyDescription>{t.coverage.nothingToSetDescription}</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">{t.coverage.perPeriod}</h3>
            <RequirementsGrid
                branchId={branchId}
                periods={sortedPeriods.map(({ periodId, name, defaultStart, defaultEnd }) => ({
                    periodId,
                    name,
                    defaultStart,
                    defaultEnd,
                }))}
                rows={buildRequirementGrid(roles, sortedPeriods, requirements)}
            />
            <p className="text-xs text-muted-foreground">{t.coverage.blankHint}</p>
        </div>
    );
}
