"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { BilingualFields, type BilingualText, EMPTY_TEXT, trimText } from "@/components/layout/bilingual-fields";
import { DiscardLink, FormAlerts, FormCard, FormFooter, FormSection } from "@/components/layout/form-card";
import { useIsDirty } from "@/components/layout/unsaved-changes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { createBranch, updateBranch } from "@/lib/api/branches";
import { savedText } from "@/lib/bilingual";
import { BranchFormErrors, isBranchFormValid, validateBranchForm } from "@/lib/branch-form-validation";
import type { BranchUpdateInput } from "@/types/branch";

/** Wire paths of the fields this form shows, onto its own error keys. */
const BRANCH_FIELDS = { name: "name", nameAr: "nameAr", location: "location" } as const satisfies Record<string, keyof BranchFormErrors>;

interface BranchFormProps {
    mode: "create" | "edit";
    branchId?: number;
    initialValues?: {
        name: string;
        nameAr: string | null;
        location?: string;
    };
}

export function BranchForm({ mode, branchId, initialValues }: BranchFormProps) {
    const router = useRouter();
    const [names, setNames] = useState<BilingualText>(initialValues ? savedText(initialValues.name, initialValues.nameAr) : EMPTY_TEXT);
    const [location, setLocation] = useState(initialValues?.location ?? "");
    const [errors, setErrors] = useState<BranchFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();
    const dirty = useIsDirty({ ...names, location });

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);
        setNotice(null);

        const { en: name, ar: nameAr } = trimText(names);
        const validationErrors = validateBranchForm(
            { name, nameAr, location },
            { hadLocation: !!initialValues?.location },
            t.branches.errors,
        );
        setErrors(validationErrors);
        if (!isBranchFormValid(validationErrors)) return;

        startTransition(async () => {
            try {
                if (mode === "create") {
                    await createBranch({ name, nameAr, location: location || undefined });
                } else {
                    const patch: BranchUpdateInput = {};
                    if (name !== initialValues?.name) patch.name = name;
                    if (nameAr !== (initialValues?.nameAr ?? "")) patch.nameAr = nameAr;
                    if (location && location !== initialValues?.location) patch.location = location;

                    if (Object.keys(patch).length === 0) {
                        setNotice(t.branches.noChanges);
                        return;
                    }
                    await updateBranch(branchId!, patch);
                }

                router.push("/branches");
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, BRANCH_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    return (
        <FormCard onSubmit={handleSubmit} dirty={dirty && !pending} className="max-w-3xl">
            {submitError || notice ? (
                <FormAlerts>
                    {submitError && (
                        <Alert variant="destructive">
                            <AlertCircleIcon />
                            <AlertDescription>{submitError}</AlertDescription>
                        </Alert>
                    )}
                    {notice && (
                        <Alert role="status">
                            <AlertDescription>{notice}</AlertDescription>
                        </Alert>
                    )}
                </FormAlerts>
            ) : null}

            <FormSection legend={t.setup.details} className="sm:grid-cols-2">
                <BilingualFields
                    id="name"
                    label={t.setup.name}
                    value={names}
                    errors={{ en: errors.name, ar: errors.nameAr }}
                    disabled={pending}
                    onChange={setNames}
                />

                <Field data-invalid={!!errors.location || undefined}>
                    <FieldLabel htmlFor="location">{t.branches.locationOptional}</FieldLabel>
                    <Input
                        id="location"
                        value={location}
                        disabled={pending}
                        aria-invalid={!!errors.location || undefined}
                        onChange={(e) => setLocation(e.target.value)}
                    />
                    <FieldError>{errors.location}</FieldError>
                </Field>
            </FormSection>

            <FormFooter>
                {mode === "edit" ? <DiscardLink href="/branches" dirty={dirty && !pending} /> : null}
                <Button type="submit" disabled={pending}>
                    {pending && <Spinner data-icon="inline-start" />}
                    {mode === "create" ? t.branches.createBranch : t.setup.saveChanges}
                </Button>
            </FormFooter>
        </FormCard>
    );
}
