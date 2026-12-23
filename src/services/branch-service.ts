import { BranchRepository } from '@/repository/branch-repository'
import { DuplicateBranchNameError } from '@/exceptions/duplicate-branch-name-error'
import { Branch, BranchUpdateInput, CreateBranchInput } from '@/types/branch'

export class BranchService {
    static async getAllBranches(): Promise<Branch[]> {
        return BranchRepository.getAllBranches()
    }

    static async createBranch(data: CreateBranchInput): Promise<Branch> {
        await BranchService.assertNamesFree(data)
        return BranchRepository.createBranch(data)
    }
    static async getBranchById(branchId: number): Promise<Branch | null> {
        return BranchRepository.getBranchById(branchId)
    }
    static async updateBranch(branchId: number, data: BranchUpdateInput): Promise<Branch> {
        await BranchService.assertNamesFree(data, branchId)
        return BranchRepository.updateBranch(branchId, data)
    }

    /** Two branches named alike, in either language, can't be told apart in the switcher or a staff member's task list. */
    private static async assertNamesFree(data: BranchUpdateInput, ownId?: number): Promise<void> {
        if (data.name === undefined && data.nameAr === undefined) return

        const others = (await BranchRepository.getAllBranches()).filter((branch) => branch.branchId !== ownId)
        for (const field of ['name', 'nameAr'] as const) {
            const wanted = data[field]?.toLowerCase()
            if (wanted !== undefined && others.some((branch) => branch[field]?.toLowerCase() === wanted)) {
                throw new DuplicateBranchNameError(field)
            }
        }
    }
}
