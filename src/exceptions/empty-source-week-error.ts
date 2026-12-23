import { AppError } from '@/exceptions/app-error'

/** Copy week was asked to copy from a week with no shifts (-> 409), so there is nothing to copy. */
export class EmptySourceWeekError extends AppError {
    readonly code = 'EMPTY_SOURCE_WEEK'

    constructor(message = "The previous week has no shifts, so there's nothing to copy.") {
        super(message)
        this.name = 'EmptySourceWeekError'
    }
}
