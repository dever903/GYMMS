import { describe, expect, it } from 'vitest';
import {
  blindIndexGymCode,
  computeTotpCode,
  decryptGymCode,
  encryptGymCode,
  generateTotpSecret,
  verifyTotp,
} from '../lib/gym-code-crypto';
import {
  findGymIdByPlainCode,
  getGymFeatureFlags,
  getOrCreateGymCodeEntry,
  listMailLogs,
  purgeExpiredMailLogs,
  recordMailLog,
  revealGymCodeForSuperAdmin,
  updateGymFeatureFlags,
} from '../lib/superadmin-store';
import { signAccessToken } from '../utils/jwt';
import { verifySuperAdminToken } from '../middleware/superadmin-auth';

describe('Super Admin Security, Gym Code Crypto & Feature Control', () => {
  it('encrypts/decrypts 6-digit Gym Code with AES-256-GCM and searches via HMAC blind index', () => {
    const encrypted = encryptGymCode('654321');
    expect(encrypted).not.toContain('654321');
    expect(decryptGymCode(encrypted)).toBe('654321');

    const entry = getOrCreateGymCodeEntry('test_gym_sa_1', '654321', 'owner_1');
    expect(entry.codeHmac).toBe(blindIndexGymCode('654321'));
    expect(findGymIdByPlainCode('654321')).toBe('test_gym_sa_1');
    expect(revealGymCodeForSuperAdmin('test_gym_sa_1')).toBe('654321');
  });

  it('generates and verifies RFC 6238 TOTP 2FA codes', () => {
    const secret = generateTotpSecret();
    const code = computeTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(secret, code)).toBe(true);
    expect(verifyTotp(secret, '000000')).toBe(false);
  });

  it('rejects gym owner JWT on Super Admin token verifier (namespace isolation)', () => {
    const ownerJwt = signAccessToken({
      sub: 'owner_1',
      gymId: 'gym_1',
      branchId: 'branch_1',
      role: 'GYM_OWNER',
      email: 'owner@gym.test',
    });
    expect(() => verifySuperAdminToken(ownerJwt)).toThrow();
  });

  it('updates feature flags and purges only expired mail logs', () => {
    const updated = updateGymFeatureFlags('test_gym_sa_2', {
      planTemplate: 'Basic',
      modules: { spend: false },
    });
    expect(getGymFeatureFlags('test_gym_sa_2').modules.spend).toBe(false);
    expect(updated.planTemplate).toBe('Basic');

    recordMailLog({
      gymId: 'test_gym_sa_2',
      gymName: 'Test Gym',
      recipient: 'a@b.com',
      subject: 'Test',
      type: 'OTP',
      status: 'SENT',
      providerMessageId: null,
      errorReason: null,
      triggerSource: 'test',
    });
    expect(listMailLogs().length).toBeGreaterThan(0);
    const purged = purgeExpiredMailLogs(10);
    expect(purged.deletedCount).toBe(0);
  });
});
