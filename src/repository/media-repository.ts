import { Media as MediaRow } from "@prisma/client";
import { db } from "@/lib/db";
import { MediaRecordView } from "@/types/media";

export class MediaRepository {
    static async getMediaById(mediaId: number): Promise<MediaRecordView | null> {
        const media = await db.media.findUnique({
            where: { mediaId },
        });

        return media ? MediaRepository.toView(media) : null;
    }

    /** Which of these object keys a media row still points at. */
    static async getReferencedFilePaths(filePaths: string[]): Promise<Set<string>> {
        const media = await db.media.findMany({
            where: { filePath: { in: filePaths } },
            select: { filePath: true },
        });

        return new Set(media.map((row) => row.filePath));
    }

    private static toView(media: MediaRow): MediaRecordView {
        return {
            media_id: media.mediaId,
            task_instance_id: media.taskInstanceId,
            file_path: media.filePath,
            uploaded_by: media.uploadedBy,
            server_timestamp: media.serverTimestamp,
        };
    }
}
