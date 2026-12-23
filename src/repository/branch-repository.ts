import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { Branch, BranchUpdateInput, CreateBranchInput } from "@/types/branch";
import { BranchNotFoundError } from "@/exceptions/branch-not-found-error";

const BRANCH_SELECT = { branchId: true, name: true, nameAr: true, location: true } satisfies Prisma.BranchSelect

function toBranch(row: Prisma.BranchGetPayload<{ select: typeof BRANCH_SELECT }>): Branch {
    return { ...row, location: row.location ?? undefined }
}

export class BranchRepository {
    static async getAllBranches(): Promise<Branch[]> {
        const branches = await db.branch.findMany({
            select: BRANCH_SELECT,
        })
        
        return branches.map(toBranch)
    }
    static async getBranchesByUser(userId: number): Promise<Branch[]> {
        const branches = await db.branch.findMany({
            where: {
                userBranches: { some: { userId } },
            },
            select: BRANCH_SELECT,
        })

        return branches.map(toBranch)
    }
    static async createBranch(data: CreateBranchInput): Promise<Branch> {
        const branch = await db.branch.create({
            data: {
                name: data.name,
                nameAr: data.nameAr,
                location: data.location,
            },
            select: BRANCH_SELECT,
        })

        return toBranch(branch)
    }
    static async getBranchById(branchId: number): Promise<Branch | null> {
        const branch = await db.branch.findUnique({
            where: {
                branchId: branchId,
            },
            select: BRANCH_SELECT,
        })

        if (!branch) {
            return null
        }

        return toBranch(branch)
    }
    static async updateBranch(branchId: number, data: BranchUpdateInput): Promise<Branch> {
        try {
            const branch = await db.branch.update({
                where: {
                    branchId: branchId,
                },
                data: {
                    name: data.name,
                    nameAr: data.nameAr,
                    location: data.location,
                },
                select: BRANCH_SELECT,
            })

            return toBranch(branch)
        } catch (error: unknown) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2025'
            ) {
                throw new BranchNotFoundError()
            }
            throw error
        }
    }
    static async assertExists(branchId: number): Promise<void> {
        const branch = await BranchRepository.getBranchById(branchId)

        if (!branch) {
            throw new BranchNotFoundError()
        }
    }
}
