import 'dotenv/config';
import { createBackupSnapshot } from '../lib/backup-service';
import { prisma } from '../lib/prisma';

async function main() {
  const result = await createBackupSnapshot('manual');
  console.log(`[GYM OS Backup] Snapshot saved to: ${result.filePath}`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('[GYM OS Backup] Failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
