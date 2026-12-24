import { request } from "@/lib/api-client";
import type { CreateRoleInput, UpdateRoleInput } from "@/types/role";

export async function createRole(input: CreateRoleInput): Promise<void> {
    await request("/api/roles", { method: "POST", json: input });
}

export async function updateRole(roleId: number, input: UpdateRoleInput): Promise<void> {
    await request(`/api/roles/${roleId}`, { method: "PATCH", json: input });
}
