import { AppError } from '@/exceptions/app-error'

/** A period name already taken at that branch, or among the chain-wide periods (-> 409). */
export class DuplicatePeriodNameError extends AppError {
    readonly code = 'DUPLICATE_PERIOD_NAME'

    constructor(override readonly field: 'name' | 'nameAr' = 'name') {
        super('A period with this name already exists')
        this.name = 'DuplicatePeriodNameError'
    }
}
