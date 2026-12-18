"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhotoImage } from "@/components/layout/photo-image";
import { DiscardChangesDialog } from "@/components/layout/unsaved-changes";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/client";
import { translateError } from "@/lib/error-messages";
import { deleteGuidePhoto, reorderGuidePhotos, replaceGuidePhoto, updateGuidePhotoTitle } from "@/lib/api/shelf-guide";
import { UnreadablePhotoError } from "@/lib/compress-photo";
import type { GuideImageView } from "@/types/shelf-guide";

/** The photos at one level as a thumbnail grid (thumbnails only; the full photo loads on tap). */
export function PhotoGrid({ images, canEdit }: { images: GuideImageView[]; canEdit: boolean }) {
    const [openId, setOpenId] = useState<number | null>(null);
    const index = images.findIndex((image) => image.imageId === openId);
    const open = index === -1 ? null : images[index];
    // the title draft lives here, beside the dialog, so closing it can ask first; the server trims, so the check does too
    const [title, setTitle] = useState("");
    const [confirmingClose, setConfirmingClose] = useState(false);
    const titleDirty = open !== null && title.trim() !== (open.title ?? "");
    const t = useT();

    function openPhoto(image: GuideImageView) {
        setTitle(image.title ?? "");
        setOpenId(image.imageId);
    }

    function handleOpenChange(isOpen: boolean) {
        if (isOpen) return;
        if (titleDirty) setConfirmingClose(true);
        else setOpenId(null);
    }

    return (
        <>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {images.map((image) => (
                    <li key={image.imageId}>
                        <button
                            type="button"
                            onClick={() => openPhoto(image)}
                            className="group flex w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-start"
                            aria-label={t.guide.openPhoto(image.title)}
                        >
                            <PhotoImage
                                src={image.thumbUrl}
                                alt=""
                                loading="lazy"
                                className="aspect-[4/3] w-full bg-muted object-cover group-hover:opacity-90"
                            />
                            {image.title ? <span className="truncate px-2 py-1.5 text-xs"><bdi>{image.title}</bdi></span> : null}
                        </button>
                    </li>
                ))}
            </ul>

            <Dialog open={open !== null} onOpenChange={handleOpenChange}>
                <DialogContent className="sm:max-w-3xl">
                    {open !== null ? (
                        <PhotoDetail
                            key={`${open.imageId}-${open.version}`}
                            image={open}
                            images={images}
                            position={index}
                            canEdit={canEdit}
                            title={title}
                            titleDirty={titleDirty}
                            onTitleChange={setTitle}
                            onClose={() => setOpenId(null)}
                        />
                    ) : null}
                    <DiscardChangesDialog
                        open={confirmingClose}
                        onKeepEditing={() => setConfirmingClose(false)}
                        onDiscard={() => {
                            setConfirmingClose(false);
                            setOpenId(null);
                        }}
                    />
                </DialogContent>
            </Dialog>
        </>
    );
}

function PhotoDetail({
    image,
    images,
    position,
    canEdit,
    title,
    titleDirty,
    onTitleChange,
    onClose,
}: {
    image: GuideImageView;
    images: GuideImageView[];
    position: number;
    canEdit: boolean;
    title: string;
    titleDirty: boolean;
    onTitleChange: (title: string) => void;
    onClose: () => void;
}) {
    const router = useRouter();
    const fileRef = useRef<HTMLInputElement>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const t = useT();

    function run(action: () => Promise<void>, close = false) {
        setError(null);
        startTransition(async () => {
            try {
                await action();
                if (close) onClose();
                router.refresh();
            } catch (caught) {
                setError(caught instanceof UnreadablePhotoError ? t.tasks.unreadablePhoto : translateError(caught, t.errors).formMessage);
            }
        });
    }

    function move(offset: -1 | 1) {
        const ids = images.map((item) => item.imageId);
        [ids[position], ids[position + offset]] = [ids[position + offset], ids[position]];
        run(() => reorderGuidePhotos(image.branchSectionId, image.folderId, ids));
    }

    function replace(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) run(async () => void (await replaceGuidePhoto(image, file)));
    }

    return (
        <div className="flex flex-col gap-4">
            <DialogHeader>
                <DialogTitle><bdi>{image.title ?? t.guide.referencePhoto}</bdi></DialogTitle>
                <DialogDescription>{t.guide.photoOf(position + 1, images.length)}</DialogDescription>
            </DialogHeader>

            <PhotoImage src={image.fileUrl} alt={image.title ?? t.guide.referencePhoto} className="max-h-[60vh] min-h-48 w-full rounded-lg bg-muted object-contain" />

            {error !== null ? (
                <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            ) : null}

            {canEdit ? (
                <div className="flex flex-col gap-3 border-t border-border pt-3">
                    <form
                        className="flex items-end gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            run(() => updateGuidePhotoTitle(image.imageId, title));
                        }}
                    >
                        <Field className="flex-1">
                            <FieldLabel htmlFor={`title-${image.imageId}`}>{t.guide.photoTitle}</FieldLabel>
                            <Input
                                id={`title-${image.imageId}`}
                                value={title}
                                maxLength={200}
                                disabled={pending}
                                placeholder={t.guide.titlePlaceholder}
                                onChange={(event) => onTitleChange(event.target.value)}
                            />
                        </Field>
                        <Button type="submit" variant="outline" disabled={pending || !titleDirty}>
                            {t.guide.saveTitle}
                        </Button>
                    </form>

                    <input ref={fileRef} type="file" accept="image/*" hidden aria-hidden="true" tabIndex={-1} onChange={replace} />
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" disabled={pending} onClick={() => fileRef.current?.click()}>
                            {pending ? <Spinner data-icon="inline-start" /> : null}
                            {t.guide.replacePhoto}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={pending || position === 0} onClick={() => move(-1)}>
                            <ArrowLeftIcon data-icon="inline-start" className="rtl:rotate-180" /> {t.guide.moveEarlier}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={pending || position === images.length - 1} onClick={() => move(1)}>
                            {t.guide.moveLater} <ArrowRightIcon data-icon="inline-end" className="rtl:rotate-180" />
                        </Button>
                        <span className="flex-1" />
                        {confirmDelete ? (
                            <>
                                <span className="text-xs text-muted-foreground">{t.guide.deleteForGood}</span>
                                <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirmDelete(false)}>
                                    {t.guide.keep}
                                </Button>
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    disabled={pending}
                                    onClick={() => run(() => deleteGuidePhoto(image.imageId), true)}
                                >
                                    {t.common.delete}
                                </Button>
                            </>
                        ) : (
                            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirmDelete(true)}>
                                {t.common.delete}
                            </Button>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
