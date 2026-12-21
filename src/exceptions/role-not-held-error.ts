import { AppError } from '@/exceptions/app-error'

/** A shift worked as a role the person doesn't hold; also the answer for a role that doesn't exist. */
export class RoleNotHeldError extends AppError {
    readonly code = 'ROLE_NOT_HELD'
    override readonly field = 'role_id'

    constructor(message = 'This person does not hold the role') {
        super(message)
        this.name = 'RoleNotHeldError'
    }
}
