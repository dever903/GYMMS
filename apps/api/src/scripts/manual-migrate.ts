import 'dotenv/config';
import { execSync } from 'node:child_process';
import readline from 'node:readline';
import { createBackupSnapshot } from '../lib/backup-service';
import { prisma } from '../lib/prisma';

function askConfirmation(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log('[GYM OS Migrate] Step 1: Creating mandatory pre-migration backup...');
  try {
    const backup = await createBackupSnapshot('pre-migrate');
    console.log(`[GYM OS Migrate] Backup created: ${backup.filePath}`);
  } catch (err) {
    console.error('[GYM OS Migrate] Backup failed! Refusing to run migration.', err);
    process.exit(1);
  }

  console.log('\n[GYM OS Migrate] Step 2: Checking migration status (dry-run preview)...');
  try {
    execSync('npx prisma migrate status', { stdio: 'inherit' });
  } catch {
    // prisma migrate status exits non-zero when pending migrations exist; still useful output
  }

  const answer = await askConfirmation('\nType YES to apply pending migrations (anything else aborts): ');
  if (answer !== 'YES') {
    console.log('[GYM OS Migrate] Migration aborted by user.');
    await prisma.$disconnect();
    process.exit(0);
  }

  console.log('\n[GYM OS Migrate] Step 3: Applying additive migrations (prisma migrate deploy)...');
  execSync('npx prisma migrate deploy', { stdio: 'inherit' });
  console.log('[GYM OS Migrate] Migrations applied successfully.');
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('[GYM OS Migrate] Error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
