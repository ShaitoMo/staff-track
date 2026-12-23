import { ChevronDownIcon } from "lucide-react";
import { RoleArabicName } from "@/components/roles/role-arabic-name";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDictionary } from "@/i18n/server";
import type { RoleMember, RoleWithMembers } from "@/lib/role-members";

/** Names shown before the rest fold behind "and N more". */
const PREVIEW_COUNT = 3;

function NameList({ members, separator }: { members: RoleMember[]; separator: string }) {
    return members.map((member, index) => (
        <span key={member.userId}>
            {index > 0 ? separator : null}
            <bdi className="whitespace-nowrap">{member.name}</bdi>
        </span>
    ));
}

export async function RoleList({ roles, canEdit }: { roles: RoleWithMembers[]; canEdit: boolean }) {
    const t = await getDictionary();
    const separator = t.common.listSeparator;

    if (roles.length === 0) {
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyTitle>{t.roles.noneYet}</EmptyTitle>
                    <EmptyDescription>{t.roles.noneYetDescription}</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    return (
        <div className="w-full overflow-x-auto rounded-lg border border-border bg-card sm:w-fit sm:max-w-full">
            <Table className="sm:w-auto">
                <TableCaption className="sr-only">{t.roles.caption}</TableCaption>
                <TableHeader>
                    <TableRow>
                        <TableHead scope="col" className="pe-4 sm:pe-8">{t.roles.role}</TableHead>
                        {canEdit ? <TableHead scope="col" className="pe-4 sm:pe-8">{t.roles.arabicName}</TableHead> : null}
                        <TableHead scope="col" className="pe-4 text-end sm:pe-8">{t.roles.people}</TableHead>
                        <TableHead scope="col" className="sm:min-w-64">{t.roles.who}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {roles.map((role) => {
                        const shown = role.members.slice(0, PREVIEW_COUNT);
                        const rest = role.members.slice(PREVIEW_COUNT);

                        return (
                            <TableRow key={role.roleId}>
                                <TableHead scope="row" className="h-auto py-2 pe-4 align-top sm:pe-8 capitalize"><bdi>{role.label}</bdi></TableHead>
                                {canEdit ? (
                                    <TableCell className="py-1 pe-4 align-top sm:pe-8">
                                        <RoleArabicName roleId={role.roleId} name={role.name} nameAr={role.nameAr} />
                                    </TableCell>
                                ) : null}
                                <TableCell className="pe-4 align-top text-end tabular-nums sm:pe-8">{role.members.length}</TableCell>
                                <TableCell className="max-w-md align-top whitespace-normal">
                                    {role.members.length === 0 ? (
                                        <span className="text-muted-foreground">{t.roles.noOneYet}</span>
                                    ) : (
                                        <>
                                            <div><NameList members={shown} separator={separator} /></div>
                                            {rest.length > 0 ? (
                                                // Native <details>: the rest open in place with no client JS. Only "and N more" toggles,
                                                // and it stays put with its chevron turned, so it is also how the list folds again.
                                                <details className="group">
                                                    <summary className="inline-flex cursor-pointer list-none items-center gap-0.5 text-primary underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
                                                        <bdi>{t.roles.andMore(rest.length)}</bdi>
                                                        <ChevronDownIcon aria-hidden className="size-3.5 transition-transform group-open:rotate-180" />
                                                    </summary>
                                                    <div><NameList members={rest} separator={separator} /></div>
                                                </details>
                                            ) : null}
                                        </>
                                    )}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}
