import crypto from 'node:crypto';
import { decryptGymCode } from './gym-code-crypto';
import { prisma } from './prisma';

const memoryVault = new Map<string, string>();

function useMemoryVault(): boolean {
  return Boolean(process.env.VITEST || process.env.DEV_IN_MEMORY_DB === 'true');
}

function getVaultKey(): Buffer {
  const configured = process.env.GYM_CODE_ENCRYPTION_KEY;
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error('GYM_CODE_ENCRYPTION_KEY must be configured (>= 32 chars) in production');
    }
    return Buffer.from(
      crypto.hkdfSync('sha256', configured, 'password-vault-salt', 'gym-os-password-vault-v1', 32)
    );
  }
  const ikm = configured || process.env.JWT_ACCESS_SECRET || 'dev-gym-code-key';
  return Buffer.from(
    crypto.hkdfSync('sha256', ikm, 'password-vault-salt', 'gym-os-password-vault-v1', 32)
  );
}

function encryptVaultPassword(plainPassword: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainPassword, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptVaultPassword(payload: string): string {
  if (!payload.startsWith('v2:')) {
    return decryptGymCode(payload);
  }
  const [, ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Invalid encrypted vault password format');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getVaultKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export async function saveEncryptedUserPassword(
  userId: string,
  gymId: string | null,
  plainPassword: string,
  role?: string
): Promise<void> {
  if (!userId || !plainPassword || role === 'SUPER_ADMIN') return;
  const encryptedPassword = encryptVaultPassword(plainPassword);
  memoryVault.set(userId, encryptedPassword);

  if (useMemoryVault()) return;

  try {
    await prisma.userPasswordVault.upsert({
      where: { userId },
      create: { userId, gymId, encryptedPassword },
      update: { gymId, encryptedPassword },
    });
  } catch (err) {
    console.warn('[PasswordVault] Failed to persist encrypted password:', err instanceof Error ? err.message : err);
  }
}

export async function getDecryptedUserPasswords(
  userIds: string[]
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) return {};

  const result: Record<string, string> = {};

  if (!useMemoryVault()) {
    try {
      const rows = await prisma.userPasswordVault.findMany({
        where: { userId: { in: unique } },
      });
      for (const row of rows) {
        try {
          result[row.userId] = decryptVaultPassword(row.encryptedPassword);
        } catch {
          // Ignore entries encrypted with an older key
        }
      }
    } catch (err) {
      console.warn('[PasswordVault] Failed to read password vault:', err instanceof Error ? err.message : err);
    }
  }

  for (const id of unique) {
    if (result[id] !== undefined) continue;
    const memEnc = memoryVault.get(id);
    if (!memEnc) continue;
    try {
      result[id] = decryptVaultPassword(memEnc);
    } catch {
      // Ignore
    }
  }

  return result;
}
