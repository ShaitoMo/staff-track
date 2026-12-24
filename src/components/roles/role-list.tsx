import { RoleArabicName } from "@/components/roles/role-arabic-name";
import { RoleMemberNames } from "@/components/roles/role-member-names";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDictionary } from "@/i18n/server";
import type { RoleWithMembers } from "@/lib/role-members";

export async function RoleList({ roles, canEdit }: { roles: RoleWithMembers[]; canEdit: boolean }) {
    const t = await getDictionary();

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
                    {roles.map((role) => (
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
                                    <RoleMemberNames roleLabel={role.label} members={role.members} />
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
