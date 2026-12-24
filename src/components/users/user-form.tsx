"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { DiscardLink, FormAlerts, FormCard, FormFooter, FormSection } from "@/components/layout/form-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { ApiError } from "@/lib/api-client";
import { translateError } from "@/lib/error-messages";
import { createUser, linkUserBranch, unlinkUserBranch, updateUser } from "@/lib/api/users";
import { BranchLinkInput, diffBranchLinks, linksAfterSave } from "@/lib/branch-link-diff";
import { isUserFormValid, UserFormErrors, validateUserForm } from "@/lib/user-form-validation";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";
import type { UpdateUserInput } from "@/types/user";

interface UserFormProps {
    mode: "create" | "edit";
    userId?: number;
    roles: Role[];
    branches: Branch[];
    canEditRoleAndStatus: boolean;
    initialValues?: {
        name: string;
        phone: string;
        roleIds: number[];
        isActive: boolean;
        branchLinks: BranchLinkInput[];
    };
}

/** Wire paths of the fields this form shows, onto its own error keys. */
const USER_FIELDS = { name: "name", phone: "phone", password: "password", roleIds: "roleIds" } as const satisfies Record<string, keyof UserFormErrors>;

interface BranchSelection {
    selected: boolean;
    machineEmployeeId: string;
}

/** Same members, any order. */
function sameIds(a: number[], b: number[]): boolean {
    return a.length === b.length && a.every((id) => b.includes(id));
}

export function UserForm({ mode, userId, roles, branches, canEditRoleAndStatus, initialValues }: UserFormProps) {
    const router = useRouter();
    const [name, setName] = useState(initialValues?.name ?? "");
    const [phone, setPhone] = useState(initialValues?.phone ?? "");
    const [password, setPassword] = useState("");
    // every role ticked is equal; the server works out which one decides access
    const [roleIds, setRoleIds] = useState<number[]>(initialValues?.roleIds ?? []);
    const [isActive, setIsActive] = useState(initialValues?.isActive ?? true);
    // what the server holds: a save can go through and still keep this form open when a branch link fails
    const [saved, setSaved] = useState({ name, phone, roleIds, isActive, branchLinks: initialValues?.branchLinks ?? [] });
    const [branchSelections, setBranchSelections] = useState<Record<number, BranchSelection>>(() => {
        const initial: Record<number, BranchSelection> = {};
        for (const link of initialValues?.branchLinks ?? []) {
            initial[link.branchId] = { selected: true, machineEmployeeId: link.machineEmployeeId ?? "" };
        }
        return initial;
    });

    const [errors, setErrors] = useState<UserFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [branchWarnings, setBranchWarnings] = useState<string[]>([]);
    const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
    const [pending, startTransition] = useTransition();
    const t = useT();
    const selectedBranchCount = branches.filter((branch) => branchSelections[branch.branchId]?.selected).length;
    // only ticked branches count, so ticking one and unticking it again leaves the form clean
    const linkChanges = diffBranchLinks(
        saved.branchLinks,
        Object.entries(branchSelections)
            .filter(([, selection]) => selection.selected)
            .map(([branchId, { machineEmployeeId }]) => ({ branchId: Number(branchId), machineEmployeeId })),
    );
    const dirty =
        name !== saved.name || phone !== saved.phone || password !== "" || isActive !== saved.isActive ||
        !sameIds(roleIds, saved.roleIds) || Object.values(linkChanges).some((changes) => changes.length > 0);

    function toggleRole(id: number, selected: boolean) {
        setRoleIds((prev) => (selected ? [...prev, id] : prev.filter((ticked) => ticked !== id)));
    }

    function toggleAllBranches(selected: boolean) {
        setBranchSelections((prev) => {
            const next = { ...prev };
            for (const branch of branches) {
                next[branch.branchId] = { selected, machineEmployeeId: prev[branch.branchId]?.machineEmployeeId ?? "" };
            }
            return next;
        });
    }

    function toggleBranch(branchId: number, selected: boolean) {
        setBranchSelections((prev) => ({
            ...prev,
            [branchId]: { selected, machineEmployeeId: prev[branchId]?.machineEmployeeId ?? "" },
        }));
    }

    function setMachineEmployeeId(branchId: number, value: string) {
        setBranchSelections((prev) => ({
            ...prev,
            [branchId]: { selected: prev[branchId]?.selected ?? false, machineEmployeeId: value },
        }));
    }

    function selectedBranchLinks(): BranchLinkInput[] {
        return branches
            .filter((branch) => branchSelections[branch.branchId]?.selected)
            .map((branch) => ({
                branchId: branch.branchId,
                machineEmployeeId: branchSelections[branch.branchId]?.machineEmployeeId || undefined,
            }));
    }

    async function applyBranchDiff(userIdForLinks: number): Promise<{ branchId: number; message: string }[]> {
        const diff = diffBranchLinks(saved.branchLinks, selectedBranchLinks());
        const warnings: { branchId: number; message: string }[] = [];

        const removeIds = [...diff.toRemove, ...diff.toUpdate.map((link) => link.branchId)];
        const removeResults = await Promise.allSettled(
            removeIds.map((branchId) => unlinkUserBranch(userIdForLinks, branchId)),
        );
        removeResults.forEach((result, index) => {
            if (result.status === "rejected") {
                const branchName = branches.find((b) => b.branchId === removeIds[index])?.name ?? t.users.fallbackBranch(removeIds[index]);
                warnings.push({ branchId: removeIds[index], message: t.users.couldNotRemove(branchName) });
            }
        });

        const addLinks = [...diff.toAdd, ...diff.toUpdate];
        const addResults = await Promise.allSettled(
            addLinks.map((link) => linkUserBranch({ userId: userIdForLinks, ...link })),
        );
        addResults.forEach((result, index) => {
            if (result.status === "fulfilled") return;
            const branchName = branches.find((b) => b.branchId === addLinks[index].branchId)?.name ?? t.users.fallbackBranch(addLinks[index].branchId);
            const reason = result.reason instanceof ApiError ? translateError(result.reason, t.errors).formMessage : null;
            warnings.push({ branchId: addLinks[index].branchId, message: t.users.couldNotLink(branchName, reason) });
        });

        const removed = removeIds.filter((_, index) => removeResults[index].status === "fulfilled");
        const added = addLinks.filter((_, index) => addResults[index].status === "fulfilled");
        setSaved((prev) => ({ ...prev, branchLinks: linksAfterSave(prev.branchLinks, removed, added) }));
        return warnings;
    }

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);
        setBranchWarnings([]);

        const validationErrors = validateUserForm(
            { name, phone, password, roleIds },
            { requirePassword: mode === "create" },
            t.users.errors,
        );
        setErrors(validationErrors);
        if (!isUserFormValid(validationErrors)) return;

        // deactivating locks the person out, so saving it asks first
        if (mode === "edit" && canEditRoleAndStatus && saved.isActive && !isActive) {
            setConfirmingDeactivate(true);
            return;
        }
        save();
    }

    function save() {
        setConfirmingDeactivate(false);
        startTransition(async () => {
            try {
                if (mode === "create") {
                    const created = await createUser({ name, phone, password, roleIds });
                    const warnings = await applyBranchDiff(created.userId);
                    if (warnings.length > 0) {
                        // The user now exists, so staying on the create form would make a retry
                        // re-create them. The edit page loads the links that did go through.
                        const failedIds = [...new Set(warnings.map((warning) => warning.branchId))].join(",");
                        router.replace(`/users/${created.userId}/edit?branch_warning=${failedIds}`);
                        return;
                    }

                    router.push("/users");
                    router.refresh();
                    return;
                }

                // Edit mode.
                const patch: UpdateUserInput = {};
                if (name !== saved.name) patch.name = name;
                if (phone !== saved.phone) patch.phone = phone;
                if (canEditRoleAndStatus && !sameIds(roleIds, saved.roleIds)) patch.roleIds = roleIds;
                if (canEditRoleAndStatus && isActive !== saved.isActive) patch.isActive = isActive;

                if (Object.keys(patch).length > 0) {
                    await updateUser(userId!, patch);
                    setSaved((prev) => ({ ...prev, name, phone, roleIds, isActive }));
                }

                const warnings = await applyBranchDiff(userId!);
                if (warnings.length > 0) {
                    setBranchWarnings(warnings.map((warning) => warning.message));
                    return;
                }

                router.push("/users");
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, USER_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    return (
        <FormCard onSubmit={handleSubmit} dirty={dirty && !pending} className="max-w-5xl">
            {submitError || branchWarnings.length > 0 ? (
                <FormAlerts>
                    {submitError && (
                        <Alert variant="destructive">
                            <AlertCircleIcon />
                            <AlertDescription>{submitError}</AlertDescription>
                        </Alert>
                    )}
                    {branchWarnings.length > 0 && (
                        <Alert variant="destructive">
                            <AlertCircleIcon />
                            <AlertDescription>
                                {t.users.savedButBranches}
                                <ul className="ms-4 list-disc">
                                    {branchWarnings.map((warning) => (
                                        <li key={warning}>{warning}</li>
                                    ))}
                                </ul>
                            </AlertDescription>
                        </Alert>
                    )}
                </FormAlerts>
            ) : null}

            <FormSection legend={t.users.person} className="sm:grid-cols-2 lg:grid-cols-3">
                <Field data-invalid={!!errors.name || undefined}>
                    <FieldLabel htmlFor="name">{t.setup.name}</FieldLabel>
                    <Input id="name" value={name} disabled={pending} onChange={(e) => setName(e.target.value)} />
                    <FieldError>{errors.name}</FieldError>
                </Field>

                <Field data-invalid={!!errors.phone || undefined}>
                    <FieldLabel htmlFor="phone">{t.users.phone}</FieldLabel>
                    <Input id="phone" type="tel" dir="ltr" autoComplete="off" value={phone} disabled={pending} onChange={(e) => setPhone(e.target.value)} />
                    <FieldError>{errors.phone}</FieldError>
                </Field>

                {mode === "create" && (
                    <Field data-invalid={!!errors.password || undefined}>
                        <FieldLabel htmlFor="password">{t.users.password}</FieldLabel>
                        <Input
                            id="password"
                            type="password"
                            autoComplete="new-password"
                            value={password}
                            disabled={pending}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <FieldError>{errors.password}</FieldError>
                    </Field>
                )}
            </FormSection>

            <FormSection legend={t.users.access} className="sm:grid-cols-2 lg:grid-cols-3">
                <FieldSet data-invalid={!!errors.roleIds || undefined} className="col-span-full">
                    <FieldLegend variant="label">{t.users.roles}</FieldLegend>
                    <FieldDescription>{t.users.rolesHint}</FieldDescription>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {roles.map((role) => (
                            <Field key={role.roleId} orientation="horizontal" className="w-auto">
                                <Checkbox
                                    id={`role-${role.roleId}`}
                                    checked={roleIds.includes(role.roleId)}
                                    disabled={pending || (mode === "edit" && !canEditRoleAndStatus)}
                                    onCheckedChange={(checked) => toggleRole(role.roleId, checked === true)}
                                />
                                <FieldLabel htmlFor={`role-${role.roleId}`} className="font-normal capitalize">
                                    <bdi>{role.name}</bdi>
                                </FieldLabel>
                            </Field>
                        ))}
                    </div>
                    {roles.length === 0 ? <FieldDescription><Link href="/roles" className="font-medium text-primary underline-offset-4 hover:underline">{t.users.createRoleFirst}</Link></FieldDescription> : null}
                    <FieldError>{errors.roleIds}</FieldError>
                </FieldSet>

                {mode === "edit" && (
                    <Field orientation="horizontal" className="col-span-full">
                        <Checkbox
                            id="isActive"
                            checked={isActive}
                            disabled={pending || !canEditRoleAndStatus}
                            onCheckedChange={(checked) => setIsActive(checked === true)}
                        />
                        <FieldLabel htmlFor="isActive" className="font-normal">{t.setup.active}</FieldLabel>
                    </Field>
                )}
            </FormSection>

            {/* a branch's machine ID sits on its own row, beside it, once the branch is ticked */}
            <FormSection legend={t.users.branches} className="gap-y-3">
                {branches.length === 0 ? <p className="text-sm"><Link href="/branches/new" className="font-medium text-primary underline-offset-4 hover:underline">{t.users.createBranchFirst}</Link></p> : null}
                {/* ticks or clears every branch at once; shows a dash when only some are ticked */}
                {branches.length > 1 && (
                    <Field orientation="horizontal" className="min-h-8 border-b border-border pb-3">
                        <Checkbox
                            id="branch-all"
                            checked={selectedBranchCount === branches.length}
                            indeterminate={selectedBranchCount > 0 && selectedBranchCount < branches.length}
                            disabled={pending}
                            onCheckedChange={(checked) => toggleAllBranches(checked === true)}
                        />
                        <FieldLabel htmlFor="branch-all">{t.common.allBranches}</FieldLabel>
                    </Field>
                )}
                {branches.map((branch) => {
                    const selection = branchSelections[branch.branchId];
                    return (
                        <div key={branch.branchId} className="grid min-h-8 items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,18rem)]">
                            <Field orientation="horizontal">
                                <Checkbox
                                    id={`branch-${branch.branchId}`}
                                    checked={selection?.selected ?? false}
                                    disabled={pending}
                                    onCheckedChange={(checked) => toggleBranch(branch.branchId, checked === true)}
                                />
                                <FieldLabel htmlFor={`branch-${branch.branchId}`} className="font-normal">
                                    <bdi>{branch.name}</bdi>
                                </FieldLabel>
                            </Field>
                            {selection?.selected && (
                                <Input
                                    aria-label={t.users.machineIdAt(branch.name)}
                                    placeholder={t.users.machineIdPlaceholder}
                                    value={selection.machineEmployeeId}
                                    disabled={pending}
                                    onChange={(e) => setMachineEmployeeId(branch.branchId, e.target.value)}
                                    className="ms-6 w-auto sm:ms-0"
                                />
                            )}
                        </div>
                    );
                })}
            </FormSection>

            <FormFooter>
                {mode === "edit" ? <DiscardLink href="/users" dirty={dirty && !pending} /> : null}
                <Button type="submit" disabled={pending}>
                    {pending && <Spinner data-icon="inline-start" />}
                    {mode === "create" ? t.users.createUser : t.setup.saveChanges}
                </Button>
            </FormFooter>

            <AlertDialog open={confirmingDeactivate} onOpenChange={setConfirmingDeactivate}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t.users.deactivateTitle}</AlertDialogTitle>
                        <AlertDialogDescription>{t.users.deactivateDescription(initialValues?.name ?? name)}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                        <AlertDialogAction disabled={!confirmingDeactivate} onClick={save}>{t.users.deactivate}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </FormCard>
    );
}
