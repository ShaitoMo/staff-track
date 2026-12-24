"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { InlineNameForm } from "@/components/guide/inline-name-form";
import { BilingualFields, type BilingualText, trimText } from "@/components/layout/bilingual-fields";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { createFolder, createSectionType, renameFolder, updateSectionType } from "@/lib/api/shelf-guide";

// Client wrappers: a server page can't hand InlineNameForm the function it calls.

export function NewFolderForm({ branchSectionId, parentFolderId }: { branchSectionId: number; parentFolderId: number | null }) {
    const t = useT();

    return (
        <InlineNameForm
            id="new-folder"
            label={t.guide.newFolder}
            submitLabel={t.guide.addFolder}
            maxLength={200}
            onSubmit={(name) => createFolder(branchSectionId, { name: name.en, nameAr: name.ar, parentFolderId })}
        />
    );
}

export function NewSectionTypeForm() {
    const t = useT();

    return (
        <InlineNameForm
            id="new-section-type"
            label={t.guide.newSectionType}
            submitLabel={t.guide.addSectionType}
            maxLength={128}
            primary
            onSubmit={(name) => createSectionType({ name: name.en, nameAr: name.ar })}
        />
    );
}

/** A Rename button that turns into the name's two fields, one per language, in place. */
function RenameInPlace({ id, name, label, maxLength, save }: {
    id: string;
    name: BilingualText;
    label: string;
    maxLength: number;
    save: (name: BilingualText) => Promise<void>;
}) {
    const router = useRouter();
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState(name);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();

    if (!editing) {
        return (
            <Button variant="ghost" size="sm" onClick={() => { setValue(name); setError(null); setEditing(true); }}>
                {t.guide.rename}
            </Button>
        );
    }

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const trimmed = trimText(value);
        if (trimmed.en === name.en && trimmed.ar === name.ar) {
            setEditing(false);
            return;
        }
        if (trimmed.en === "" || trimmed.ar === "") {
            setError(t.guide.enterBothNames);
            return;
        }
        startTransition(async () => {
            try {
                await save(trimmed);
                setEditing(false);
                setError(null);
                router.refresh();
            } catch (caught) {
                setError(translateError(caught, t.errors).formMessage);
            }
        });
    }

    return (
        <form onSubmit={submit} noValidate className="flex flex-col items-end gap-2">
            <div className="grid w-full items-start gap-2 text-start sm:w-md sm:grid-cols-2">
                <BilingualFields id={id} label={label} value={value} maxLength={maxLength} disabled={pending} onChange={setValue} />
            </div>
            <div className="flex gap-2">
                <Button type="submit" size="sm" variant="outline" disabled={pending}>
                    {pending ? <Spinner data-icon="inline-start" /> : null}
                    {t.common.save}
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setEditing(false)}>
                    {t.common.cancel}
                </Button>
            </div>
            {error !== null ? <span className="text-xs text-destructive">{error}</span> : null}
        </form>
    );
}

export function RenameFolder({ folderId, name, nameAr }: { folderId: number; name: string; nameAr: string | null }) {
    const t = useT();
    return (
        <RenameInPlace
            id={`folder-${folderId}`}
            name={{ en: name, ar: nameAr ?? "" }}
            label={t.guide.folderName}
            maxLength={200}
            save={(next) => renameFolder(folderId, { name: next.en, nameAr: next.ar })}
        />
    );
}

/** Rename, and switch on/off. A section type never cascades, so neither asks first. */
export function SectionTypeActions({ sectionTypeId, name, nameAr, active }: { sectionTypeId: number; name: string; nameAr: string | null; active: boolean }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const t = useT();

    function toggle() {
        setError(null);
        startTransition(async () => {
            try {
                await updateSectionType(sectionTypeId, { isActive: !active });
                router.refresh();
            } catch (caught) {
                setError(translateError(caught, t.errors).formMessage);
            }
        });
    }

    return (
        <div className="flex flex-col items-end gap-1">
            <div className="flex items-start gap-2">
                <RenameInPlace
                    id={`section-type-${sectionTypeId}`}
                    name={{ en: name, ar: nameAr ?? "" }}
                    label={t.guide.sectionTypeName}
                    maxLength={128}
                    save={(next) => updateSectionType(sectionTypeId, { name: next.en, nameAr: next.ar })}
                />
                <Button size="sm" variant="ghost" disabled={pending} onClick={toggle}>
                    {pending ? <Spinner data-icon="inline-start" /> : null}
                    {active ? t.guide.deactivate : t.guide.activate}
                </Button>
            </div>
            {error !== null ? <span className="text-xs text-destructive">{error}</span> : null}
        </div>
    );
}
