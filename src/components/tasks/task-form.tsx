"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "lucide-react";
import { BilingualFields, type BilingualText } from "@/components/layout/bilingual-fields";
import { DiscardLink, FormAlerts, FormCard, FormFooter, FormSection } from "@/components/layout/form-card";
import { useIsDirty } from "@/components/layout/unsaved-changes";
import { NO_REFERENCE, TaskReferenceChoice, TaskReferencePicker } from "@/components/tasks/task-reference-picker";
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
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useLocale, useT } from "@/i18n/client";
import { localText } from "@/lib/bilingual";
import { translateError } from "@/lib/error-messages";
import { createTask, updateTask } from "@/lib/api/tasks";
import {
    AssigneeCandidate,
    assigneeOptionsForBranch,
    AssigneeKind,
    buildCreateTaskBody,
    BranchLink,
    buildUpdateTaskBody,
    EditableTaskState,
    hasTaskChanges,
    isTaskFormValid,
    Schedule,
    TASK_FIELDS,
    TaskFormErrors,
    validateTaskForm,
    validateTaskUpdate,
    Weekday,
    WEEKDAYS,
} from "@/lib/task-form-validation";
import { Branch } from "@/types/branch";
import { Role } from "@/types/role";

interface TaskFormProps {
    branches: Branch[];
    roles: Role[];
    users: AssigneeCandidate[];
    userBranches: BranchLink[];
    mode?: "create" | "edit";
    taskId?: number;
    initialValues?: EditableTaskState;
}

export function TaskForm({ branches, roles, users, userBranches, mode = "create", taskId, initialValues }: TaskFormProps) {
    const router = useRouter();
    const isEdit = mode === "edit";
    const [titles, setTitles] = useState<BilingualText>({ en: initialValues?.title ?? "", ar: initialValues?.titleAr ?? "" });
    const [descriptions, setDescriptions] = useState<BilingualText>({ en: initialValues?.description ?? "", ar: initialValues?.descriptionAr ?? "" });
    const [branchId, setBranchId] = useState<number | null>(initialValues?.branchId ?? null);
    const [assigneeKind, setAssigneeKind] = useState<AssigneeKind>(initialValues?.assigneeKind ?? "person");
    const [assignedTo, setAssignedTo] = useState<number | null>(initialValues?.assignedTo ?? null);
    const [roleId, setRoleId] = useState<number | null>(initialValues?.roleId ?? null);
    const [schedule, setSchedule] = useState<Schedule>(initialValues?.schedule ?? "one_off");
    const [dueDate, setDueDate] = useState(initialValues?.dueDate ?? "");
    const [weekdays, setWeekdays] = useState<Weekday[]>(initialValues?.weekdays ?? []);
    const [active, setActive] = useState(initialValues?.active ?? true);
    // create only: a reference is set when the task is made (the edit form leaves it as it is)
    const [reference, setReference] = useState<TaskReferenceChoice>(NO_REFERENCE);
    const [errors, setErrors] = useState<TaskFormErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
    const [pending, startTransition] = useTransition();
    const t = useT();
    const locale = useLocale();
    const texts = { title: titles.en, titleAr: titles.ar, description: descriptions.en, descriptionAr: descriptions.ar };
    const dirty = useIsDirty({
        ...texts, branchId, assigneeKind, assignedTo, roleId, schedule, dueDate,
        weekdays: [...weekdays].sort(), active, reference,
    });

    const assigneeKinds: { value: AssigneeKind; label: string }[] = [
        { value: "person", label: t.tasks.personKind },
        { value: "role", label: t.tasks.roleKind },
    ];
    const schedules: { value: Schedule; label: string }[] = [
        { value: "one_off", label: t.tasks.once },
        { value: "daily", label: t.tasks.everyDay },
        { value: "weekly", label: t.tasks.certainWeekdays },
    ];

    const people = assigneeOptionsForBranch(branchId, users, userBranches);
    // A task's kind is fixed once created: a one-off can't start repeating, nor a recurring one stop.
    const wasOneOff = isEdit && initialValues?.schedule === "one_off";
    const scheduleOptions = isEdit ? schedules.filter((option) => option.value !== "one_off") : schedules;

    /**
     * Re-checks every field against the freshest values and replaces `errors` wholesale. Only
     * matters once a failed submit has shown errors at all — before that, staying silent is
     * correct (don't scold a field the user hasn't tried yet).
     *
     * Every change handler must pass the value it just set in `next`: `setX(v)` hasn't landed by
     * the time this runs, so the state variable still holds the old value.
     */
    function revalidate(next: Partial<{
        title: string; titleAr: string; branchId: number | null; assigneeKind: AssigneeKind;
        assignedTo: number | null; roleId: number | null; schedule: Schedule; dueDate: string; weekdays: Weekday[];
    }>) {
        if (Object.keys(errors).length === 0) return;

        const input = { ...texts, branchId, assigneeKind, assignedTo, roleId, schedule, dueDate, weekdays, ...next };
        setErrors(isEdit ? validateTaskUpdate(initialValues!, { ...input, active }, t.tasks.errors) : validateTaskForm(input, t.tasks.errors));
    }

    function handleBranchChange(value: string | null) {
        if (value === null) return;
        const nextBranchId = Number(value);
        setBranchId(nextBranchId);
        setAssignedTo(null);
        setReference(NO_REFERENCE); // sections belong to one branch
        revalidate({ branchId: nextBranchId, assignedTo: null });
    }

    function toggleWeekday(day: Weekday, checked: boolean) {
        const next = checked ? [...weekdays, day] : weekdays.filter((d) => d !== day);
        setWeekdays(next);
        revalidate({ weekdays: next });
    }

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitError(null);

        const input = { ...texts, branchId, assigneeKind, assignedTo, roleId, schedule, dueDate, weekdays };
        const validationErrors = isEdit
            ? validateTaskUpdate(initialValues!, { ...input, active }, t.tasks.errors)
            : validateTaskForm(input, t.tasks.errors);
        setErrors(validationErrors);
        if (!isTaskFormValid(validationErrors)) return;

        // turning a task off takes it away from staff, so saving it asks first, as the task list does
        if (isEdit && initialValues?.active && !active) {
            setConfirmingDeactivate(true);
            return;
        }
        save();
    }

    function save() {
        setConfirmingDeactivate(false);
        const input = { ...texts, branchId, assigneeKind, assignedTo, roleId, schedule, dueDate, weekdays };
        startTransition(async () => {
            try {
                if (isEdit) {
                    const body = buildUpdateTaskBody(initialValues!, { ...input, active });
                    if (hasTaskChanges(body)) {
                        await updateTask(taskId!, body);
                    }
                } else {
                    await createTask({
                        ...buildCreateTaskBody(input),
                        branch_section_id: reference.sectionId,
                        guide_folder_id: reference.folderId,
                    });
                }

                router.push("/tasks");
                router.refresh();
            } catch (error) {
                const { formMessage, fieldMessages } = translateError(error, t.errors, TASK_FIELDS);
                setErrors(fieldMessages);
                setSubmitError(formMessage);
            }
        });
    }

    // short pickers share rows, so the card can use the page's width without stretching a date to 500px
    return (
        <FormCard onSubmit={handleSubmit} dirty={dirty && !pending} className="max-w-5xl">
            {submitError ? (
                <FormAlerts>
                    <Alert variant="destructive">
                        <AlertCircleIcon />
                        <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                </FormAlerts>
            ) : null}

            <FormSection legend={t.tasks.details} className="lg:grid-cols-2">
                <BilingualFields
                    id="title"
                    label={t.tasks.titleLabel}
                    value={titles}
                    errors={{ en: errors.title, ar: errors.titleAr }}
                    disabled={pending}
                    onChange={(next) => { setTitles(next); revalidate({ title: next.en, titleAr: next.ar }); }}
                />
                <BilingualFields
                    id="description"
                    label={t.tasks.descriptionOptional}
                    value={descriptions}
                    disabled={pending}
                    onChange={setDescriptions}
                />
            </FormSection>

            {/* one row, read left to right in the order it's filled in: the branch decides who can be picked */}
            <FormSection legend={t.tasks.assignment} className="lg:grid-cols-3">
                <Field data-invalid={!!errors.branchId || undefined}>
                    <FieldLabel htmlFor="branch">{t.tasks.branch}</FieldLabel>
                    <Select value={branchId !== null ? String(branchId) : ""} onValueChange={handleBranchChange} disabled={pending || isEdit}>
                        <SelectTrigger id="branch" className="w-full">
                            <SelectValue placeholder={t.tasks.selectBranch}>
                                {(value: string) => {
                                    const name = branches.find((branch) => String(branch.branchId) === value)?.name;
                                    return name !== undefined ? <bdi>{name}</bdi> : t.tasks.selectBranch;
                                }}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            {branches.map((branch) => (
                                <SelectItem key={branch.branchId} value={String(branch.branchId)}>
                                    <bdi>{branch.name}</bdi>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FieldError>{errors.branchId}</FieldError>
                </Field>

                <Field>
                    <FieldLabel htmlFor="assignee-kind">{t.tasks.assignTo}</FieldLabel>
                    <Select
                        value={assigneeKind}
                        onValueChange={(value) => { const next = value as AssigneeKind; setAssigneeKind(next); revalidate({ assigneeKind: next }); }}
                        disabled={pending}
                    >
                        <SelectTrigger id="assignee-kind" className="w-full">
                            <SelectValue>
                                {(value: string) => assigneeKinds.find((kind) => kind.value === value)?.label}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            {assigneeKinds.map((kind) => (
                                <SelectItem key={kind.value} value={kind.value}>
                                    {kind.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>

                <Field data-invalid={!!errors.assignee || undefined}>
                    {assigneeKind === "person" ? (
                        <>
                            <FieldLabel htmlFor="assigned-to">{t.tasks.person}</FieldLabel>
                            <Select
                                value={assignedTo !== null ? String(assignedTo) : ""}
                                onValueChange={(value) => { const next = Number(value); setAssignedTo(next); revalidate({ assignedTo: next }); }}
                                disabled={pending || branchId === null}
                            >
                                <SelectTrigger id="assigned-to" className="w-full">
                                    <SelectValue placeholder={branchId === null ? t.tasks.chooseBranchFirst : t.tasks.selectPerson}>
                                        {(value: string) => {
                                            const name = people.find((person) => String(person.userId) === value)?.name;
                                            if (name !== undefined) return <bdi>{name}</bdi>;
                                            return branchId === null ? t.tasks.chooseBranchFirst : t.tasks.selectPerson;
                                        }}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {people.length === 0 && branchId !== null ? (
                                        <div className="px-2 py-1.5 text-sm text-muted-foreground">{t.tasks.noActiveStaff}</div>
                                    ) : (
                                        people.map((person) => (
                                            <SelectItem key={person.userId} value={String(person.userId)}>
                                                <bdi>{person.name}</bdi>
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </>
                    ) : (
                        <>
                            <FieldLabel htmlFor="role">{t.tasks.role}</FieldLabel>
                            <Select
                                value={roleId !== null ? String(roleId) : ""}
                                onValueChange={(value) => { const next = Number(value); setRoleId(next); revalidate({ roleId: next }); }}
                                disabled={pending}
                            >
                                <SelectTrigger id="role" className="w-full">
                                    <SelectValue placeholder={t.tasks.selectRole}>
                                        {(value: string) => {
                                            const name = roles.find((role) => String(role.roleId) === value)?.name;
                                            return name !== undefined ? <bdi className="capitalize">{name}</bdi> : t.tasks.selectRole;
                                        }}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {roles.map((role) => (
                                        <SelectItem key={role.roleId} value={String(role.roleId)} className="capitalize">
                                            <bdi>{role.name}</bdi>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </>
                    )}
                    <FieldError>{errors.assignee}</FieldError>
                </Field>
            </FormSection>

            {!isEdit ? (
                <FormSection legend={t.tasks.reference} className="lg:grid-cols-3">
                    <TaskReferencePicker branchId={branchId} value={reference} onChange={setReference} disabled={pending} />
                </FormSection>
            ) : null}

            <FormSection legend={t.tasks.schedule} className="sm:grid-cols-2 lg:grid-cols-3">
                {wasOneOff ? (
                    <Field>
                        <FieldLabel>{t.tasks.repeats}</FieldLabel>
                        <p className="text-sm text-muted-foreground">{t.tasks.oneOffFixed}</p>
                    </Field>
                ) : (
                    <Field>
                        <FieldLabel htmlFor="schedule">{t.tasks.repeats}</FieldLabel>
                        <Select
                            value={schedule}
                            onValueChange={(value) => { const next = value as Schedule; setSchedule(next); revalidate({ schedule: next }); }}
                            disabled={pending}
                        >
                            <SelectTrigger id="schedule" className="w-full">
                                <SelectValue>
                                    {(value: string) => schedules.find((option) => option.value === value)?.label}
                                </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                {scheduleOptions.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                )}

                {!isEdit && schedule === "one_off" ? (
                    <Field data-invalid={!!errors.dueDate || undefined}>
                        <FieldLabel htmlFor="due-date">{t.tasks.dueDate}</FieldLabel>
                        <Input
                            id="due-date"
                            type="date"
                            value={dueDate}
                            disabled={pending}
                            onChange={(e) => { setDueDate(e.target.value); revalidate({ dueDate: e.target.value }); }}
                        />
                        <FieldError>{errors.dueDate}</FieldError>
                    </Field>
                ) : null}

                {schedule === "weekly" ? (
                    <FieldSet data-invalid={!!errors.weekdays || undefined} className="sm:col-span-full lg:col-span-2">
                        <FieldLegend variant="label">{t.tasks.weekdaysLabel}</FieldLegend>
                        <div className="flex flex-wrap gap-x-4 gap-y-2">
                            {WEEKDAYS.map((day) => (
                                <Field key={day} orientation="horizontal" className="w-auto">
                                    <Checkbox
                                        id={`weekday-${day}`}
                                        checked={weekdays.includes(day)}
                                        disabled={pending}
                                        onCheckedChange={(checked) => toggleWeekday(day, checked === true)}
                                    />
                                    <FieldLabel htmlFor={`weekday-${day}`} className="font-normal">
                                        {t.tasks.recurrence.weekdays[day]}
                                    </FieldLabel>
                                </Field>
                            ))}
                        </div>
                        <FieldError>{errors.weekdays}</FieldError>
                    </FieldSet>
                ) : null}

                {isEdit ? (
                    <Field orientation="horizontal" className="col-span-full">
                        <Checkbox
                            id="active"
                            checked={active}
                            disabled={pending}
                            onCheckedChange={(checked) => setActive(checked === true)}
                        />
                        <FieldLabel htmlFor="active" className="font-normal">{t.tasks.active}</FieldLabel>
                    </Field>
                ) : null}
            </FormSection>

            <FormFooter>
                {isEdit ? <DiscardLink href="/tasks" dirty={dirty && !pending} /> : null}
                <Button type="submit" disabled={pending}>
                    {pending ? <Spinner data-icon="inline-start" /> : null}
                    {isEdit ? t.tasks.saveChanges : t.tasks.createTask}
                </Button>
            </FormFooter>

            <AlertDialog open={confirmingDeactivate} onOpenChange={setConfirmingDeactivate}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t.tasks.deactivateTitle}</AlertDialogTitle>
                        <AlertDialogDescription>{t.tasks.deactivateDescription(localText(titles.en, titles.ar, locale))}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                        <AlertDialogAction onClick={save}>{t.tasks.deactivate}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </FormCard>
    );
}
