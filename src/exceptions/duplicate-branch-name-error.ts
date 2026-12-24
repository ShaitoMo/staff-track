import { AppError } from '@/exceptions/app-error'

/** Another branch already has this name, in the language `field` names (-> 409). */
export class DuplicateBranchNameError extends AppError {
    readonly code = 'DUPLICATE_BRANCH_NAME'

    constructor(override readonly field: 'name' | 'nameAr') {
        super('A branch with this name already exists')
        this.name = 'DuplicateBranchNameError'
    }
}
