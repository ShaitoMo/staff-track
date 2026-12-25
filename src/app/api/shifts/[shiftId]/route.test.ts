import { NextRequest } from 'next/server'

// auth.ts pulls in `jose` (ESM-only); the service and logger would reach for Prisma and pino.
jest.mock('@/lib/auth', () => ({ getCurrentUser: jest.fn() }))
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }))
jest.mock('@/lib/audit', () => ({ recordAudit: jest.fn() }))
jest.mock('@/services/shift-service', () => ({ ShiftService: { getShiftById: jest.fn(), deleteShift: jest.fn() } }))

import { recordAudit } from '@/lib/audit'
import { getCurrentUser } from '@/lib/auth'
import { ShiftService } from '@/services/shift-service'
import { DELETE } from './route'

const shift = { shift_id: 5, user_id: 7, branch_id: 1, start_time: '08:00' }
const remove = () => DELETE(
    new NextRequest('http://localhost/api/shifts/5', { method: 'DELETE' }),
    { params: Promise.resolve({ shiftId: '5' }) },
)

beforeEach(() => {
    jest.resetAllMocks();
    (getCurrentUser as jest.Mock).mockReturnValue({ userId: 2, role: 'manager', branchIds: [1] });
    (ShiftService.getShiftById as jest.Mock).mockResolvedValue(shift)
})

describe('DELETE /api/shifts/:shiftId: audit', () => {
    it('records the shift as it was before it went', async () => {
        expect((await remove()).status).toBe(204)
        expect(recordAudit).toHaveBeenCalledWith(expect.anything(), 2, { action: 'shift.delete', entityId: 5, before: shift })
    })

    it('records nothing when the delete failed', async () => {
        (ShiftService.deleteShift as jest.Mock).mockRejectedValue(new Error('db down'))

        expect((await remove()).status).toBe(500)
        expect(recordAudit).not.toHaveBeenCalled()
    })
})
