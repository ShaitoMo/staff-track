import { diffBranchLinks, linksAfterSave } from '@/lib/branch-link-diff';

describe('diffBranchLinks', () => {
    it('adds every desired link when there is nothing current', () => {
        const diff = diffBranchLinks([], [{ branchId: 1 }, { branchId: 2, machineEmployeeId: 'A1' }]);

        expect(diff.toAdd).toEqual([{ branchId: 1 }, { branchId: 2, machineEmployeeId: 'A1' }]);
        expect(diff.toRemove).toEqual([]);
        expect(diff.toUpdate).toEqual([]);
    });

    it('removes every current link when nothing is desired', () => {
        const diff = diffBranchLinks([{ branchId: 1 }, { branchId: 2 }], []);

        expect(diff.toAdd).toEqual([]);
        expect(diff.toRemove).toEqual([1, 2]);
        expect(diff.toUpdate).toEqual([]);
    });

    it('leaves an unchanged link alone', () => {
        const diff = diffBranchLinks(
            [{ branchId: 1, machineEmployeeId: 'A1' }],
            [{ branchId: 1, machineEmployeeId: 'A1' }],
        );

        expect(diff.toAdd).toEqual([]);
        expect(diff.toRemove).toEqual([]);
        expect(diff.toUpdate).toEqual([]);
    });

    it('treats undefined and empty-string machineEmployeeId as the same (no-op)', () => {
        const diff = diffBranchLinks(
            [{ branchId: 1, machineEmployeeId: undefined }],
            [{ branchId: 1, machineEmployeeId: '' }],
        );

        expect(diff.toUpdate).toEqual([]);
    });

    it('flags a branch that stays linked but whose machineEmployeeId changed as toUpdate, not toAdd/toRemove', () => {
        const diff = diffBranchLinks(
            [{ branchId: 1, machineEmployeeId: 'OLD' }],
            [{ branchId: 1, machineEmployeeId: 'NEW' }],
        );

        expect(diff.toAdd).toEqual([]);
        expect(diff.toRemove).toEqual([]);
        expect(diff.toUpdate).toEqual([{ branchId: 1, machineEmployeeId: 'NEW' }]);
    });

    it('handles a mixed diff: one added, one removed, one updated, one unchanged', () => {
        const current = [
            { branchId: 1, machineEmployeeId: 'A1' }, // unchanged
            { branchId: 2, machineEmployeeId: 'B1' }, // updated
            { branchId: 3 }, // removed
        ];
        const desired = [
            { branchId: 1, machineEmployeeId: 'A1' },
            { branchId: 2, machineEmployeeId: 'B2' },
            { branchId: 4, machineEmployeeId: 'D1' }, // added
        ];

        const diff = diffBranchLinks(current, desired);

        expect(diff.toAdd).toEqual([{ branchId: 4, machineEmployeeId: 'D1' }]);
        expect(diff.toRemove).toEqual([3]);
        expect(diff.toUpdate).toEqual([{ branchId: 2, machineEmployeeId: 'B2' }]);
    });
});

describe('linksAfterSave', () => {
    it('keeps only the changes that went through, so the failed ones still differ from the form', () => {
        // branch 1 removed; branch 2 relinked with a new number; branch 3 unlinked but not relinked; branch 4 untouched
        const current = [{ branchId: 1 }, { branchId: 2, machineEmployeeId: 'B1' }, { branchId: 3, machineEmployeeId: 'C1' }, { branchId: 4 }];

        expect(linksAfterSave(current, [1, 2, 3], [{ branchId: 2, machineEmployeeId: 'B2' }])).toEqual([
            { branchId: 4 },
            { branchId: 2, machineEmployeeId: 'B2' },
        ]);
    });

    it('changes nothing when every call failed', () => {
        expect(linksAfterSave([{ branchId: 1 }], [], [])).toEqual([{ branchId: 1 }]);
    });
});
