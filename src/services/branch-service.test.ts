jest.mock('@/repository/branch-repository', () => ({
    BranchRepository: { getAllBranches: jest.fn(), createBranch: jest.fn(), updateBranch: jest.fn() },
}))

import { BranchRepository } from '@/repository/branch-repository'
import { BranchService } from './branch-service'

const createBranch = BranchRepository.createBranch as jest.Mock
const updateBranch = BranchRepository.updateBranch as jest.Mock

beforeEach(() => {
    jest.resetAllMocks()
    ;(BranchRepository.getAllBranches as jest.Mock).mockResolvedValue([
        { branchId: 1, name: 'Hamra', nameAr: 'الحمرا' },
        { branchId: 2, name: 'Verdun', nameAr: null },
    ])
})

describe('a branch name already taken', () => {
    it.each([
        ['name', { name: 'hamra', nameAr: 'شارع الحمرا' }],
        ['nameAr', { name: 'Hamra Street', nameAr: 'الحمرا' }],
    ])('refuses a new branch, blaming %s', async (field, data) => {
        await expect(BranchService.createBranch(data)).rejects.toMatchObject({ code: 'DUPLICATE_BRANCH_NAME', field })
        expect(createBranch).not.toHaveBeenCalled()
    })

    it("refuses renaming a branch to another's name, but lets it keep its own", async () => {
        await expect(BranchService.updateBranch(2, { nameAr: 'الحمرا' })).rejects.toMatchObject({ field: 'nameAr' })

        await BranchService.updateBranch(1, { name: 'HAMRA', nameAr: 'الحمرا' })
        expect(updateBranch).toHaveBeenCalledTimes(1)
    })

    it('lets an edit leave the names out, even beside a branch with no Arabic name', async () => {
        await BranchService.updateBranch(1, { location: 'Beirut' })
        expect(updateBranch).toHaveBeenCalledWith(1, { location: 'Beirut' })
    })
})
