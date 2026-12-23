jest.mock('@/lib/db', () => ({ db: {} }));
jest.mock('@/repository/guide-folder-repository', () => ({
    GuideFolderRepository: { getFolderInSection: jest.fn(), createFolder: jest.fn(), reactivateFolder: jest.fn() },
}));

import { GuideFolderService } from '@/services/guide-folder-service';
import { GuideFolderRecord, GuideFolderRepository } from '@/repository/guide-folder-repository';
import { BranchSectionView } from '@/types/shelf-guide';
import { GuideFolderNotFoundError } from '@/exceptions/guide-folder-not-found-error';
import { InactiveGuideParentError } from '@/exceptions/inactive-guide-parent-error';

const getFolderInSection = GuideFolderRepository.getFolderInSection as jest.Mock;
const createFolder = GuideFolderRepository.createFolder as jest.Mock;
const reactivateFolder = GuideFolderRepository.reactivateFolder as jest.Mock;

const section = (isActive = true): BranchSectionView => ({
    branchSectionId: 4, branchId: 1, branchName: 'Hamra', branchNameAr: null, sectionTypeId: 2, name: 'Dairy fridge', nameAr: null, displayOrder: 0, isActive,
});

const folder = (overrides: Partial<GuideFolderRecord> & { branchSectionId?: number; isActive?: boolean } = {}): GuideFolderRecord => ({
    view: {
        folderId: 9,
        branchSectionId: overrides.branchSectionId ?? 4,
        parentFolderId: null,
        name: 'Top shelf',
        nameAr: null,
        displayOrder: 0,
        isActive: overrides.isActive ?? true,
    },
    branchId: 1,
    sectionActive: overrides.sectionActive ?? true,
    parentActive: overrides.parentActive ?? true,
    visibleToStaff: (overrides.isActive ?? true) && (overrides.sectionActive ?? true),
});

beforeEach(() => {
    jest.resetAllMocks();
});

describe('GuideFolderService.createFolder', () => {
    it('creates at the section root when no parent is given', async () => {
        await GuideFolderService.createFolder(section(), { name: 'Top shelf', nameAr: 'الرف العلوي' });

        expect(createFolder).toHaveBeenCalledWith({ branchSectionId: 4, parentFolderId: null, name: 'Top shelf', nameAr: 'الرف العلوي' });
    });

    it('refuses to create inside an inactive section or under an inactive parent', async () => {
        await expect(GuideFolderService.createFolder(section(false), { name: 'x', nameAr: 'س' })).rejects.toThrow(InactiveGuideParentError);

        getFolderInSection.mockResolvedValue(folder({ isActive: false }));
        await expect(GuideFolderService.createFolder(section(), { name: 'x', nameAr: 'س', parentFolderId: 9 })).rejects.toThrow(InactiveGuideParentError);

        expect(createFolder).not.toHaveBeenCalled();
    });

    it("checks the parent belongs to this section", async () => {
        getFolderInSection.mockRejectedValue(new GuideFolderNotFoundError());

        await expect(GuideFolderService.createFolder(section(), { name: 'x', nameAr: 'س', parentFolderId: 9 })).rejects.toThrow(GuideFolderNotFoundError);
        expect(getFolderInSection).toHaveBeenCalledWith(4, 9);
    });
});

describe('GuideFolderService.reactivateFolder', () => {
    it('refuses while its section or parent is still inactive', async () => {
        await expect(GuideFolderService.reactivateFolder(folder({ sectionActive: false }))).rejects.toThrow(InactiveGuideParentError);
        await expect(GuideFolderService.reactivateFolder(folder({ parentActive: false }))).rejects.toThrow(InactiveGuideParentError);
        expect(reactivateFolder).not.toHaveBeenCalled();
    });

    it('reactivates the subtree', async () => {
        reactivateFolder.mockResolvedValue({ folders: 2, images: 3 });

        await expect(GuideFolderService.reactivateFolder(folder())).resolves.toEqual({ folders: 2, images: 3 });
        expect(reactivateFolder).toHaveBeenCalledWith(9, expect.any(Date));
    });
});
