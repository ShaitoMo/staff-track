import { isRoleFormValid, validateRoleForm } from '@/lib/role-form-validation';

describe('validateRoleForm', () => {
    it.each([3, 50])('accepts a name of %d characters', (length) => {
        expect(isRoleFormValid(validateRoleForm({ name: 'a'.repeat(length), nameAr: 'لحام' }))).toBe(true);
    });

    it.each([0, 2, 51])('rejects a name of %d characters', (length) => {
        expect(validateRoleForm({ name: 'a'.repeat(length), nameAr: 'لحام' }).name).toBeDefined();
    });

    it('validates the trimmed name, so padding cannot reach the minimum', () => {
        expect(validateRoleForm({ name: '  ab  ', nameAr: 'لحام' }).name).toBeDefined();
        expect(isRoleFormValid(validateRoleForm({ name: '  abc  ', nameAr: 'لحام' }))).toBe(true);
    });

    it.each(['', ' ', 'ل', 'ل'.repeat(51)])('rejects an Arabic name of %j, blaming only that field', (nameAr) => {
        expect(Object.keys(validateRoleForm({ name: 'butcher', nameAr }))).toEqual(['nameAr']);
    });
});
