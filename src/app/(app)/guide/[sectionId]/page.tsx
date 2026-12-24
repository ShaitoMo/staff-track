import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRightIcon, InfoIcon } from "lucide-react";
import { ActiveToggle } from "@/components/guide/active-toggle";
import { AddPhotosButton } from "@/components/guide/add-photos-button";
import { NewFolderForm, RenameFolder } from "@/components/guide/guide-forms";
import { GuideLinkList } from "@/components/guide/guide-link-list";
import { PhotoGrid } from "@/components/guide/photo-grid";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ApiError } from "@/lib/api-client";
import { getDictionary, getI18n } from "@/i18n/server";
import { fetchApi } from "@/lib/api-server";
import { localizeNames, localText } from "@/lib/bilingual";
import { canEditGuide } from "@/lib/rbac";
import { parseNumericId } from "@/lib/route-utils";
import { getSession } from "@/lib/session";
import { BranchSectionView, GuideFolderView, GuideImageView } from "@/types/shelf-guide";

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getDictionary()).guide.title };
}

/** A deeper chain than this is a loop in bad data, not a real folder tree. */
const MAX_DEPTH = 50;

/** Another branch's id, or something hidden from staff, comes back 404 from the API: show the page's 404. */
async function readOrNotFound<T>(path: string): Promise<T> {
    try {
        return await fetchApi<T>(path);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) notFound();
        throw error;
    }
}

/** The open folder and its ancestors, root first. */
async function folderPath(branchSectionId: number, folderId: number | undefined): Promise<GuideFolderView[]> {
    const path: GuideFolderView[] = [];
    let next = folderId;

    while (next !== undefined && path.length < MAX_DEPTH) {
        const folder = await readOrNotFound<GuideFolderView>(`/api/folders/${next}`);
        if (folder.branchSectionId !== branchSectionId) notFound();
        path.unshift(folder);
        next = folder.parentFolderId ?? undefined;
    }

    return path;
}

export default async function GuideSectionPage({
    params,
    searchParams,
}: {
    params: Promise<{ sectionId: string }>;
    searchParams: Promise<{ folder?: string }>;
}) {
    const [{ sectionId: sectionParam }, { folder: folderParam }, session, { t, locale }] = await Promise.all([
        params,
        searchParams,
        getSession(),
        getI18n(),
    ]);
    const sectionId = parseNumericId(sectionParam);
    const folderId = folderParam === undefined ? undefined : parseNumericId(folderParam);
    if (sectionId === null || folderId === null) notFound();

    // the level's folders and photos only need the id from the URL, so they load alongside the path walk
    const folderQuery = folderId === undefined ? "" : String(folderId);
    const [section, storedPath, folders, images] = await Promise.all([
        readOrNotFound<BranchSectionView>(`/api/branch-sections/${sectionId}`),
        folderPath(sectionId, folderId),
        readOrNotFound<GuideFolderView[]>(`/api/branch-sections/${sectionId}/folders?parentFolderId=${folderQuery}&includeInactive=true`),
        readOrNotFound<GuideImageView[]>(`/api/branch-sections/${sectionId}/guide-images?folderId=${folderQuery}`),
    ]);
    const sectionName = localText(section.name, section.nameAr, locale);
    const path = localizeNames(storedPath, locale);
    const current = path.at(-1);
    const stored = storedPath.at(-1); // the names as typed, for Rename
    // reactivating a folder needs an active parent (the API refuses otherwise), so only offer it then
    const parentActive = path.at(-2)?.isActive ?? true;

    const canEdit = session !== null && canEditGuide(session);
    const name = current?.name ?? sectionName;
    const active = section.isActive && (current?.isActive ?? true);
    const hrefFor = (folderId?: number) => `/guide/${sectionId}${folderId === undefined ? "" : `?folder=${folderId}`}`;

    return (
        <div className="flex flex-col gap-6">
            <nav aria-label={t.guide.whereYouAre} className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                <Link href={`/guide?branch=${section.branchId}`} className="hover:text-foreground hover:underline">{t.guide.title}</Link>
                <ChevronRightIcon aria-hidden className="size-3.5 rtl:rotate-180" />
                {path.length === 0 ? (
                    <span aria-current="page" className="text-foreground"><bdi>{sectionName}</bdi></span>
                ) : (
                    <Link href={hrefFor()} className="hover:text-foreground hover:underline"><bdi>{sectionName}</bdi></Link>
                )}
                {path.map((folder, index) => (
                    <span key={folder.folderId} className="flex items-center gap-1">
                        <ChevronRightIcon aria-hidden className="size-3.5 rtl:rotate-180" />
                        {index === path.length - 1 ? (
                            <span aria-current="page" className="text-foreground"><bdi>{folder.name}</bdi></span>
                        ) : (
                            <Link href={hrefFor(folder.folderId)} className="hover:text-foreground hover:underline"><bdi>{folder.name}</bdi></Link>
                        )}
                    </span>
                ))}
            </nav>

            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center gap-2">
                        <h1 className="truncate text-xl font-semibold"><bdi>{name}</bdi></h1>
                        {active ? null : <Badge variant="outline" className="border-dashed text-muted-foreground">{t.guide.inactive}</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground"><bdi>{localText(section.branchName, section.branchNameAr, locale)}</bdi></p>
                </div>
                {canEdit && active ? <AddPhotosButton branchSectionId={sectionId} folderId={current?.folderId ?? null} /> : null}
            </div>

            {canEdit ? (
                <div className="flex flex-wrap items-start justify-end gap-2 border-y border-border py-2">
                    {stored !== undefined ? <RenameFolder folderId={stored.folderId} name={stored.name} nameAr={stored.nameAr} /> : null}
                    {current !== undefined && section.isActive && (current.isActive || parentActive) ? (
                        <ActiveToggle node={{ kind: "folder", id: current.folderId }} name={current.name} active={current.isActive} />
                    ) : null}
                    {current === undefined ? (
                        <ActiveToggle node={{ kind: "section", id: sectionId }} name={sectionName} active={section.isActive} />
                    ) : null}
                </div>
            ) : null}

            {canEdit && !active ? (
                <Alert>
                    <InfoIcon />
                    <AlertDescription>
                        {!section.isActive
                            ? t.guide.sectionInactive
                            : parentActive
                              ? t.guide.folderInactive
                              : t.guide.parentInactive}
                    </AlertDescription>
                </Alert>
            ) : null}

            {folders.length > 0 || (canEdit && active) ? (
                <section aria-labelledby="folders-heading" className="flex flex-col gap-3">
                    <h2 id="folders-heading" className="text-base font-semibold">{t.guide.folders}</h2>
                    {folders.length > 0 ? (
                        <GuideLinkList
                            kind="folder"
                            items={localizeNames(folders, locale).map((folder) => ({ href: hrefFor(folder.folderId), name: folder.name, active: folder.isActive }))}
                        />
                    ) : null}
                    {canEdit && active ? <NewFolderForm branchSectionId={sectionId} parentFolderId={current?.folderId ?? null} /> : null}
                </section>
            ) : null}

            <section aria-labelledby="photos-heading" className="flex flex-col gap-3">
                <h2 id="photos-heading" className="text-base font-semibold">{t.guide.photos}</h2>
                {images.length > 0 ? (
                    <PhotoGrid images={images} canEdit={canEdit} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {canEdit && active ? t.guide.noPhotosEditable : t.guide.noPhotos}
                    </p>
                )}
            </section>
        </div>
    );
}
