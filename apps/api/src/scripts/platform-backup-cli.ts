import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createBackupSnapshot, resolveSafeBackupPath } from '../lib/backup-service';
import { prisma } from '../lib/prisma';

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'backup';
  const fileIdx = args.indexOf('--file');
  const fileArg = fileIdx >= 0 ? args[fileIdx + 1] : undefined;
  const dryRun = args.includes('--dry-run');

  if (cmd === 'backup') {
    const res = await createBackupSnapshot('manual');
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(res.filePath)).digest('hex');
    console.log(`[Platform Backup] Created: ${res.filePath}`);
    console.log(`[Platform Backup] SHA-256: ${sha256}`);
    await prisma.$disconnect();
    return;
  }

  if (!fileArg) {
    console.error('Usage: --file <filename.json>');
    process.exit(1);
  }

  const resolved = resolveSafeBackupPath(fileArg) || (fs.existsSync(fileArg) ? fileArg : null);
  if (!resolved) {
    console.error(`Backup file not found: ${fileArg}`);
    process.exit(1);
  }

  const content = fs.readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(content);
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');

  if (cmd === 'verify') {
    console.log(`[Verify Backup] File: ${resolved}`);
    console.log(`[Verify Backup] SHA-256: ${sha256}`);
    console.log(`[Verify Backup] Exported At: ${parsed.exportedAt}`);
    console.log(
      `[Verify Backup] Rows -> gyms=${parsed.tables?.gyms?.length ?? 0}, members=${parsed.tables?.members?.length ?? 0}, payments=${parsed.tables?.payments?.length ?? 0}`
    );
    await prisma.$disconnect();
    return;
  }

  if (cmd === 'restore') {
    if (!dryRun) {
      console.error('[Restore Backup] Refusing live restore without --dry-run preview first.');
      process.exit(1);
    }
    console.log('[Restore Dry-Run] Verified manifest & row counts:', {
      exportedAt: parsed.exportedAt,
      gyms: parsed.tables?.gyms?.length ?? 0,
      members: parsed.tables?.members?.length ?? 0,
      payments: parsed.tables?.payments?.length ?? 0,
    });
    await prisma.$disconnect();
  }
}

main().catch(async (err) => {
  console.error('[Platform CLI] Error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
