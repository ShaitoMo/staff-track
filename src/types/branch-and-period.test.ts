import { BranchUpdateSchema, CreateBranchSchema } from '@/types/branch';
import { CreatePeriodSchema, UpdatePeriodSchema } from '@/types/shift-period';

const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } }) => result.error?.issues.map((issue) => issue.path.join('.'));

describe('names in both languages', () => {
    it('requires the Arabic name on a new branch, and trims it', () => {
        expect(paths(CreateBranchSchema.safeParse({ name: 'Hamra' }))).toEqual(['nameAr']);
        expect(CreateBranchSchema.parse({ name: 'Hamra', nameAr: ' الحمرا ' }).nameAr).toBe('الحمرا');
    });

    it('requires the Arabic name on a new period', () => {
        const period = { name: 'Morning', defaultStart: '07:00', defaultEnd: '15:00' };

        expect(paths(CreatePeriodSchema.safeParse(period))).toEqual(['nameAr']);
        expect(CreatePeriodSchema.safeParse({ ...period, nameAr: 'صباحي' }).success).toBe(true);
    });

    it('lets an edit send only the Arabic name, but not a blank one', () => {
        for (const schema of [BranchUpdateSchema, UpdatePeriodSchema]) {
            expect(schema.safeParse({ nameAr: 'الحمرا' }).success).toBe(true);
            expect(schema.safeParse({ nameAr: ' ' }).success).toBe(false);
        }
    });
});
