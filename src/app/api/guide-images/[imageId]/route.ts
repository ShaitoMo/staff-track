import { NextRequest, NextResponse } from 'next/server'
import { recordAudit } from '@/lib/audit'
import { requireAuthenticated, parseJsonBody, parseNumericId } from '@/lib/route-utils'
import { guideErrorResponse } from '@/lib/guide-errors'
import { requireGuideAccess } from '@/lib/rbac'
import { GuideImageService } from '@/services/guide-image-service'
import { UpdateGuideImageSchema } from '@/types/shelf-guide'
import { GuideImageNotFoundError } from '@/exceptions/guide-image-not-found-error'
import { invalidIdResponse } from '@/lib/error-response'

/** PATCH /api/guide-images/:id — `title` (blank clears it) and/or a fresh photoKey + thumbKey pair to replace the files. */
export async function PATCH(
    req: NextRequest,
    ctx: RouteContext<'/api/guide-images/[imageId]'>
) {
    const imageId = parseNumericId((await ctx.params).imageId);

    if (imageId === null) {
        return invalidIdResponse('imageId');
    }

    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    const parsed = await parseJsonBody(req, UpdateGuideImageSchema);

    if (parsed.error) {
        return parsed.error;
    }

    try {
        const existing = await GuideImageService.getImage(imageId);
        requireGuideAccess(user, existing, GuideImageNotFoundError, 'edit')
        const image = await GuideImageService.updateImage(existing, parsed.data);
        await recordAudit(req, user.userId, {
            action: 'guidePhoto.update',
            entityId: imageId,
            branchId: existing.branchId,
            before: existing.view,
            after: image.view,
        })
        return NextResponse.json(image.view, { status: 200 });
    } catch (error) {
        return guideErrorResponse(error, 'Failed to update photo');
    }
}

/** DELETE /api/guide-images/:id — deletes the photo for good, row and both files. */
export async function DELETE(
    req: NextRequest,
    ctx: RouteContext<'/api/guide-images/[imageId]'>
) {
    const imageId = parseNumericId((await ctx.params).imageId);

    if (imageId === null) {
        return invalidIdResponse('imageId');
    }

    const user = requireAuthenticated(req);

    if (user instanceof NextResponse) {
        return user;
    }

    try {
        const existing = await GuideImageService.getImage(imageId);
        requireGuideAccess(user, existing, GuideImageNotFoundError, 'edit')
        await GuideImageService.deleteImage(imageId);
        await recordAudit(req, user.userId, { action: 'guidePhoto.delete', entityId: imageId, branchId: existing.branchId, before: existing.view })
        return new NextResponse(null, { status: 204 });
    } catch (error) {
        return guideErrorResponse(error, 'Failed to delete photo');
    }
}
