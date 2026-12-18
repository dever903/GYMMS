import express, { Request, Response, Router } from 'express';
import { z } from 'zod';
import {
  ackCommand,
  buildAdmsCommandText,
  deleteDevice,
  findDeviceById,
  findDeviceBySn,
  listAllAttendance,
  listAllCommands,
  listAllDevices,
  listAttendanceForGym,
  listCommandsForGym,
  listDevicesForGym,
  memberCodeToPin,
  popPendingCommandsForSn,
  queueCommand,
  queueMemberBiometricSync,
  recordDeviceHeartbeat,
  recordPunchLog,
  registerDevice,
  sanitizePin,
} from '../lib/biometric-store';
import type { PermissionModule } from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { requireSuperAdmin } from '../middleware/superadmin-auth';
import { AppError, asyncHandler } from '../utils/errors';
import { classifyMember } from '../utils/member-classification';

const VERIFY_MODE_MAP: Record<string, string> = {
  '0': 'PASSWORD',
  '1': 'FINGERPRINT',
  '2': 'CARD',
  '4': 'CARD',
  '15': 'FACE',
};

function readSnParam(req: Request): string {
  const raw = req.query.SN ?? req.query.sn;
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function getRegisteredDeviceOrReject(req: Request, res: Response) {
  const sn = readSnParam(req);
  if (!sn) {
    res.type('text/plain').status(400).send('ERROR: MISSING SN');
    return null;
  }
  const device = findDeviceBySn(sn);
  if (!device) {
    res.type('text/plain').status(404).send('ERROR: UNKNOWN DEVICE');
    return null;
  }
  return device;
}

function extractRawBodyText(req: Request): string {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  const raw = (req as Request & { rawBody?: Buffer }).rawBody;
  if (raw && raw.length > 0) return raw.toString('utf8');
  if (req.body && typeof req.body === 'object') {
    const entries = Object.entries(req.body as Record<string, unknown>);
    if (entries.length > 0) {
      return entries.map(([k, v]) => (v === '' ? k : `${k}=${String(v)}`)).join('\n');
    }
  }
  return '';
}

function parseDeviceDateToIso(value: string): string {
  const trimmed = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/.exec(trimmed);
  if (match) {
    // ADMS terminal clock is configured with TimeZone=5.5 (IST)
    const parsed = new Date(`${match[1]}T${match[2]}+05:30`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
}

// =============================================================================
// Public eSSL / ZKTeco ADMS (iClock) device protocol router — mounted at /iclock
// Authenticated strictly by registered device serial number (?SN=...).
// =============================================================================
export const iclockRouter = Router();

iclockRouter.use(
  express.text({ type: ['text/*', 'application/octet-stream'], limit: '2mb' })
);

iclockRouter.get('/cdata', (req, res) => {
  const device = getRegisteredDeviceOrReject(req, res);
  if (!device) return;
  recordDeviceHeartbeat(device.serialNumber);

  if (req.query.options === 'all') {
    const options = [
      `GET OPTION FROM: ${device.serialNumber}`,
      'ATTLOGStamp=0',
      'OPERLOGStamp=0',
      'ATTPHOTOStamp=0',
      'ErrorDelay=30',
      'Delay=10',
      'TransTimes=00:00;14:05',
      'TransInterval=1',
      'TransFlag=1111000000',
      'TimeZone=5.5',
      'Realtime=1',
      'Encrypt=0',
    ].join('\n');
    res.type('text/plain').send(`${options}\n`);
    return;
  }

  res.type('text/plain').send('OK');
});

iclockRouter.post(
  '/cdata',
  asyncHandler(async (req, res) => {
    const device = getRegisteredDeviceOrReject(req, res);
    if (!device) return;
    recordDeviceHeartbeat(device.serialNumber);

    const table = typeof req.query.table === 'string' ? req.query.table.toUpperCase() : 'ATTLOG';
    if (table !== 'ATTLOG') {
      res.type('text/plain').send('OK: 0');
      return;
    }

    const bodyText = extractRawBodyText(req);
    const lines = bodyText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      res.type('text/plain').send('OK: 0');
      return;
    }

    const members = await prisma.member.findMany({
      where: { gymId: device.gymId, status: { not: 'ARCHIVED' } },
      select: { id: true, memberCode: true, fullName: true },
    });

    const byPin = new Map<string, (typeof members)[number]>();
    const byCode = new Map<string, (typeof members)[number]>();
    for (const m of members) {
      byCode.set(m.memberCode.toUpperCase(), m);
      byPin.set(memberCodeToPin(m.memberCode).toUpperCase(), m);
    }

    let saved = 0;
    for (const line of lines) {
      const parts = line.split('\t');
      if (parts.length < 2) continue;
      const pin = sanitizePin(parts[0]);
      const punchedAt = parseDeviceDateToIso(parts[1]);
      const verifyRaw = (parts[3] ?? '').trim();
      const verifyMode = VERIFY_MODE_MAP[verifyRaw] || verifyRaw || 'BIOMETRIC';

      const pinUpper = pin.toUpperCase();
      const matched =
        byPin.get(pinUpper) ??
        byCode.get(pinUpper) ??
        members.find((m) => m.memberCode.toUpperCase().endsWith(pinUpper));

      recordPunchLog({
        gymId: device.gymId,
        deviceId: device.id,
        deviceSn: device.serialNumber,
        memberId: matched?.id,
        memberCode: matched?.memberCode,
        memberName: matched?.fullName,
        pin,
        punchedAt,
        verifyMode,
      });
      saved += 1;
    }

    res.type('text/plain').send(`OK: ${saved}`);
  })
);

iclockRouter.get('/getrequest', (req, res) => {
  const device = getRegisteredDeviceOrReject(req, res);
  if (!device) return;
  recordDeviceHeartbeat(device.serialNumber);

  const pending = popPendingCommandsForSn(device.serialNumber);
  if (pending.length === 0) {
    res.type('text/plain').send('OK');
    return;
  }
  const payload = pending.map((c) => `C:${c.cmdId}:${c.commandText}`).join('\n');
  res.type('text/plain').send(`${payload}\n`);
});

iclockRouter.post('/devicecmd', (req, res) => {
  const device = getRegisteredDeviceOrReject(req, res);
  if (!device) return;
  recordDeviceHeartbeat(device.serialNumber);

  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const obj = req.body as Record<string, unknown>;
    if (obj.ID !== undefined && obj.Return !== undefined) {
      ackCommand(device.serialNumber, String(obj.ID), String(obj.Return));
      res.type('text/plain').send('OK');
      return;
    }
  }

  const bodyText = extractRawBodyText(req);
  for (const line of bodyText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const params = new URLSearchParams(trimmed);
    const id = params.get('ID');
    const ret = params.get('Return');
    if (id !== null && ret !== null) {
      ackCommand(device.serialNumber, id, ret);
    }
  }

  res.type('text/plain').send('OK');
});

// =============================================================================
// Management API router — mounted at /api/biometric
// =============================================================================
const biometricRouter = Router();

const deviceCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  brand: z.enum(['ESSL', 'ZKTECO', 'OTHER']).optional().default('ESSL'),
  serialNumber: z.string().trim().min(3).max(64),
  connectionType: z.enum(['ADMS', 'LAN_BRIDGE', 'USB']).optional().default('ADMS'),
  branchName: z.string().trim().max(80).optional(),
});

const superAdminDeviceCreateSchema = deviceCreateSchema.extend({
  gymId: z.string().trim().min(1),
});

const syncMemberSchema = z.object({
  memberId: z.string().trim().min(1),
  action: z.enum(['ENABLE', 'BLOCK', 'SET_EXPIRY', 'DELETE', 'SYNC']),
  deviceId: z.string().trim().min(1).optional(),
  endDate: z.string().trim().optional(),
});

const superAdminSyncMemberSchema = syncMemberSchema.extend({
  gymId: z.string().trim().min(1),
});

const manualPunchSchema = z.object({
  deviceId: z.string().trim().min(1).optional(),
  memberId: z.string().trim().min(1).optional(),
  pin: z.string().trim().max(24).optional(),
  verifyMode: z.string().trim().max(32).optional(),
  punchedAt: z.string().trim().optional(),
});

const BIOMETRIC_VIEW_ROLES = [
  'SUPER_ADMIN',
  'GYM_OWNER',
  'BRANCH_MANAGER',
  'RECEPTIONIST',
] as const;
const BIOMETRIC_EDIT_ROLES = ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER'] as const;

async function enqueueMemberActionForGym(
  gymId: string,
  input: z.infer<typeof syncMemberSchema>
) {
  const member = await prisma.member.findFirst({
    where: { id: input.memberId, gymId },
    select: {
      id: true,
      memberCode: true,
      fullName: true,
      status: true,
      memberships: {
        where: { status: { not: 'CANCELLED' } },
        orderBy: { endDate: 'desc' },
        take: 1,
        select: { endDate: true, status: true },
      },
    },
  });
  if (!member) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this gym');
  }

  const devices = input.deviceId
    ? (() => {
        const dev = findDeviceById(input.deviceId, gymId);
        if (!dev) {
          throw new AppError(404, 'DEVICE_NOT_FOUND', 'Biometric device not found for this gym');
        }
        return [dev];
      })()
    : listDevicesForGym(gymId);

  if (devices.length === 0) {
    throw new AppError(400, 'NO_DEVICE', 'No biometric device is registered for this gym');
  }

  const pin = memberCodeToPin(member.memberCode);
  const latestEnd = input.endDate ?? member.memberships[0]?.endDate ?? null;
  const commandText = buildAdmsCommandText({
    action: input.action,
    pin,
    name: member.fullName,
    endDate: latestEnd,
  });

  const commands = devices.map((device) =>
    queueCommand({
      gymId,
      deviceId: device.id,
      deviceSn: device.serialNumber,
      memberId: member.id,
      pin,
      action: input.action,
      commandText,
    })
  );

  return { member: { id: member.id, memberCode: member.memberCode, fullName: member.fullName }, commands };
}

// --- Gym Tenant Endpoints ---

biometricRouter.get(
  '/overview',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'view', [...BIOMETRIC_VIEW_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    res.json({
      success: true,
      data: {
        devices: listDevicesForGym(gymId),
        attendance: listAttendanceForGym(gymId, 100),
        commands: listCommandsForGym(gymId, 100),
      },
    });
  })
);

biometricRouter.post(
  '/devices',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'edit', [...BIOMETRIC_EDIT_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = deviceCreateSchema.parse(req.body);
    const device = registerDevice({ gymId, ...body });
    res.status(201).json({ success: true, data: device });
  })
);

biometricRouter.delete(
  '/devices/:id',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'edit', [...BIOMETRIC_EDIT_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const deleted = deleteDevice(String(req.params.id), gymId);
    if (!deleted) {
      throw new AppError(404, 'DEVICE_NOT_FOUND', 'Biometric device not found');
    }
    res.json({ success: true, data: { deleted: true } });
  })
);

biometricRouter.post(
  '/sync-member',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'edit', [...BIOMETRIC_EDIT_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = syncMemberSchema.parse(req.body);
    const result = await enqueueMemberActionForGym(gymId, body);
    res.status(201).json({ success: true, data: result });
  })
);

biometricRouter.post(
  '/sync-all',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'edit', [...BIOMETRIC_EDIT_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const devices = listDevicesForGym(gymId);
    if (devices.length === 0) {
      throw new AppError(400, 'NO_DEVICE', 'Register at least one biometric device before syncing');
    }

    const members = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      select: {
        id: true,
        memberCode: true,
        fullName: true,
        status: true,
        memberships: {
          select: {
            id: true,
            planId: true,
            status: true,
            startDate: true,
            endDate: true,
            priceAtPurchase: true,
            plan: {
              select: { id: true, name: true, price: true, durationDays: true, planType: true },
            },
          },
        },
        invoices: {
          select: {
            dueAmount: true,
            paidAmount: true,
            totalAmount: true,
            status: true,
            issuedAt: true,
            payments: { select: { paidAt: true, status: true, amount: true } },
          },
        },
      },
    });

    let commandCount = 0;
    for (const member of members) {
      const classified = classifyMember(member);
      const queued = queueMemberBiometricSync(gymId, {
        id: member.id,
        memberCode: member.memberCode,
        fullName: member.fullName,
        endDate: classified.latestMembership?.endDate ?? null,
        active: classified.isRunning,
      });
      commandCount += queued.length;
    }

    res.status(201).json({
      success: true,
      data: { memberCount: members.length, deviceCount: devices.length, commandCount },
    });
  })
);

biometricRouter.post(
  '/manual-punch',
  requireAuth,
  requireTenant,
  requireModulePermission('biometric' as PermissionModule, 'edit', [...BIOMETRIC_VIEW_ROLES]),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = manualPunchSchema.parse(req.body);

    const device = body.deviceId
      ? findDeviceById(body.deviceId, gymId)
      : listDevicesForGym(gymId)[0];

    let member: { id: string; memberCode: string; fullName: string } | null = null;
    if (body.memberId) {
      member = await prisma.member.findFirst({
        where: { id: body.memberId, gymId },
        select: { id: true, memberCode: true, fullName: true },
      });
      if (!member) {
        throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this gym');
      }
    }

    const pin = body.pin || (member ? memberCodeToPin(member.memberCode) : 'MANUAL');
    const entry = recordPunchLog({
      gymId,
      deviceId: device?.id ?? 'manual',
      deviceSn: device?.serialNumber ?? 'MANUAL',
      memberId: member?.id,
      memberCode: member?.memberCode,
      memberName: member?.fullName,
      pin,
      punchedAt: body.punchedAt,
      verifyMode: body.verifyMode || 'MANUAL',
    });

    res.status(201).json({ success: true, data: entry });
  })
);

// --- SuperAdmin Endpoints ---

biometricRouter.get(
  '/superadmin/overview',
  requireSuperAdmin,
  asyncHandler(async (_req, res) => {
    const devices = listAllDevices();
    const attendance = listAllAttendance(150);
    const commands = listAllCommands(150);
    const gymIds = Array.from(
      new Set([
        ...devices.map((d) => d.gymId),
        ...attendance.map((a) => a.gymId),
        ...commands.map((c) => c.gymId),
      ])
    );

    const gyms =
      gymIds.length > 0
        ? await prisma.gym.findMany({
            where: { id: { in: gymIds } },
            select: { id: true, name: true },
          })
        : [];
    const gymNameById = new Map(gyms.map((g) => [g.id, g.name]));

    res.json({
      success: true,
      data: {
        devices: devices.map((d) => ({ ...d, gymName: gymNameById.get(d.gymId) ?? d.gymId })),
        commands: commands.map((c) => ({ ...c, gymName: gymNameById.get(c.gymId) ?? c.gymId })),
        attendance: attendance.map((a) => ({
          ...a,
          gymName: gymNameById.get(a.gymId) ?? a.gymId,
        })),
      },
    });
  })
);

biometricRouter.post(
  '/superadmin/devices',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const body = superAdminDeviceCreateSchema.parse(req.body);
    const gym = await prisma.gym.findUnique({
      where: { id: body.gymId },
      select: { id: true, name: true },
    });
    if (!gym) {
      throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');
    }
    const device = registerDevice(body);
    res.status(201).json({ success: true, data: { ...device, gymName: gym.name } });
  })
);

biometricRouter.delete(
  '/superadmin/devices/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const deleted = deleteDevice(String(req.params.id));
    if (!deleted) {
      throw new AppError(404, 'DEVICE_NOT_FOUND', 'Biometric device not found');
    }
    res.json({ success: true, data: { deleted: true } });
  })
);

biometricRouter.post(
  '/superadmin/sync-member',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const body = superAdminSyncMemberSchema.parse(req.body);
    const result = await enqueueMemberActionForGym(body.gymId, body);
    res.status(201).json({ success: true, data: result });
  })
);

biometricRouter.get(
  '/superadmin/members/:gymId',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.gymId).trim();
    const members = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      orderBy: { fullName: 'asc' },
      select: { id: true, memberCode: true, fullName: true, status: true },
    });
    res.json({ success: true, data: members });
  })
);

export default biometricRouter;
