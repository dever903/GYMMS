-- Manual additive migration for Super Admin, encrypted 6-digit Gym Codes,
-- Feature Control, Mail Center logs, and immutable Super Admin Audit Logs.
-- Review before running against PostgreSQL (never auto-run on startup).

CREATE TABLE IF NOT EXISTS "super_admins" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT NOT NULL,
  "mustChangePassword" BOOLEAN NOT NULL DEFAULT TRUE,
  "totpSecretEnc" TEXT,
  "totpEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "recoveryCodeHashes" JSONB NOT NULL DEFAULT '[]',
  "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMP(3),
  "ipAllowlist" JSONB NOT NULL DEFAULT '[]',
  "lastLoginAt" TIMESTAMP(3),
  "lastLoginIp" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "gym_codes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gymId" TEXT NOT NULL UNIQUE,
  "encryptedCode" TEXT NOT NULL,
  "codeHmac" TEXT NOT NULL UNIQUE,
  "generatedBy" TEXT NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "gym_codes_codeHmac_idx" ON "gym_codes"("codeHmac");

CREATE TABLE IF NOT EXISTS "gym_feature_flags" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gymId" TEXT NOT NULL UNIQUE,
  "planTier" TEXT NOT NULL DEFAULT 'PRO',
  "modules" JSONB NOT NULL DEFAULT '{}',
  "limits" JSONB NOT NULL DEFAULT '{}',
  "trialExpiresAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "mail_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gymId" TEXT,
  "gymName" TEXT,
  "recipient" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "providerMessageId" TEXT,
  "errorReason" TEXT,
  "triggerSource" TEXT NOT NULL DEFAULT 'system',
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "mail_logs_gymId_sentAt_idx" ON "mail_logs"("gymId", "sentAt");
CREATE INDEX IF NOT EXISTS "mail_logs_status_sentAt_idx" ON "mail_logs"("status", "sentAt");

CREATE TABLE IF NOT EXISTS "superadmin_audit_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "actorEmail" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "gymId" TEXT,
  "before" JSONB,
  "after" JSONB,
  "ip" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "superadmin_audit_logs_gymId_createdAt_idx" ON "superadmin_audit_logs"("gymId", "createdAt");
CREATE INDEX IF NOT EXISTS "superadmin_audit_logs_action_createdAt_idx" ON "superadmin_audit_logs"("action", "createdAt");
