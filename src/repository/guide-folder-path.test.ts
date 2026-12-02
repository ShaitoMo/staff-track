/**
 * Runs folderIdsOffPath's recursive SQL on a real Postgres, which a mocked db can't. Skipped unless
 * TEST_DATABASE_URL is set (CI's migrations job sets it). Works on a session-local temp table that
 * shadows guide_folders, over a single connection, so no stored data is read or changed.
 */
jest.mock('@/lib/db', () => {
    const { PrismaPg } = jest.requireActual<typeof import('@prisma/adapter-pg')>('@prisma/adapter-pg');
    const { PrismaClient } = jest.requireActual<typeof import('@prisma/client')>('@prisma/client');
    const adapter = new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL, max: 1, idleTimeoutMillis: 0 });

    return { db: new PrismaClient({ adapter }) };
});

import { db } from '@/lib/db';
import { GuideFolderRepository } from '@/repository/guide-folder-repository';

const describeWithDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeWithDb('GuideFolderRepository.folderIdsOffPath', () => {
    beforeAll(async () => {
        await db.$executeRaw`
            CREATE TEMP TABLE guide_folders (folder_id int, parent_folder_id int, is_active boolean)`;
        // 1 (on) > 2 (OFF) > 3 (on) > 4 (on);  1 > 5 (on);  6 (on) > 7 (OFF)
        await db.$executeRaw`
            INSERT INTO pg_temp.guide_folders VALUES
                (1, NULL, true), (2, 1, false), (3, 2, true), (4, 3, true),
                (5, 1, true), (6, NULL, true), (7, 6, false)`;
    }, 30_000); // the first query loads the Prisma engine and connects

    afterAll(async () => {
        await db.$disconnect();
    });

    it('includes a folder that is off itself', async () => {
        expect(await GuideFolderRepository.folderIdsOffPath([7])).toEqual(new Set([7]));
    });

    it('includes an active folder whose parent is off', async () => {
        expect(await GuideFolderRepository.folderIdsOffPath([3])).toEqual(new Set([3]));
    });

    it('includes an active folder whose grandparent is off', async () => {
        expect(await GuideFolderRepository.folderIdsOffPath([4])).toEqual(new Set([4]));
    });

    it('leaves out folders whose whole path is on, even when a sibling or child is off', async () => {
        expect(await GuideFolderRepository.folderIdsOffPath([1, 5, 6])).toEqual(new Set());
    });

    it('returns only the asked-for folders from a mixed batch', async () => {
        expect(await GuideFolderRepository.folderIdsOffPath([1, 3, 5, 7])).toEqual(new Set([3, 7]));
    });
});
