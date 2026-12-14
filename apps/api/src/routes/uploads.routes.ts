import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requirePermission, requireTenant } from '../middleware/auth';
import {
  generateCloudinaryUploadSignature,
  isCloudinaryConfigured,
} from '../utils/cloudinary';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();
router.use(requireAuth, requireTenant);

const signatureSchema = z.object({
  purpose: z.enum(['member_photo', 'gym_logo', 'document', 'website_asset']).default('member_photo'),
});

// GET /api/uploads/status
router.get(
  '/status',
  asyncHandler(async (_req, res) => {
    res.json({
      success: true,
      data: {
        configured: isCloudinaryConfigured(),
      },
    });
  })
);

// POST /api/uploads/signature
router.post(
  '/signature',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    if (!isCloudinaryConfigured()) {
      throw new AppError(503, 'CLOUDINARY_NOT_CONFIGURED', 'Cloudinary credentials are not configured');
    }

    const { purpose } = signatureSchema.parse(req.body ?? {});
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { gymCode: true } });
    const folderKey = gym?.gymCode || gymId;
    const folder = `gym-os/${folderKey}/${purpose}`;
    const payload = generateCloudinaryUploadSignature({ folder });

    res.json({
      success: true,
      data: payload,
    });
  })
);

export default router;
