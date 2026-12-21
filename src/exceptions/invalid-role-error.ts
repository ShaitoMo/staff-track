import { AppError } from '@/exceptions/app-error'

export class InvalidRoleError extends AppError {
    readonly code = 'INVALID_ROLE'
    override readonly field = 'roleIds'

    constructor(message = 'Invalid roleIds') {
        super(message)
        this.name = 'InvalidRoleError'
    }
}
