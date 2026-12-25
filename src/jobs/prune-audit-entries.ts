/**
 * Daily cleanup job — run from cron: `npm run job:prune-audit`. Deletes audit entries older than
 * 12 months (see AuditService.deleteExpired). Idempotent — safe to rerun or run late.
 */
import 'dotenv/config';
import { AuditService } from '@/services/audit-service';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';

async function main() {
    const deleted = await AuditService.deleteExpired(new Date());

    logger.info({ job: 'prune-audit-entries', entriesDeleted: deleted }, 'Run complete');
}

main()
    .catch((error) => {
        logger.error({ job: 'prune-audit-entries', err: error }, 'Run failed');
        process.exit(1);
    })
    .finally(async () => {
        await db.$disconnect();
    });
