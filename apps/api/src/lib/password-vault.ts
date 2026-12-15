import { decryptGymCode, encryptGymCode } from './gym-code-crypto';
import { prisma } from './prisma';

const memoryVault = new Map<string, string>();

function useMemoryVault(): boolean {
  return Boolean(process.env.VITEST || process.env.DEV_IN_MEMORY_DB === 'true');
}

export async function saveEncryptedUserPassword(
  userId: string,
  gymId: string | null,
  plainPassword: string
): Promise<void> {
  if (!userId || !plainPassword) return;
  const encryptedPassword = encryptGymCode(plainPassword);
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
          result[row.userId] = decryptGymCode(row.encryptedPassword);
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
      result[id] = decryptGymCode(memEnc);
    } catch {
      // Ignore
    }
  }

  return result;
}
