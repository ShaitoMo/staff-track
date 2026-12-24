jest.mock('@/repository/role-repository', () => ({ RoleRepository: { nameTaken: jest.fn(), createRole: jest.fn() } }));

import { DuplicateRoleNameError } from '@/exceptions/duplicate-role-name-error';
import { RoleRepository } from '@/repository/role-repository';
import { RoleService } from '@/services/role-service';

const nameTaken = RoleRepository.nameTaken as jest.Mock;
const createRole = RoleRepository.createRole as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('RoleService.createRole', () => {
    // a second "Manager" beside 'manager' would look the same on screen and hold none of its permissions
    it('refuses a name already taken regardless of case, before inserting', async () => {
        nameTaken.mockResolvedValue(true);

        await expect(RoleService.createRole({ name: 'Manager', nameAr: 'مدير' })).rejects.toThrow(DuplicateRoleNameError);
        expect(nameTaken).toHaveBeenCalledWith('Manager');
        expect(createRole).not.toHaveBeenCalled();
    });

    it('creates a new name with both languages', async () => {
        nameTaken.mockResolvedValue(false);

        await RoleService.createRole({ name: 'butcher', nameAr: 'لحام' });

        expect(createRole).toHaveBeenCalledWith({ name: 'butcher', nameAr: 'لحام' });
    });
});
