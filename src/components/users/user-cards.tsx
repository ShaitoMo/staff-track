import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getDictionary } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { UserRow } from "@/lib/user-rows";

export async function UserCards({ rows }: { rows: UserRow[] }) {
    const t = await getDictionary();

    return (
        <div className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
                <Card key={row.userId}>
                    <CardContent className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <Link
                                    href={`/users/${row.userId}`}
                                    aria-label={t.profile.openFor(row.name)}
                                    className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline [@media(pointer:coarse)]:min-h-11"
                                >
                                    <bdi>{row.name}</bdi>
                                    <ChevronRightIcon className="size-3.5 text-muted-foreground rtl:rotate-180" aria-hidden />
                                </Link>
                                <div className="font-mono text-xs text-muted-foreground"><bdi dir="ltr">{row.phone}</bdi></div>
                            </div>
                            <Badge variant="outline" className={cn(!row.isActive && "border-dashed text-muted-foreground")}>
                                {row.isActive ? t.setup.active : t.setup.inactive}
                            </Badge>
                        </div>
                        <div className="text-sm capitalize"><bdi>{row.roleNames.join(t.common.listSeparator)}</bdi></div>
                        <div className="flex flex-wrap gap-1">
                            {row.branchChips.map((chip) => (
                                <Badge key={chip} variant="secondary">{chip}</Badge>
                            ))}
                        </div>
                        <Link
                            href={`/users/${row.userId}/edit`}
                            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-1 w-fit")}
                        >
                            {t.common.edit}
                        </Link>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
