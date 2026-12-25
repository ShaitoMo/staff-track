import { isIP } from 'node:net';
import { NextRequest } from 'next/server';
import { AuditService } from '@/services/audit-service';
import { AuditEvent } from '@/types/audit';

/**
 * The caller's address as the host reports it. Vercel sets both headers itself, so a client can't
 * forge them there; behind another host, check that it does the same before trusting this.
 */
function clientIp(req: NextRequest): string | null {
    const address = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim();
    return address && isIP(address) ? address : null;
}

/**
 * Adds one entry to the audit log. Every route that changes something calls it, once the change is
 * saved (audit-coverage.test.ts checks). It never throws, so it can't undo or fail what was done.
 */
export async function recordAudit(req: NextRequest, userId: number, event: AuditEvent): Promise<void> {
    await AuditService.record(event, { userId, ip: clientIp(req) });
}

/** A refused sign-in. Attempts made while the number is locked out aren't recorded. */
export async function recordFailedSignIn(req: NextRequest, phone: string): Promise<void> {
    await AuditService.recordFailedSignIn(phone, clientIp(req));
}
