import 'dotenv/config';
import { countSuperAdmins, createSuperAdminRecordDb, hydrateSuperadminFromDb } from '../lib/superadmin-store';
import { hashPassword } from '../utils/password';

async function main() {
  await hydrateSuperadminFromDb();
  const email = process.env.SUPERADMIN_EMAIL?.trim();
  const password = process.env.SUPERADMIN_PASSWORD;

  if (!email || !password) {
    console.error('[Create SuperAdmin] SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD must be set in .env');
    process.exit(1);
  }

  if (countSuperAdmins() > 0) {
    console.error('[Create SuperAdmin] Refusing to run: a Super Admin account already exists.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const created = await createSuperAdminRecordDb({
    email,
    passwordHash,
    mustChangePassword: true,
  });

  console.log(`[Create SuperAdmin] Created Super Admin (${created.email}, id=${created.id}).`);
  console.log('[Create SuperAdmin] Password change & 2FA setup are required on first login.');
}

main().catch((err) => {
  console.error('[Create SuperAdmin] Error:', err);
  process.exit(1);
});
